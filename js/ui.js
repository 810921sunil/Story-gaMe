(function (root) {
  "use strict";

  const PROGRESS_KEY = "midnightMarketProgress";
  let engine = null;
  let activeStoryId = localStorage.getItem("storyStudioActive") || "";
  let advanceTimer = null;
  let choiceTimer = null;
  let language = localStorage.getItem("storyLanguage") || "en";

  function localized(value) {
    if (!value) return "";
    if (typeof value === "string") return value;
    return value[language] || value.en || "";
  }

  function speakScene(text) {
    if (!("speechSynthesis" in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === "hi" ? "hi-IN" : "en-US";
    utterance.rate = 0.92;
    utterance.pitch = 0.92;
    window.speechSynthesis.speak(utterance);
  }

  function toggleLanguage() {
    language = language === "en" ? "hi" : "en";
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    localStorage.setItem("storyLanguage", language);
    document.documentElement.lang = language;
    const toggle = document.getElementById("languageToggle");
    if (toggle) toggle.textContent = language === "en" ? "हिंदी" : "English";
    renderScene();
  }

  function fetchStory() {
    try {
      const records = JSON.parse(localStorage.getItem("storyStudioStories") || "[]");
      const active = records.find((record) => record.id === activeStoryId && record.story && record.status === "published");
      if (active) return Promise.resolve(active.story);
    } catch (_) {
      // Keep the static starter story available if local browser data is invalid.
    }
    return fetch("data/story.json").then((response) => {
      if (!response.ok) throw new Error("Could not load story.json");
      return response.json();
    });
  }

  function saveProgress() {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(engine.serialize()));
  }

  function clearProgress() {
    localStorage.removeItem(PROGRESS_KEY);
  }

  function characterTheme(characterId) {
    const themes = {
      maya: ["#25305f", "#9b4d72", "#d18ab4"],
      arjun: ["#1d4e54", "#b56245", "#ffc857"],
      leela: ["#2d3157", "#6f54d9", "#ff8066"]
    };
    return themes[characterId] || ["#25295a", "#7d4d68", "#7567d9"];
  }

  function initPlayer() {
    document.documentElement.lang = language;
    const toggle = document.getElementById("languageToggle");
    if (toggle) {
      toggle.textContent = language === "en" ? "हिंदी" : "English";
      toggle.addEventListener("click", toggleLanguage);
    }
    fetchStory()
      .then((story) => {
        engine = new root.StoryEngine(story);
        let saved = null;
        try {
          saved = JSON.parse(localStorage.getItem(PROGRESS_KEY));
        } catch (_) {
          saved = null;
        }
        engine.restore(saved);
        renderScene();

        window.addEventListener("beforeunload", () => {
          const scene = engine.getScene();
          if (scene) {
            root.StoryLog.log({ type: "left", sceneId: engine.currentSceneId });
          }
        });
      })
      .catch((error) => {
        console.error(error);
        const scene = document.getElementById("cinematicScene");
        if (scene) scene.hidden = false;
      });
  }

  function renderScene() {
    clearTimeout(advanceTimer);
    clearTimeout(choiceTimer);

    const scene = engine.getScene();
    if (!scene) return;

    if (scene.ending) {
      saveProgress();
      root.StoryLog.log({ type: "ending", sceneId: engine.currentSceneId, ending: localized(scene.ending.title) });
      location.href = "ending.html";
      return;
    }

    const character = engine.getCharacter(scene.character);
    const theme = characterTheme(scene.character);
    const backdrop = document.getElementById("sceneBackdrop");
    backdrop.style.setProperty("--scene-a", theme[0]);
    backdrop.style.setProperty("--scene-b", theme[1]);
    backdrop.style.setProperty("--scene-glow", theme[2]);

    document.getElementById("characterName").textContent = character ? localized(character.name) : scene.character;
    const mainImage = document.getElementById("mainCharacterImage");
    if (character && character.image) {
      mainImage.src = character.image;
    }
    mainImage.hidden = !(character && character.image);
    document.getElementById("supportCharacter").hidden = Boolean(character && character.image);
    document.getElementById("choiceOverlay").lang = language;
    document.getElementById("choiceOverlay").hidden = true;

    const video = document.getElementById("sceneVideo");
    video.pause();
    video.style.display = "none";
    video.removeAttribute("src");
    video.load();

    root.StoryLog.log({ type: "scene", sceneId: engine.currentSceneId });
    saveProgress();

    const cinematicScene = document.getElementById("cinematicScene");
    cinematicScene.hidden = false;
    speakScene(localized(scene.caption));

    if (scene.video) {
      resolveVideoUrl(scene.video).then((url) => {
        video.src = url;
        video.onloadeddata = () => {
          video.style.display = "block";
          cinematicScene.hidden = true;
          video.play().catch(() => {});
        };
        video.onerror = () => {
          video.style.display = "none";
          cinematicScene.hidden = false;
        };
        video.onended = () => onSceneComplete();
        video.load();
      }).catch((error) => {
        console.warn("Scene media unavailable:", error);
      });
    }

    function resolveVideoUrl(video) {
      if (!video.startsWith("asset://")) return Promise.resolve(video);
      return new Promise((resolve, reject) => {
        const request = indexedDB.open("storyStudioMedia", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("assets");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const get = db.transaction("assets").objectStore("assets").get(video.slice("asset://".length));
          get.onsuccess = () => {
            db.close();
            if (!get.result) reject(new Error("Video file is missing from this browser."));
            else resolve(URL.createObjectURL(get.result));
          };
          get.onerror = () => {
            db.close();
            reject(get.error);
          };
        };
      });
    }

    const placeholderDelay = scene.choices && scene.choices.length ? 3800 : 4200;
    advanceTimer = setTimeout(onSceneComplete, placeholderDelay);

    root.StoryUI = root.StoryUI || {};
  }

  function onSceneComplete() {
    clearTimeout(advanceTimer);
    const scene = engine.getScene();
    if (!scene) return;

    const video = document.getElementById("sceneVideo");
    if (!video.paused) video.pause();

    if (scene.choices && scene.choices.length) {
      showChoices(scene);
    } else {
      engine.autoAdvance();
      saveProgress();
      renderScene();
    }
  }

  function showChoices(scene) {
    const overlay = document.getElementById("choiceOverlay");
    const buttons = document.getElementById("choiceButtons");
    buttons.replaceChildren();

    const question = document.getElementById("choiceQuestion");
    question.textContent = localized(scene.question);
    question.hidden = !question.textContent;
    engine.getAvailableChoices(scene).forEach(({ choice, index }) => {
      const button = document.createElement("button");
      button.className = "choice-button";
      button.textContent = localized(choice.label);
      button.addEventListener("click", () => makeChoice(index));
      buttons.appendChild(button);
    });

    overlay.hidden = false;
    if (scene.timer && Number(scene.timer.seconds) > 0 && Number.isInteger(Number(scene.timer.default_option))) {
      choiceTimer = setTimeout(() => makeChoice(Number(scene.timer.default_option)),
        Number(scene.timer.seconds) * 1000);
    }
  }

  function makeChoice(index) {
    clearTimeout(choiceTimer);
    const scene = engine.getScene();
    if (!scene) return;
    const choice = scene.choices[index];
    speakScene(localized(choice.label));
    const timeTakenMs = engine.sceneStartedAt ? Date.now() - engine.sceneStartedAt : 0;

    root.StoryLog.log({
      type: "choice",
      sceneId: engine.currentSceneId,
      choiceIndex: index,
      label: localized(choice.label),
      timeTakenMs
    });

    const nextScene = engine.choose(index);
    saveProgress();
    document.getElementById("choiceOverlay").hidden = true;

    const reactionVideo = engine.lastReactionVideo;
    engine.lastReactionVideo = null;
    if (reactionVideo) {
      playReactionVideo(reactionVideo, () => advanceAfterChoice(scene, nextScene));
      return;
    }
    advanceAfterChoice(scene, nextScene);
  }

  function advanceAfterChoice(scene, nextScene) {
    if (scene.major) {
      const note = document.getElementById("rememberNote");
      note.textContent = language === "hi" ? "यह याद रखा जाएगा" : "This will be remembered";
      note.hidden = false;
      note.style.animation = "none";
      void note.offsetWidth;
      note.style.animation = "fade-note 1s ease forwards";
      setTimeout(() => {
        note.hidden = true;
        if (nextScene) renderScene();
      }, 1000);
    } else {
      if (nextScene) renderScene();
    }
  }

  function playReactionVideo(source, done) {
    resolveVideoUrl(source).then((url) => {
      const video = document.getElementById("sceneVideo");
      const scene = document.getElementById("cinematicScene");
      scene.hidden = true;
      video.style.display = "block";
      video.src = url;
      video.onended = () => {
        video.onended = null;
        video.style.display = "none";
        scene.hidden = false;
        done();
      };
      video.onerror = () => {
        video.onended = null;
        video.style.display = "none";
        scene.hidden = false;
        done();
      };
      video.load();
      video.play().catch(() => {
        video.style.display = "none";
        scene.hidden = false;
        done();
      });
    }).catch((error) => {
      console.warn("Reaction media unavailable:", error);
      done();
    });
  }

  function showEndingPage() {
    const params = new URLSearchParams(location.search);
    fetchStory().then((story) => {
      engine = new root.StoryEngine(story);
      const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
      engine.restore(saved);

      if (params.has("map")) {
        document.body.classList.add("map-mode");
        renderPathMap(story);
      } else {
        const scene = engine.getScene();
        if (scene && scene.ending) {
          document.getElementById("endingTitle").textContent = localized(scene.ending.title);
          document.getElementById("endingText").textContent = localized(scene.ending.text);
        }
      }
    });
  }

  function renderPathMap(story) {
    const map = document.getElementById("pathMap");
    map.hidden = false;
    map.innerHTML = "<span class=\"story-kicker\">Your path</span><h2>Scenes visited</h2>";

    engine.visited.forEach((sceneId, index) => {
      const scene = story.scenes[sceneId];
      if (!scene) return;
      const character = engine.getCharacter(scene.character);
      const choice = engine.choices.find((item) => item.sceneId === sceneId);
      const item = document.createElement("div");
      item.className = "path-item";
      item.innerHTML =
        "<strong>" + String(index + 1).padStart(2, "0") + "</strong>" +
        "<div><small>" + (character ? localized(character.name) : scene.character) + "</small>" +
        "<div>" + (choice ? localized(choice.label) : (scene.ending ? localized(scene.ending.title) : localized(scene.caption))) + "</div></div>";
      map.appendChild(item);
    });

    const replay = document.createElement("a");
    replay.className = "primary-button";
    replay.href = "index.html";
    replay.textContent = "Replay";
    replay.style.marginTop = "18px";
    map.appendChild(replay);
  }

  function showAdminPage() {
    if (!root.StoryLog) return;
    const events = root.StoryLog.read();
    const sessions = new Set(events.map((event) => event.sessionId));
    const endings = events.filter((event) => event.type === "ending").length;
    const choices = events.filter((event) => event.type === "choice");

    document.getElementById("summary").innerHTML =
      "<div class=\"metric\"><strong>" + sessions.size + "</strong>Sessions</div>" +
      "<div class=\"metric\"><strong>" + choices.length + "</strong>Choices made</div>" +
      "<div class=\"metric\"><strong>" + endings + "</strong>Endings reached</div>";

    const choiceCounts = {};
    choices.forEach((event) => {
      const key = event.sceneId + ": " + event.label;
      choiceCounts[key] = (choiceCounts[key] || 0) + 1;
    });
    const choiceLog = document.getElementById("choiceLog");
    Object.keys(choiceCounts).forEach((key) => {
      const row = document.createElement("div");
      row.className = "log-row";
      row.innerHTML = "<span>" + escapeHtml(key) + "</span><span>" + choiceCounts[key] + "</span>";
      choiceLog.appendChild(row);
    });
    if (!Object.keys(choiceCounts).length) {
      choiceLog.innerHTML = "<div class=\"log-row\"><span>No choices yet</span><span>0</span></div>";
    }

    const dropCounts = {};
    events.filter((event) => event.type === "left").forEach((event) => {
      dropCounts[event.sceneId] = (dropCounts[event.sceneId] || 0) + 1;
    });
    const dropLog = document.getElementById("dropLog");
    Object.keys(dropCounts).forEach((sceneId) => {
      const row = document.createElement("div");
      row.className = "log-row";
      row.innerHTML = "<span>" + escapeHtml(sceneId) + "</span><span>" + dropCounts[sceneId] + "</span>";
      dropLog.appendChild(row);
    });
    if (!Object.keys(dropCounts).length) {
      dropLog.innerHTML = "<div class=\"log-row\"><span>No drop-offs</span><span>0</span></div>";
    }

    document.getElementById("clearLog").addEventListener("click", () => {
      root.StoryLog.clear();
      location.reload();
    });
  }

  function escapeHtml(value) {
    const div = document.createElement("div");
    div.textContent = value;
    return div.innerHTML;
  }

  root.StoryUI = {
    initPlayer,
    showEndingPage,
    showAdminPage
  };

  if (document.body.classList.contains("player-page")) initPlayer();
})(typeof window !== "undefined" ? window : globalThis);
