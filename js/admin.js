(function () {
  "use strict";

  const STORIES_KEY = "storyStudioStories";
  const ACTIVE_KEY = "storyStudioActive";
  const UNDO_KEY = "storyStudioUndo";
  const AUTH_KEY = "storyStudioUnlocked";
  const ASSET_DB = "storyStudioMedia";
  const MAX_UNDO = 20;
  const $ = (selector, scope) => (scope || document).querySelector(selector);
  const $$ = (selector, scope) => Array.from((scope || document).querySelectorAll(selector));
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  let stories = [];
  let activeId = "";
  let currentStory = null;
  let selectedSceneId = "";
  let activeEditorTab = "settings";
  let testEngine = null;

  function localized(value, lang) {
    if (value && typeof value === "object") return value[lang] || value.en || "";
    return value || "";
  }

  function renameTagReferences(story, from, to) {
    Object.values(story.scenes).forEach((scene) => {
      (scene.choices || []).forEach((option) => {
        if (Object.prototype.hasOwnProperty.call(option.effects || {}, from)) {
          option.effects[to] = option.effects[from];
          delete option.effects[from];
        }
        if (option.visibility_rule && Object.prototype.hasOwnProperty.call(option.visibility_rule, from)) {
          option.visibility_rule[to] = option.visibility_rule[from];
          delete option.visibility_rule[from];
        }
        if (option.conditional_next && option.conditional_next.if && Object.prototype.hasOwnProperty.call(option.conditional_next.if, from)) {
          option.conditional_next.if[to] = option.conditional_next.if[from];
          delete option.conditional_next.if[from];
        }
      });
      [...(scene.next_rules || []), ...(scene.entry_conditions || [])].forEach((rule) => {
        if (rule.if && Object.prototype.hasOwnProperty.call(rule.if, from)) {
          rule.if[to] = rule.if[from];
          delete rule.if[from];
        }
        if (Object.prototype.hasOwnProperty.call(rule, from)) {
          rule[to] = rule[from];
          delete rule[from];
        }
      });
    });
  }

  function localizedField(value, lang) {
    if (value && typeof value === "object") return clone(value);
    return { en: value || "", hi: value || "" };
  }

  function createLinkedScene(optionIndex) {
    addScene("normal");
    const newSceneId = selectedSceneId;
    currentStory.story.scenes[newSceneId].video = "";
    currentStory.story.scenes[newSceneId].caption = { en: "", hi: "" };
    const source = Object.values(currentStory.story.scenes).find((item) => item.choices && item.choices[optionIndex]);
    if (source) source.choices[optionIndex].next = newSceneId;
    persist();
    renderEditor();
  }

  function copySceneToStory() {
    const targetId = $("#copyStoryTarget").value;
    if (!targetId) return alert("Choose a destination story first.");
    const destination = stories.find((record) => record.id === targetId);
    if (!destination) return alert("That story is no longer available.");
    snapshot();
    const originalId = selectedSceneId;
    let copiedId = originalId;
    while (destination.story.scenes[copiedId]) copiedId = originalId + "_" + Math.random().toString(36).slice(2, 5);
    const copied = clone(currentStory.story.scenes[originalId]);
    copied.id = copiedId;
    destination.story.scenes[copiedId] = copied;
    persist();
    alert("Scene copied as " + copiedId + ". Review its character, tags, video, and links in the destination story.");
  }

  function storyDefaults(story) {
    const result = clone(story);
    result.id = result.id || makeId("story");
    result.title = result.title || "Untitled story";
    result.description = result.description || "";
    result.language = result.language || "en";
    result.status = result.status || "draft";
    result.startingCharacter = result.startingCharacter || (result.characters[0] && result.characters[0].id) || "";
    result.tags = Array.isArray(result.tags) ? result.tags : Object.keys(result.world || {}).map((name) => ({
      name,
      type: typeof result.world[name] === "boolean" ? "boolean" : "number",
      start: result.world[name]
    }));
    result.characters = (result.characters || []).map((character) => ({
      ...character,
      name: localizedField(character.name),
      colour: character.colour || "#6f54d9",
      voiceNote: character.voiceNote || ""
    }));
    Object.keys(result.scenes || {}).forEach((id) => {
      const scene = result.scenes[id];
      scene.id = scene.id || id;
      scene.type = scene.type || (scene.ending ? "ending" : (scene.choices && scene.choices.length ? "decision" : "normal"));
      scene.caption = localizedField(scene.caption);
      scene.question = localizedField(scene.question);
      scene.entry_conditions = scene.entry_conditions || [];
      scene.privateNotes = scene.privateNotes || "";
      scene.choices = (scene.choices || []).map((option) => ({
        ...option,
        label: localizedField(option.label),
        effects: option.effects || {}
      }));
      scene.next_rules = scene.next_rules || [];
      if (scene.ending) {
        scene.ending.title = localizedField(scene.ending.title);
        scene.ending.text = localizedField(scene.ending.text);
      }
    });
    result.world = {};
    result.tags.forEach((tag) => { result.world[tag.name] = tag.start; });
    return result;
  }

  function makeId(prefix) {
    return prefix + "_" + Math.random().toString(36).slice(2, 8);
  }

  function loadStories() {
    try {
      stories = JSON.parse(localStorage.getItem(STORIES_KEY) || "[]");
      if (!Array.isArray(stories)) stories = [];
    } catch (_) {
      stories = [];
    }
    activeId = localStorage.getItem(ACTIVE_KEY) || "";
    if (stories.length) {
      if (!stories.some((item) => item.id === activeId)) activeId = stories[0].id;
      currentStory = stories.find((item) => item.id === activeId);
      currentStory.story = storyDefaults(currentStory.story);
      selectedSceneId = Object.keys(currentStory.story.scenes)[0] || "";
      localStorage.setItem(ACTIVE_KEY, activeId);
      persist();
      return Promise.resolve();
    }
    return fetch("data/story.json").then((response) => {
      if (!response.ok) throw new Error("Could not load starter story.");
      return response.json();
    }).then((starter) => {
      starter.title = "Midnight Market";
      starter.description = "Three friends. One secret. Every answer changes the city.";
      starter.language = "en";
      starter.status = "draft";
      starter.startingCharacter = starter.characters[0].id;
      const story = storyDefaults(starter);
      currentStory = { id: story.id, title: story.title, status: story.status, story };
      stories = [currentStory];
      activeId = currentStory.id;
      selectedSceneId = Object.keys(story.scenes)[0];
      persist();
    });
  }

  function persist() {
    if (currentStory) {
      currentStory.title = currentStory.story.title;
      currentStory.status = currentStory.story.status;
    }
    localStorage.setItem(STORIES_KEY, JSON.stringify(stories));
    if (activeId) localStorage.setItem(ACTIVE_KEY, activeId);
    $("#saveStatus").textContent = "Saved just now";
    window.clearTimeout(persist.statusTimer);
    persist.statusTimer = window.setTimeout(() => {
      const status = $("#saveStatus");
      if (status) status.textContent = "All changes saved";
    }, 1200);
  }

  function snapshot() {
    const history = JSON.parse(localStorage.getItem(UNDO_KEY) || "[]");
    history.push(clone(stories));
    localStorage.setItem(UNDO_KEY, JSON.stringify(history.slice(-MAX_UNDO)));
    $("#undoButton").disabled = false;
  }

  function undo() {
    const history = JSON.parse(localStorage.getItem(UNDO_KEY) || "[]");
    if (!history.length) return;
    stories = history.pop();
    localStorage.setItem(UNDO_KEY, JSON.stringify(history));
    currentStory = stories.find((item) => item.id === activeId) || stories[0];
    activeId = currentStory.id;
    currentStory.story = storyDefaults(currentStory.story);
    selectedSceneId = Object.keys(currentStory.story.scenes)[0] || "";
    persist();
    renderAll();
    $("#undoButton").disabled = !history.length;
  }

  function switchStory(id) {
    activeId = id;
    currentStory = stories.find((item) => item.id === id);
    if (!currentStory) return;
    currentStory.story = storyDefaults(currentStory.story);
    selectedSceneId = Object.keys(currentStory.story.scenes)[0] || "";
    persist();
    renderAll();
    showPanel("editor");
  }

  function renderStories() {
    const list = $("#storiesList");
    list.replaceChildren();
    stories.forEach((record) => {
      const story = record.story;
      const card = document.createElement("article");
      card.className = "story-card";
      const sceneCount = Object.keys(story.scenes || {}).length;
      const characterCount = (story.characters || []).length;
      card.innerHTML =
        '<div class="story-card-art" style="--card-colour:' + esc((story.characters[0] || {}).colour || "#5146a5") + '">' +
        '<span class="status-pill ' + esc(story.status) + '">' + esc(story.status) + '</span><span class="card-monogram">' +
        esc((story.title || "S").slice(0, 1).toUpperCase()) + '</span></div>' +
        '<div class="story-card-body"><span class="studio-eyebrow">' + esc(story.language === "hi" ? "HINDI" : "ENGLISH") +
        ' · ' + sceneCount + ' SCENES</span><h3>' + esc(story.title) + '</h3><p>' + esc(story.description || "No description yet.") +
        '</p><div class="story-card-meta"><span>' + characterCount + ' characters</span><span>' + sceneCount + ' scenes</span></div>' +
        '<div class="story-card-actions"><button class="studio-primary" data-action="edit" data-id="' + esc(record.id) + '">Open editor</button>' +
        '<button class="icon-button" title="More actions" data-action="duplicate" data-id="' + esc(record.id) + '">⧉</button>' +
        '<button class="icon-button danger-icon" title="Delete story" data-action="delete" data-id="' + esc(record.id) + '">×</button></div></div>';
      list.appendChild(card);
    });
    if (!stories.length) list.innerHTML = '<p class="empty-state">No stories yet. Create one to get started.</p>';
  }

  function showPanel(name) {
    $$(".studio-panel").forEach((panel) => { panel.hidden = panel.id !== "panel-" + name; });
    $$(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.panel === name));
    const titles = { stories: "Stories", editor: currentStory ? currentStory.story.title : "Story editor", map: "Scene map", test: "Test play", analytics: "Analytics" };
    $("#panelTitle").textContent = titles[name] || name;
    if (name === "map") renderMap();
    if (name === "test") initTestPlay();
    if (name === "analytics") renderAnalytics();
  }

  function setEditorTab(tab) {
    activeEditorTab = tab;
    $$(".editor-tab").forEach((item) => item.classList.toggle("active", item.dataset.editorTab === tab));
    renderEditor();
  }

  function renderEditor() {
    if (!currentStory) return;
    const story = currentStory.story;
    const content = $("#editorContent");
    if (activeEditorTab === "settings") {
      content.innerHTML = '<div class="editor-card"><div class="section-heading"><div><span class="studio-eyebrow">STEP 1 · STORY BASICS</span><h2>Story settings</h2></div>' +
        '<button id="publishStory" class="studio-primary">' + (story.status === "published" ? "Unpublish" : "Validate & publish") + '</button></div>' +
        '<div id="publishProblems"></div><div class="form-grid">' +
        field("Story title", "title", story.title, "input", 'data-story-field="title"') + field("Description", "description", story.description, "textarea", 'data-story-field="description"') +
        '<label>Story language<select data-story-field="language"><option value="en" ' + selected(story.language, "en") + '>English</option><option value="hi" ' + selected(story.language, "hi") + '>हिंदी</option></select></label>' +
        '<label>Starting character<select data-story-field="startingCharacter">' + story.characters.map((character) =>
          '<option value="' + esc(character.id) + '" ' + selected(story.startingCharacter, character.id) + '>' + esc(localized(character.name, story.language)) + '</option>').join("") + '</select></label>' +
        field("Cover image URL", "coverImage", story.coverImage || "", "input", 'data-story-field="coverImage"') +
        '<div class="story-status-field"><span>Status</span><b class="status-pill ' + esc(story.status) + '">' + esc(story.status) + '</b></div>' +
        '</div><div class="checklist"><h3>Build checklist</h3>' + checklist(story) + '</div></div>';
      $("#publishStory").addEventListener("click", togglePublish);
      return;
    }
    if (target.matches("[data-scene-timer], [data-scene-timer-default]")) {
      snapshot();
      const scene = story.scenes[selectedSceneId];
      scene.timer = scene.timer || {};
      if (target.matches("[data-scene-timer]")) {
        scene.timer.seconds = value === "" ? null : Math.max(1, Number(value));
        if (scene.timer.seconds === null) scene.timer = null;
      } else {
        scene.timer.default_option = value === "" ? null : Number(value);
      }
      persist();
      renderEditor();
      return;
    }
    if (activeEditorTab === "characters") {
      content.innerHTML = '<div class="section-heading"><div><span class="studio-eyebrow">STEP 2</span><h2>Characters</h2></div><button id="addCharacter" class="studio-primary">＋ Add character</button></div>' +
        '<div class="character-editor-grid">' + story.characters.map((character, index) =>
          '<article class="editor-card character-editor"><div class="card-heading"><h3>' + esc(localized(character.name, story.language)) +
          '</h3><button class="icon-button danger-icon" data-remove-character="' + index + '">×</button></div>' +
          '<div class="form-grid">' + field("Character id", "id", character.id, "input", "data-character-index=\"" + index + "\"") +
          field("Name · English", "name.en", character.name.en, "input", "data-character-index=\"" + index + "\"") +
          field("नाम · हिंदी", "name.hi", character.name.hi, "input", "data-character-index=\"" + index + "\"") +
          '<label>Colour<input type="color" value="' + esc(character.colour) + '" data-character-index="' + index + '" data-character-field="colour"></label>' +
          field("Reference image URL", "image", character.image || "", "input", "data-character-index=\"" + index + "\"") +
          field("Voice note", "voiceNote", character.voiceNote || "", "input", "data-character-index=\"" + index + "\"") +
          '<label>Start scene<select data-character-index="' + index + '" data-character-field="start_scene">' + sceneOptions(story, character.start_scene) + '</select></label></div></article>').join("") +
          '</div>';
      $("#addCharacter").addEventListener("click", addCharacter);
      return;
    }
    if (activeEditorTab === "tags") {
      content.innerHTML = '<div class="section-heading"><div><span class="studio-eyebrow">STEP 3 · SHARED WORLD</span><h2>World tags</h2></div><button id="addTag" class="studio-primary">＋ Add tag</button></div>' +
        '<div class="editor-card"><div class="tag-table"><div class="tag-row tag-head"><span>Name</span><span>Type</span><span>Starting value</span><span>Min</span><span>Max</span><span>Used in</span><span></span></div>' +
        story.tags.map((tag, index) => '<div class="tag-row"><input value="' + esc(tag.name) + '" data-tag-index="' + index + '" data-tag-field="name" aria-label="Tag name">' +
          '<select data-tag-index="' + index + '" data-tag-field="type"><option value="number" ' + selected(tag.type, "number") + '>Number</option><option value="boolean" ' + selected(tag.type, "boolean") + '>Yes / no</option></select>' +
          '<input type="' + (tag.type === "boolean" ? "checkbox" : "number") + '" ' + (tag.type === "boolean" ? (tag.start ? "checked" : "") : 'value="' + esc(tag.start) + '"') + ' data-tag-index="' + index + '" data-tag-field="start">' +
          '<input type="number" value="' + esc(tag.min == null ? "" : tag.min) + '" data-tag-index="' + index + '" data-tag-field="min" placeholder="—">' +
          '<input type="number" value="' + esc(tag.max == null ? "" : tag.max) + '" data-tag-index="' + index + '" data-tag-field="max" placeholder="—">' +
          '<small>' + esc(tagUsage(story, tag.name)) + '</small><button class="icon-button danger-icon" data-remove-tag="' + index + '">×</button></div>').join("") +
          '</div><p class="field-hint">Tags are shared across every character’s story. Numeric changes add or subtract; boolean tags switch on or off.</p></div>';
      $("#addTag").addEventListener("click", addTag);
      return;
    }
    renderSceneEditor(content);
  }

  function renderSceneEditor(content) {
    const story = currentStory.story;
    const ids = Object.keys(story.scenes);
    if (!ids.includes(selectedSceneId)) selectedSceneId = ids[0] || "";
    const scene = story.scenes[selectedSceneId];
    content.innerHTML = '<div class="scene-editor-toolbar"><div><span class="studio-eyebrow">STEP 4–7 · WRITE YOUR STORY</span><h2>Scenes & options</h2></div>' +
      '<div><input id="sceneSearch" placeholder="Search scene, tag, character…" aria-label="Search scenes">' +
      '<select id="sceneSelect">' + ids.map((id) => '<option value="' + esc(id) + '" ' + selected(id, selectedSceneId) + '>' + esc(id) + ' · ' + esc(localized(story.scenes[id].caption, story.language)).slice(0, 45) + '</option>').join("") + '</select>' +
      '<select id="sceneTemplate"><option value="">＋ Add scene template</option><option value="decision">Simple decision</option><option value="three">Three-way decision</option><option value="tag">Tag-only decision</option><option value="gate">Gate scene</option><option value="switch">Character switch</option><option value="timed">Timed decision</option><option value="ending">Ending</option></select></div></div>' +
      (scene ? '<div class="editor-card"><div class="form-grid">' +
        field("Scene id", "id", scene.id || selectedSceneId, "input", 'data-scene-field="id"') +
        '<label>Character<select data-scene-field="character">' + characterOptions(story, scene.character) + '</select></label>' +
        '<label>Scene type<select data-scene-field="type">' + ["normal", "decision", "gate", "ending"].map((type) => '<option value="' + type + '" ' + selected(scene.type, type) + '>' + titleCase(type) + '</option>').join("") + '</select></label>' +
        field("Video file path or URL", "video", scene.video || "", "input", 'data-scene-field="video"') +
        '<label>Or upload a video clip<input id="sceneVideoUpload" type="file" accept="video/*"></label>' +
        field("Caption · English", "caption.en", scene.caption.en, "input", 'data-scene-field="caption.en"') +
        field("कैप्शन · हिंदी", "caption.hi", scene.caption.hi, "input", 'data-scene-field="caption.hi"') +
        field("Question · English", "question.en", localizedField(scene.question).en, "input", 'data-scene-field="question.en"') +
        field("सवाल · हिंदी", "question.hi", localizedField(scene.question).hi, "input", 'data-scene-field="question.hi"') +
        '<label>Choice timer in seconds · optional<input type="number" min="1" data-scene-timer value="' + esc(scene.timer && scene.timer.seconds || "") + '" placeholder="No timer"></label>' +
        '<label>Default option on timeout<select data-scene-timer-default><option value="">Choose default</option>' + (scene.choices || []).map((option, index) => '<option value="' + index + '" ' + selected(String(scene.timer && scene.timer.default_option), String(index)) + '>' + (index + 1) + '. ' + esc(localized(option.label, story.language)) + '</option>').join("") + '</select></label>' +
        '<label class="wide-label"><input type="checkbox" data-scene-field="major" ' + (scene.major ? "checked" : "") + '> Major decision</label>' +
        field("Private notes · never shown to viewers", "privateNotes", scene.privateNotes, "textarea", 'data-scene-field="privateNotes"') +
        '</div><div class="scene-media-preview">' + mediaPreview(scene.video) + '</div>' +
        '<div class="form-grid rule-grid"><label>Entry condition tag<select data-entry="tag">' + tagOptions(story) + '</select></label><label>Operator<select data-entry="op"><option value="equals">equals</option><option value="gte">at least</option><option value="lte">at most</option></select></label>' +
        '<label>Value<input id="entryValue" value=""></label><button id="addEntry" class="studio-quiet">＋ Add entry rule</button></div><div id="entryRules">' + renderEntryRules(scene) + '</div>' +
        '</div><div class="editor-card"><div class="section-heading"><div><span class="studio-eyebrow">BRANCHING</span><h3>Options / dialogue</h3></div><button id="addOption" class="studio-quiet">＋ Add option</button></div>' +
        '<div id="optionsEditor">' + scene.choices.map((option, index) => renderOption(option, index, story)).join("") + '</div></div>' +
        (scene.type === "ending" || scene.ending ? addEndingFields(scene) : "") +
        '<div class="editor-card"><div class="section-heading"><div><span class="studio-eyebrow">AUTO ADVANCE</span><h3>Next-scene rules</h3></div><button id="addRule" class="studio-quiet">＋ Add rule</button></div><div id="nextRules">' +
        renderNextRules(scene, story) + '</div></div>' +
        '<div class="editor-footer"><button id="deleteScene" class="studio-danger">Delete scene</button><select id="copyStoryTarget"><option value="">Copy to another story…</option>' + stories.filter((record) => record.id !== activeId).map((record) => '<option value="' + esc(record.id) + '">' + esc(record.story.title) + '</option>').join("") + '</select><button id="copyScene" class="studio-quiet">Copy scene</button><button id="exportCsv" class="studio-quiet">Export scenes CSV</button><label class="studio-quiet import-button">Import scenes CSV<input id="importCsv" type="file" accept=".csv,text/csv" hidden></label></div>' : '<div class="empty-state">No scenes yet. Choose a template to create your first scene.</div>');

    $("#sceneSelect").addEventListener("change", (event) => {
      selectedSceneId = event.target.value;
      renderEditor();
    });
    $("#sceneSearch").addEventListener("input", (event) => {
      const query = event.target.value.trim().toLowerCase();
      $$("#sceneSelect option").forEach((option) => {
        const scene = story.scenes[option.value];
        const character = story.characters.find((item) => item.id === scene.character);
        const haystack = [
          option.value,
          localized(scene.caption, "en"),
          localized(scene.caption, "hi"),
          character && localized(character.name, "en"),
          character && localized(character.name, "hi"),
          JSON.stringify(scene)
        ].join(" ").toLowerCase();
        option.hidden = query && !haystack.includes(query);
      });
    });
    $("#sceneTemplate").addEventListener("change", (event) => {
      if (event.target.value) addScene(event.target.value);
    });
    if (!scene) return;
    $("#addOption").addEventListener("click", addOption);
    $("#deleteScene").addEventListener("click", () => confirmAction("Delete scene?", "This scene will be removed from the story.", deleteScene));
    $("#addRule").addEventListener("click", addNextRule);
    $("#addEntry").addEventListener("click", addEntryRule);
    $("#exportCsv").addEventListener("click", exportCsv);
    $("#copyScene").addEventListener("click", copySceneToStory);
    $("#importCsv").addEventListener("change", importCsv);
    $$("[data-remove-option]").forEach((button) => button.addEventListener("click", () => removeOption(Number(button.dataset.removeOption))));
    $$("[data-remove-entry]").forEach((button) => button.addEventListener("click", () => removeEntry(Number(button.dataset.removeEntry))));
    $$("[data-remove-rule]").forEach((button) => button.addEventListener("click", () => removeNextRule(Number(button.dataset.removeRule))));
    $$(".add-effect").forEach((button) => button.addEventListener("click", () => addEffect(Number(button.dataset.option))));
    $$(".create-linked-scene").forEach((button) => button.addEventListener("click", () => createLinkedScene(Number(button.dataset.option))));
    $$(".remove-effect").forEach((button) => button.addEventListener("click", () => removeEffect(Number(button.dataset.option), Number(button.dataset.effect))));
    $("#editorContent").onchange = saveEditorField;
    $("#sceneVideoUpload").addEventListener("change", uploadSceneVideo);
  }

  function field(label, name, value, kind, attrs) {
    const attr = attrs || "";
    if (kind === "textarea") return '<label class="wide-label">' + esc(label) + '<textarea ' + attr + ' data-field="' + esc(name) + '">' + esc(value) + '</textarea></label>';
    return '<label>' + esc(label) + '<input ' + attr + ' data-field="' + esc(name) + '" value="' + esc(value) + '"></label>';
  }

  function selected(value, expected) { return value === expected ? "selected" : ""; }
  function titleCase(text) { return text.charAt(0).toUpperCase() + text.slice(1); }
  function sceneOptions(story, value) { return Object.keys(story.scenes).map((id) => '<option value="' + esc(id) + '" ' + selected(value, id) + '>' + esc(id) + '</option>').join(""); }
  function characterOptions(story, value) { return story.characters.map((item) => '<option value="' + esc(item.id) + '" ' + selected(value, item.id) + '>' + esc(localized(item.name, story.language)) + '</option>').join(""); }
  function tagOptions(story) { return story.tags.map((tag) => '<option value="' + esc(tag.name) + '">' + esc(tag.name) + '</option>').join(""); }

  function saveEditorField(event) {
    const target = event.target;
    const story = currentStory.story;
    const value = target.type === "checkbox" ? target.checked : target.value;
    const writePath = (object, path, val) => {
      const parts = path.split(".");
      const end = parts.pop();
      const targetObject = parts.reduce((at, key) => {
        if (!at[key] || typeof at[key] !== "object") at[key] = {};
        return at[key];
      }, object);
      targetObject[end] = val;
    };
    if (target.dataset.storyField) {
      snapshot();
      story[target.dataset.storyField] = value;
      persist();
      renderStories();
      return;
    }
    if (target.dataset.characterIndex != null) {
      snapshot();
      const character = story.characters[Number(target.dataset.characterIndex)];
      if (target.dataset.characterField) {
        character[target.dataset.characterField] = value;
      } else {
        if (target.dataset.field === "id") {
          const oldId = character.id;
          const nextId = String(value).trim();
          if (!nextId || story.characters.some((item) => item !== character && item.id === nextId)) {
            return alert("Character IDs must be unique and cannot be empty.");
          }
          character.id = nextId;
          if (story.startingCharacter === oldId) story.startingCharacter = nextId;
          Object.values(story.scenes).forEach((scene) => {
            if (scene.character === oldId) scene.character = nextId;
          });
        } else {
        writePath(character, target.dataset.field, value);
        }
      }
      persist();
      renderEditor();
      return;
    }
    if (target.dataset.tagIndex != null) {
      snapshot();
      const tag = story.tags[Number(target.dataset.tagIndex)];
      const fieldName = target.dataset.tagField;
      const oldTagName = tag.name;
      if (fieldName === "type") {
        tag.type = value;
        tag.start = value === "boolean" ? Boolean(tag.start) : (Number(tag.start) || 0);
      } else {
      tag[fieldName] = fieldName === "start" && tag.type === "boolean" ? target.checked :
        (["start", "min", "max"].includes(fieldName) && value !== "" ? Number(value) : value);
      }
      if (fieldName === "name" && tag.name !== target.dataset.previousName) {
        if (!tag.name || story.tags.some((item) => item !== tag && item.name === tag.name)) {
          tag.name = oldTagName;
          return alert("Tag names must be unique and cannot be empty.");
        }
        renameTagReferences(story, oldTagName, tag.name);
        story.world[tag.name] = tag.start;
        delete story.world[oldTagName];
      }
      story.world[tag.name] = tag.start;
      persist();
      renderEditor();
      return;
    }
    if (target.dataset.sceneField) {
      snapshot();
      const scene = story.scenes[selectedSceneId];
      const key = target.dataset.sceneField;
      if (key === "id") {
        const nextId = String(value).trim();
        if (nextId && nextId !== selectedSceneId && !story.scenes[nextId]) {
          const oldId = selectedSceneId;
          story.scenes[nextId] = scene;
          scene.id = nextId;
          delete story.scenes[oldId];
          selectedSceneId = nextId;
          Object.values(story.scenes).forEach((otherScene) => {
            (otherScene.choices || []).forEach((option) => {
              if (option.next === oldId) option.next = nextId;
            });
            (otherScene.next_rules || []).forEach((rule) => {
              if (rule.next === oldId) rule.next = nextId;
            });
          });
        }
      } else if (key.startsWith("caption.") || key.startsWith("question.")) {
        writePath(scene, key, value);
      } else {
        scene[key] = value;
      }
      if (scene.type === "ending" && !scene.ending) scene.ending = { title: { en: "", hi: "" }, text: { en: "", hi: "" } };
      persist();
      renderEditor();
      return;
    }
    if (target.dataset.optionIndex != null) {
      snapshot();
      const option = story.scenes[selectedSceneId].choices[Number(target.dataset.optionIndex)];
      const key = target.dataset.optionField;
      if (key === "label.en" || key === "label.hi") writePath(option, key, value);
      else if (key === "conditional_next" || key === "visibility_rule") {
        try { option[key] = value ? JSON.parse(value) : null; }
        catch (_) { return alert("Enter valid JSON for this optional rule."); }
      } else option[key] = value;
      persist();
      renderEditor();
      return;
    }
    if (target.dataset.effectOption != null) {
      updateEffect(target);
      return;
    }
    if (target.dataset.endingField) {
      snapshot();
      writePath(story.scenes[selectedSceneId].ending, target.dataset.endingField, value);
      persist();
      return;
    }
    if (target.dataset.nextRule != null) {
      snapshot();
      const rule = story.scenes[selectedSceneId].next_rules[Number(target.dataset.nextRule)];
      const key = target.dataset.nextRuleField;
      if (key === "else") rule.else = target.checked;
      else if (key === "next") rule.next = value;
      else {
        const row = target.closest(".next-rule-row");
        const tag = $('[data-next-rule-field="tag"]', row).value;
        const op = $('[data-next-rule-field="operator"]', row).value;
        const raw = $('[data-next-rule-field="value"]', row).value;
        const testValue = raw === "true" ? true : raw === "false" ? false : (raw !== "" && !isNaN(Number(raw)) ? Number(raw) : raw);
        rule.if = { [tag]: op === "equals" ? { equals: testValue } : { [op]: testValue } };
      }
      persist();
      return;
    }
    if (target.dataset.entryRule != null) {
      snapshot();
      const rule = story.scenes[selectedSceneId].entry_conditions[Number(target.dataset.entryRule)];
      rule[target.dataset.entryField] = value;
      persist();
      return;
    }
  }

  function checklist(story) {
    const scenes = Object.values(story.scenes);
    const endings = scenes.some((scene) => scene.ending || scene.type === "ending");
    const items = [
      ["Settings added", Boolean(story.title && story.description)],
      ["Characters added", story.characters.length >= 1],
      ["Tags defined", story.tags.length >= 1],
      ["Scenes added", scenes.length >= 1],
      ["At least one ending", endings],
      ["Scene links checked", validateStory(story).length === 0]
    ];
    return '<div class="checklist-items">' + items.map(([label, done]) => '<span class="' + (done ? "done" : "") + '">' + (done ? "✓" : "○") + " " + esc(label) + '</span>').join("") + '</div>';
  }

  function tagUsage(story, name) {
    const used = [];
    Object.entries(story.scenes).forEach(([id, scene]) => {
      const uses = scene.choices.some((option) => Object.prototype.hasOwnProperty.call(option.effects || {}, name)) ||
        JSON.stringify(scene.next_rules || []).includes('"' + name + '"') ||
        JSON.stringify(scene.entry_conditions || []).includes('"' + name + '"');
      if (uses) used.push(id);
    });
    return used.length ? used.join(", ") : "Unused";
  }

  function addCharacter() {
    snapshot();
    const id = makeId("character");
    currentStory.story.characters.push({ id, name: { en: "New character", hi: "नया किरदार" }, image: "", colour: "#6f54d9", voiceNote: "", start_scene: selectedSceneId });
    persist();
    renderEditor();
  }

  function addTag() {
    snapshot();
    const name = makeId("tag").replace("_", "");
    currentStory.story.tags.push({ name, type: "number", start: 0, min: null, max: null });
    currentStory.story.world[name] = 0;
    persist();
    renderEditor();
  }

  function removeCharacter(index) {
    const story = currentStory.story;
    if (story.characters.length <= 1) return alert("A story needs at least one character.");
    snapshot();
    const removed = story.characters.splice(index, 1)[0];
    if (story.startingCharacter === removed.id) story.startingCharacter = story.characters[0].id;
    persist();
    renderEditor();
  }

  function removeTag(index) {
    const story = currentStory.story;
    const tag = story.tags[index];
    if (tagUsage(story, tag.name) !== "Unused") {
      return alert("This tag is still used by: " + tagUsage(story, tag.name) + ". Remove those references first.");
    }
    snapshot();
    story.tags.splice(index, 1);
    delete story.world[tag.name];
    persist();
    renderEditor();
  }

  function addScene(template) {
    const story = currentStory.story;
    snapshot();
    let id = "scene_" + (Object.keys(story.scenes).length + 1);
    while (story.scenes[id]) id = "scene_" + Math.random().toString(36).slice(2, 7);
    let scene = { id, character: story.startingCharacter, video: "", caption: { en: "", hi: "" }, question: { en: "", hi: "" }, choices: [], next_rules: [], entry_conditions: [], type: "normal", major: false, privateNotes: "" };
    if (template === "decision" || template === "three" || template === "tag" || template === "timed") {
      scene.type = "decision";
      scene.major = template !== "tag";
      scene.timer = template === "timed" ? { seconds: 10, default_option: 0 } : null;
      const count = template === "three" ? 3 : 2;
      scene.choices = Array.from({ length: count }, (_, index) => ({ label: { en: "Option " + (index + 1), hi: "विकल्प " + (index + 1) }, effects: {}, next: "", reaction_video: "", rippleNote: "" }));
    } else if (template === "gate" || template === "switch") {
      scene.type = "gate";
      scene.next_rules = [{ if: {}, next: "" }, { else: true, next: "" }];
    } else if (template === "ending") {
      scene.type = "ending";
      scene.ending = { title: { en: "The End", hi: "समाप्त" }, text: { en: "", hi: "" } };
    }
    story.scenes[id] = scene;
    selectedSceneId = id;
    persist();
    setEditorTab("scenes");
  }

  function addOption() {
    const choices = currentStory.story.scenes[selectedSceneId].choices;
    if (choices.length >= 3) return alert("A decision can have up to 3 options.");
    snapshot();
    choices.push({ label: { en: "New dialogue line", hi: "नया संवाद" }, effects: {}, next: "", reaction_video: "", rippleNote: "" });
    persist();
    renderEditor();
  }

  function removeOption(index) {
    snapshot();
    currentStory.story.scenes[selectedSceneId].choices.splice(index, 1);
    persist();
    renderEditor();
  }

  function addEffect(optionIndex) {
    const tag = currentStory.story.tags[0];
    if (!tag) return alert("Add a world tag first.");
    snapshot();
    const effects = currentStory.story.scenes[selectedSceneId].choices[optionIndex].effects;
    if (Object.prototype.hasOwnProperty.call(effects, tag.name)) return alert("That option already changes this tag.");
    effects[tag.name] = tag.type === "boolean" ? true : 1;
    persist();
    renderEditor();
  }

  function removeEffect(optionIndex, effectIndex) {
    snapshot();
    const effects = currentStory.story.scenes[selectedSceneId].choices[optionIndex].effects;
    delete effects[Object.keys(effects)[effectIndex]];
    persist();
    renderEditor();
  }

  function updateEffect(target) {
    snapshot();
    const { effectOption, effectTag } = target.dataset;
    const option = currentStory.story.scenes[selectedSceneId].choices[Number(effectOption)];
    const row = target.closest(".effect-row");
    const tagSelect = $('[data-effect-option="' + effectOption + '"][data-effect-tag="' + effectTag + '"]', row);
    const actionSelect = $("[data-effect-action]", row);
    const valueInput = $("[data-effect-value]", row);
    const newTag = target === tagSelect ? tagSelect.value : effectTag;
    const tag = currentStory.story.tags.find((item) => item.name === newTag);
    if (!tag) return;
    if (newTag !== effectTag) delete option.effects[effectTag];
    const action = actionSelect.value;
    const value = Number(valueInput.value || 1);
    option.effects[newTag] = tag.type === "boolean"
      ? action === "off" ? false : true
      : { action: ["add", "subtract", "set"].includes(action) ? action : "add", value };
    persist();
    renderEditor();
  }

  function deleteScene() {
    snapshot();
    delete currentStory.story.scenes[selectedSceneId];
    selectedSceneId = Object.keys(currentStory.story.scenes)[0] || "";
    persist();
    renderEditor();
  }

  function addNextRule() {
    snapshot();
    currentStory.story.scenes[selectedSceneId].next_rules.push({ if: {}, next: "" });
    persist();
    renderEditor();
  }
  function removeNextRule(index) {
    snapshot();
    currentStory.story.scenes[selectedSceneId].next_rules.splice(index, 1);
    persist();
    renderEditor();
  }
  function addEntryRule() {
    const tag = $('[data-entry="tag"]').value;
    const op = $('[data-entry="op"]').value;
    const value = $("#entryValue").value;
    snapshot();
    const rule = {};
    rule[tag] = op === "equals" && (value === "true" || value === "false") ? value === "true" : { [op]: isNaN(Number(value)) ? value : Number(value) };
    currentStory.story.scenes[selectedSceneId].entry_conditions.push(rule);
    persist();
    renderEditor();
  }
  function removeEntry(index) {
    snapshot();
    currentStory.story.scenes[selectedSceneId].entry_conditions.splice(index, 1);
    persist();
    renderEditor();
  }

  function addEndingFields(scene) {
    if (!scene.ending) scene.ending = { title: { en: "", hi: "" }, text: { en: "", hi: "" } };
    return '<div class="editor-card"><span class="studio-eyebrow">ENDING DETAILS</span><h3>Finale</h3><div class="form-grid">' +
      '<label>Ending title · English<input data-ending-field="title.en" value="' + esc(scene.ending.title.en) + '"></label><label>अंत का शीर्षक · हिंदी<input data-ending-field="title.hi" value="' + esc(scene.ending.title.hi) + '"></label>' +
      '<label class="wide-label">Ending text · English<textarea data-ending-field="text.en">' + esc(scene.ending.text.en) + '</textarea></label><label class="wide-label">अंत का विवरण · हिंदी<textarea data-ending-field="text.hi">' + esc(scene.ending.text.hi) + '</textarea></label></div></div>';
  }

  function renderOption(option, index, story) {
    const effects = Object.entries(option.effects || {});
    return '<article class="option-editor"><div class="card-heading"><h4>Option ' + (index + 1) + '</h4><button class="icon-button danger-icon" data-remove-option="' + index + '">×</button></div>' +
      '<div class="form-grid"><label>Dialogue line · English<input data-option-index="' + index + '" data-option-field="label.en" value="' + esc(option.label.en) + '"></label>' +
      '<label>संवाद · हिंदी<input data-option-index="' + index + '" data-option-field="label.hi" value="' + esc(option.label.hi) + '"></label>' +
      '<label>Next scene<select data-option-index="' + index + '" data-option-field="next"><option value="">Choose scene</option>' + sceneOptions(story, option.next) + '</select></label>' +
      '<label>Conditional next (JSON)<input data-option-index="' + index + '" data-option-field="conditional_next" value="' + esc(JSON.stringify(option.conditional_next || "")) + '" placeholder="Optional"></label>' +
      '<label>Reaction video URL<input data-option-index="' + index + '" data-option-field="reaction_video" value="' + esc(option.reaction_video || "") + '"></label>' +
      '<label>Visibility rule (JSON)<input data-option-index="' + index + '" data-option-field="visibility_rule" value="' + esc(JSON.stringify(option.visibility_rule || "")) + '" placeholder="Optional"></label>' +
      '<label>Ripple note · private<input data-option-index="' + index + '" data-option-field="rippleNote" value="' + esc(option.rippleNote || "") + '"></label></div>' +
      '<button class="text-button create-linked-scene" data-option="' + index + '">＋ Create and link new scene</button>' +
      '<div class="effects-block"><div class="effect-heading"><b>Tag changes</b><button class="text-button add-effect" data-option="' + index + '">＋ Add change</button></div>' +
      (effects.length ? effects.map(([tagName, effect], effectIndex) => {
        const tag = story.tags.find((item) => item.name === tagName);
        const bool = tag && tag.type === "boolean";
            const action = bool ? (effect && effect.action ? effect.action : (effect ? "on" : "off")) :
              (effect && effect.action ? effect.action : (Number(effect) < 0 ? "subtract" : "add"));
            const effectValue = effect && typeof effect === "object" ? effect.value : Math.abs(Number(effect) || 1);
        return '<div class="effect-row"><select data-effect-option="' + index + '" data-effect-tag="' + esc(tagName) + '">' + story.tags.map((item) => '<option value="' + esc(item.name) + '" ' + selected(tagName, item.name) + '>' + esc(item.name) + '</option>').join("") + '</select>' +
          '<select data-effect-option="' + index + '" data-effect-tag="' + esc(tagName) + '" data-effect-action><option value="add" ' + selected(action, "add") + '>Add</option><option value="subtract" ' + selected(action, "subtract") + '>Subtract</option><option value="set">Set</option><option value="on" ' + selected(action, "on") + '>Turn on</option><option value="off" ' + selected(action, "off") + '>Turn off</option></select>' +
          '<input type="number" value="' + esc(effectValue) + '" data-effect-option="' + index + '" data-effect-tag="' + esc(tagName) + '" data-effect-value>' +
          '<button class="icon-button danger-icon remove-effect" data-option="' + index + '" data-effect="' + effectIndex + '">×</button></div>';
      }).join("") : '<p class="field-hint">No tag changes yet.</p>') + '</div></article>';
  }

  function renderNextRules(scene, story) {
    return (scene.next_rules || []).map((rule, index) => {
      if (rule.else) return '<div class="next-rule-row"><b>Otherwise</b><span>go to</span><select data-next-rule="' + index + '" data-next-rule-field="next"><option value="">Choose scene</option>' + sceneOptions(story, rule.next) + '</select><button class="icon-button danger-icon" data-remove-rule="' + index + '">×</button></div>';
      const tagName = Object.keys(rule.if || {})[0] || (story.tags[0] && story.tags[0].name) || "";
      const test = rule.if && rule.if[tagName];
      const op = test && typeof test === "object" ? Object.keys(test)[0] : "equals";
      const val = test && typeof test === "object" ? test[op] : test;
      return '<div class="next-rule-row"><span>If</span><select data-next-rule="' + index + '" data-next-rule-field="tag">' + tagOptions(story).replace('value="' + esc(tagName) + '"', 'value="' + esc(tagName) + '" selected') + '</select>' +
        '<select data-next-rule="' + index + '" data-next-rule-field="operator"><option value="gte" ' + selected(op, "gte") + '>≥</option><option value="lte" ' + selected(op, "lte") + '>≤</option><option value="equals" ' + selected(op, "equals") + '>=</option></select>' +
        '<input data-next-rule="' + index + '" data-next-rule-field="value" value="' + esc(val) + '"><span>go to</span><select data-next-rule="' + index + '" data-next-rule-field="next"><option value="">Choose scene</option>' + sceneOptions(story, rule.next) + '</select><button class="icon-button danger-icon" data-remove-rule="' + index + '">×</button></div>';
    }).join("") || '<p class="field-hint">No auto next rules.</p>';
  }

  function renderEntryRules(scene) {
    return (scene.entry_conditions || []).map((condition, index) => {
      const tagName = Object.keys(condition)[0];
      return '<div class="next-rule-row"><span>Entry:</span><b>' + esc(tagName) + '</b><span>' + esc(JSON.stringify(condition[tagName])) + '</span><button class="icon-button danger-icon" data-remove-entry="' + index + '">×</button></div>';
    }).join("");
  }

  function mediaPreview(url) {
    if (!url) return '<div class="media-preview empty-preview">No clip selected · fallback scene artwork will be used</div>';
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url)) return '<video class="media-preview" controls src="' + esc(url) + '"></video>';
    if (/\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(url)) return '<img class="media-preview" src="' + esc(url) + '" alt="Scene media preview">';
    return '<div class="media-preview empty-preview">Video URL saved · preview may require a direct media link</div>';
  }

  function validateStory(story) {
    const problems = [];
    const scenes = story.scenes || {};
    const sceneIds = Object.keys(scenes);
    const startIds = story.characters.map((character) => character.start_scene).filter(Boolean);
    sceneIds.forEach((id) => {
      const scene = scenes[id];
      if (!scene.character || !story.characters.some((item) => item.id === scene.character)) problems.push(id + ": character is missing or invalid");
      if (scene.type === "decision" || (scene.choices && scene.choices.length)) {
        if (!scene.choices || scene.choices.length < 2 || scene.choices.length > 3) problems.push(id + ": decision needs 2 or 3 options");
      }
      if (scene.timer && scene.timer.seconds && (!Number.isInteger(Number(scene.timer.default_option)) ||
        !scene.choices[Number(scene.timer.default_option)])) problems.push(id + ": timed scene needs a valid default option");
      (scene.choices || []).forEach((option, index) => {
        if (!option.next || !scenes[option.next]) problems.push(id + ", option " + (index + 1) + ": next scene is missing");
        Object.keys(option.effects || {}).forEach((tag) => {
          if (!story.tags.some((item) => item.name === tag)) problems.push(id + ": undefined tag " + tag);
        });
        if (option.visibility_rule) validateTagRefs(option.visibility_rule, story, id, problems);
        if (option.conditional_next) validateTagRefs(option.conditional_next, story, id, problems);
      });
      (scene.next_rules || []).forEach((rule) => {
        if (!rule.next || !scenes[rule.next]) problems.push(id + ": auto-next rule has no valid destination");
        if (rule.if) validateTagRefs(rule.if, story, id, problems);
      });
      (scene.entry_conditions || []).forEach((rule) => validateTagRefs(rule, story, id, problems));
      if (scene.type !== "ending" && !scene.ending && scene.choices.length === 0 && scene.next_rules.length === 0) problems.push(id + ": scene has no next step");
      if (!scene.video) problems.push(id + ": video clip is missing");
    });
    if (!startIds.length || startIds.some((id) => !scenes[id])) problems.push("Set a valid start scene for every character.");
    if (!sceneIds.some((id) => scenes[id].ending || scenes[id].type === "ending")) problems.push("Add at least one ending scene.");
    const reached = reachableScenes(story);
    sceneIds.filter((id) => !reached.has(id)).forEach((id) => problems.push(id + ": scene is unreachable"));
    return Array.from(new Set(problems));
  }

  function validateTagRefs(value, story, sceneId, problems) {
    let serialized = JSON.stringify(value);
    story.tags.forEach((tag) => {
      serialized = serialized.replace('"' + tag.name + '"', "");
    });
    const tagPattern = /"([A-Za-z_][A-Za-z0-9_]*)"\s*:/g;
    let match;
    while ((match = tagPattern.exec(serialized))) {
      if (!["gte", "lte", "equals", "if", "else", "next", "tag", "operator", "value"].includes(match[1])) {
        problems.push(sceneId + ": undefined tag " + match[1]);
      }
    }
  }

  function reachableScenes(story) {
    const seen = new Set();
    const queue = story.characters.map((character) => character.start_scene).filter(Boolean);
    while (queue.length) {
      const id = queue.shift();
      if (seen.has(id) || !story.scenes[id]) continue;
      seen.add(id);
      const scene = story.scenes[id];
      (scene.choices || []).forEach((option) => {
        if (option.next) queue.push(option.next);
        if (option.conditional_next && option.conditional_next.next) queue.push(option.conditional_next.next);
        if (option.conditional_next && option.conditional_next.else) queue.push(option.conditional_next.else);
      });
      (scene.next_rules || []).forEach((rule) => { if (rule.next) queue.push(rule.next); });
    }
    return seen;
  }

  function togglePublish() {
    const story = currentStory.story;
    if (story.status === "published") {
      snapshot();
      story.status = "draft";
      persist();
      renderEditor();
      return;
    }
    const problems = validateStory(story);
    const box = $("#publishProblems");
    if (problems.length) {
      box.innerHTML = '<div class="validation-list"><b>Fix these before publishing</b><ul>' + problems.map((item) => '<li>' + esc(item) + '</li>').join("") + '</ul></div>';
      return;
    }
    snapshot();
    story.status = "published";
    persist();
    renderEditor();
  }

  function createStory() {
    snapshot();
    const id = makeId("story");
    const story = storyDefaults({
      id,
      title: "New story",
      description: "",
      language: "en",
      status: "draft",
      startingCharacter: "",
      world: {},
      tags: [],
      characters: [{ id: "hero", name: { en: "Main character", hi: "मुख्य किरदार" }, image: "", colour: "#6f54d9", voiceNote: "", start_scene: "" }],
      scenes: {}
    });
    const record = { id, title: story.title, status: story.status, story };
    stories.push(record);
    activeId = id;
    currentStory = record;
    selectedSceneId = "";
    persist();
    renderAll();
    setEditorTab("settings");
    showPanel("editor");
  }

  function duplicateStory(id) {
    snapshot();
    const source = stories.find((item) => item.id === id);
    if (!source) return;
    const story = clone(source.story);
    story.id = makeId("story");
    story.title += " copy";
    story.status = "draft";
    const record = { id: story.id, title: story.title, status: "draft", story };
    stories.push(record);
    persist();
    renderStories();
  }

  function deleteStory(id) {
    if (stories.length === 1) return alert("Keep at least one story in your library.");
    snapshot();
    stories = stories.filter((item) => item.id !== id);
    if (activeId === id) {
      currentStory = stories[0];
      activeId = currentStory.id;
    }
    persist();
    renderAll();
  }

  function confirmAction(title, message, callback) {
    const dialog = $("#confirmDialog");
    $("#dialogTitle").textContent = title;
    $("#dialogMessage").textContent = message;
    const confirm = $("#dialogConfirm");
    confirm.onclick = () => {
      dialog.close("confirm");
      callback();
    };
    dialog.showModal();
  }

  function exportStory() {
    if (!currentStory) return;
    exportPortableStory(currentStory.story);
  }

  function openAssetDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(ASSET_DB, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("assets");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function storeAsset(file) {
    const id = makeId("media");
    const db = await openAssetDb();
    await new Promise((resolve, reject) => {
      const request = db.transaction("assets", "readwrite").objectStore("assets").put(file, id);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error);
    });
    db.close();
    return id;
  }

  async function readAsset(id) {
    const db = await openAssetDb();
    const result = await new Promise((resolve, reject) => {
      const request = db.transaction("assets").objectStore("assets").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return result;
  }

  async function uploadSceneVideo(event) {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const id = await storeAsset(file);
      snapshot();
      currentStory.story.scenes[selectedSceneId].video = "asset://" + id;
      persist();
      renderEditor();
    } catch (error) {
      alert("Video upload could not be saved in this browser: " + error.message);
    }
  }

  async function exportPortableStory(source) {
    const exported = clone(source);
    for (const scene of Object.values(exported.scenes)) {
      if (scene.video && scene.video.startsWith("asset://")) {
        const blob = await readAsset(scene.video.slice("asset://".length));
        if (!blob) throw new Error("A referenced video asset is missing.");
        scene.video = await blobAsDataUrl(blob);
      }
    }
    download(source.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".json",
      JSON.stringify(exported, null, 2), "application/json");
  }

  function blobAsDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function importStory(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const story = storyDefaults(JSON.parse(reader.result));
        const record = { id: story.id || makeId("story"), title: story.title || file.name.replace(/\.json$/i, ""), status: story.status || "draft", story };
        record.story.id = record.id;
        snapshot();
        stories.push(record);
        activeId = record.id;
        currentStory = record;
        selectedSceneId = Object.keys(story.scenes)[0] || "";
        persist();
        renderAll();
        showPanel("editor");
      } catch (error) {
        alert("Could not import this story JSON: " + error.message);
      }
      event.target.value = "";
    };
    reader.readAsText(file);
  }

  function download(filename, content, type) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function renderMap() {
    if (!currentStory) return;
    const story = currentStory.story;
    const problems = validateStory(story);
    $("#mapWarnings").innerHTML = problems.length ? '<div class="validation-list"><b>' + problems.length + ' issue(s)</b><ul>' + problems.map((item) => '<li>' + esc(item) + '</li>').join("") + '</ul></div>' : '<div class="validation-ok">✓ No unreachable scenes or broken links found.</div>';
    const map = $("#sceneMap");
    map.replaceChildren();
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.classList.add("map-arrows");
    const nodes = document.createElement("div");
    nodes.className = "map-nodes";
    Object.entries(story.scenes).forEach(([id, scene]) => {
      const character = story.characters.find((item) => item.id === scene.character);
      const node = document.createElement("button");
      node.className = "map-node" + (scene.major ? " major" : "") + (scene.type === "ending" || scene.ending ? " ending-node" : "");
      node.dataset.scene = id;
      node.style.setProperty("--node-colour", character ? character.colour : "#6f54d9");
      node.innerHTML = '<span>' + esc(character ? localized(character.name, story.language) : scene.character) + '</span><b>' + esc(id) + '</b><small>' + esc(localized(scene.caption, story.language) || scene.type) + '</small>' + (scene.major ? '<em>MAJOR</em>' : "");
      node.addEventListener("click", () => {
        selectedSceneId = id;
        setEditorTab("scenes");
        showPanel("editor");
      });
      nodes.appendChild(node);
    });
    map.append(svg, nodes);
    requestAnimationFrame(() => drawArrows(map, svg, nodes, story));
  }

  function drawArrows(container, svg, nodes, story) {
    const bounds = container.getBoundingClientRect();
    svg.setAttribute("viewBox", "0 0 " + bounds.width + " " + bounds.height);
    svg.setAttribute("width", bounds.width);
    svg.setAttribute("height", bounds.height);
    svg.replaceChildren();
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    defs.innerHTML = '<marker id="arrowhead" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L0,6 L8,3 z" fill="rgba(255,200,87,.55)"></path></marker>';
    svg.appendChild(defs);
    Object.values(story.scenes).forEach((scene) => {
      (scene.choices || []).forEach((option) => drawArrow(svg, nodes, bounds, scene.id, option.next));
      (scene.next_rules || []).forEach((rule) => drawArrow(svg, nodes, bounds, scene.id, rule.next));
    });
  }

  function drawArrow(svg, nodes, bounds, from, to) {
    const source = $('[data-scene="' + CSS.escape(from) + '"]', nodes);
    const target = to && $('[data-scene="' + CSS.escape(to) + '"]', nodes);
    if (!source || !target) return;
    const a = source.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const x1 = a.left - bounds.left + a.width / 2;
    const y1 = a.top - bounds.top + a.height;
    const x2 = b.left - bounds.left + b.width / 2;
    const y2 = b.top - bounds.top;
    path.setAttribute("d", "M " + x1 + " " + y1 + " C " + x1 + " " + (y1 + 25) + ", " + x2 + " " + (y2 - 25) + ", " + x2 + " " + y2);
    path.setAttribute("marker-end", "url(#arrowhead)");
    path.classList.add("map-path");
    svg.appendChild(path);
  }

  function initTestPlay() {
    if (!currentStory) return;
    testEngine = new window.StoryEngine(currentStory.story);
    testEngine.start();
    $("#testJump").innerHTML = Object.keys(currentStory.story.scenes).map((id) => '<option value="' + esc(id) + '">' + esc(id) + '</option>').join("");
    $("#testJump").onchange = (event) => {
      testEngine.goTo(event.target.value);
      renderTestPlay();
    };
    $("#resetTest").onclick = () => {
      testEngine = new window.StoryEngine(currentStory.story);
      testEngine.start();
      renderTestPlay();
    };
    renderTestPlay();
  }

  function renderTestPlay() {
    const story = currentStory.story;
    const scene = testEngine.getScene();
    const character = story.characters.find((item) => item.id === scene.character);
    const host = $("#testPlayer");
    host.innerHTML = '<div class="test-scene-art" style="--node-colour:' + esc(character ? character.colour : "#6f54d9") + '">' +
      '<span>' + esc(character ? localized(character.name, story.language) : scene.character) + '</span><h3>' + esc(localized(scene.caption, story.language)) + '</h3>' +
      (scene.video ? '<small>▶ ' + esc(scene.video) + '</small>' : '<small>Artwork fallback · no clip assigned</small>') + '</div>';
    const choices = scene.choices || [];
    choices.forEach((option, index) => {
      const button = document.createElement("button");
      button.className = "test-choice";
      button.textContent = localized(option.label, story.language);
      button.onclick = () => {
        testEngine.choose(index);
        renderTestPlay();
      };
      host.appendChild(button);
    });
    if (!choices.length && scene.next_rules && scene.next_rules.length) {
      const button = document.createElement("button");
      button.className = "test-choice";
      button.textContent = "Continue to next rule";
      button.onclick = () => { testEngine.autoAdvance(); renderTestPlay(); };
      host.appendChild(button);
    }
    if (scene.ending) host.insertAdjacentHTML("beforeend", '<div class="validation-ok">Ending: ' + esc(localized(scene.ending.title, story.language)) + '</div>');
    $("#testTags").innerHTML = story.tags.map((tag) => '<label class="test-tag">' + esc(tag.name) + '<input data-test-tag="' + esc(tag.name) + '" type="' + (tag.type === "boolean" ? "checkbox" : "number") + '" ' +
      (tag.type === "boolean" ? (testEngine.world[tag.name] ? "checked" : "") : 'value="' + esc(testEngine.world[tag.name]) + '"') + '></label>').join("");
    $$("[data-test-tag]").forEach((input) => input.addEventListener("change", () => {
      testEngine.world[input.dataset.testTag] = input.type === "checkbox" ? input.checked : Number(input.value);
    }));
    $("#testJump").value = testEngine.currentSceneId;
  }

  function renderAnalytics() {
    const events = window.StoryLog ? window.StoryLog.read() : [];
    const sceneEvents = events.filter((item) => item.type === "scene");
    const choices = events.filter((item) => item.type === "choice");
    const endings = events.filter((item) => item.type === "ending");
    const sessions = new Set(events.map((item) => item.sessionId));
    $("#analyticsSummary").innerHTML = metric("Sessions", sessions.size) + metric("Scene views", sceneEvents.length) + metric("Choice picks", choices.length) + metric("Endings", endings.length);
    const views = countBy(sceneEvents, (item) => item.sceneId);
    $("#sceneAnalytics").innerHTML = barRows(views);
    const picks = countBy(choices, (item) => item.sceneId + " · " + item.label);
    $("#optionAnalytics").innerHTML = barRows(picks);
    const drops = countBy(events.filter((item) => item.type === "left"), (item) => item.sceneId);
    $("#dropAnalytics").innerHTML = barRows(drops);
  }

  function metric(label, value) { return '<div class="metric"><strong>' + value + '</strong>' + esc(label) + '</div>'; }
  function countBy(items, keyFn) {
    return items.reduce((counts, item) => {
      const key = keyFn(item) || "unknown";
      counts[key] = (counts[key] || 0) + 1;
      return counts;
    }, {});
  }
  function barRows(counts) {
    const max = Math.max(1, ...Object.values(counts));
    return Object.keys(counts).length ? Object.entries(counts).map(([name, count]) => '<div class="bar-row"><span>' + esc(name) + '</span><div><i style="width:' + Math.max(5, count / max * 100) + '%"></i></div><b>' + count + '</b></div>').join("") : '<p class="field-hint">No data yet. Play through the story to collect local events.</p>';
  }

  function exportCsv() {
    const story = currentStory.story;
    const columns = ["scene id", "character", "video", "caption en", "caption hi", "option 1 line en", "option 1 line hi", "option 1 tag changes", "option 1 next", "option 2 line en", "option 2 line hi", "option 2 tag changes", "option 2 next", "option 3 line en", "option 3 line hi", "option 3 tag changes", "option 3 next"];
    const rows = [columns];
    Object.entries(story.scenes).forEach(([id, scene]) => {
      const row = [id, scene.character, scene.video, scene.caption.en, scene.caption.hi];
      for (let i = 0; i < 3; i++) {
        const option = scene.choices[i];
        row.push(option ? option.label.en : "", option ? option.label.hi : "", option ? JSON.stringify(option.effects) : "", option ? option.next : "");
      }
      rows.push(row);
    });
    download("scenes.csv", rows.map((row) => row.map(csvCell).join(",")).join("\r\n"), "text/csv");
  }
  function csvCell(value) { return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"'; }
  function parseCsv(text) {
    const rows = [];
    let row = [], value = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (quoted && char === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"') quoted = !quoted;
      else if (char === "," && !quoted) { row.push(value); value = ""; }
      else if ((char === "\n" || char === "\r") && !quoted) {
        if (char === "\r" && text[i + 1] === "\n") i++;
        row.push(value); rows.push(row); row = []; value = "";
      } else value += char;
    }
    if (value || row.length) { row.push(value); rows.push(row); }
    return rows;
  }
  function importCsv(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rows = parseCsv(reader.result);
        const headers = rows.shift().map((item) => item.trim().toLowerCase());
        const idx = (name) => headers.indexOf(name);
        snapshot();
        rows.filter((row) => row.length > 1).forEach((row) => {
          const id = row[idx("scene id")];
          if (!id) return;
          const scene = currentStory.story.scenes[id] || {
            id, type: "normal", major: false, choices: [], next_rules: [], entry_conditions: [],
            question: { en: "", hi: "" }, privateNotes: ""
          };
          scene.character = row[idx("character")] || currentStory.story.startingCharacter;
          scene.video = row[idx("video")] || "";
          scene.caption = { en: row[idx("caption en")] || "", hi: row[idx("caption hi")] || "" };
          scene.choices = [];
          for (let i = 1; i <= 3; i++) {
            const offset = 5 + (i - 1) * 4;
            const en = row[offset] || "";
            const hi = row[offset + 1] || "";
            if (!en && !hi) continue;
            scene.choices.push({
              label: { en, hi },
              effects: row[offset + 2] ? JSON.parse(row[offset + 2]) : {},
              next: row[offset + 3] || ""
            });
          }
          if (scene.choices.length) scene.type = "decision";
          currentStory.story.scenes[id] = scene;
        });
        selectedSceneId = Object.keys(currentStory.story.scenes)[0] || "";
        persist();
        renderEditor();
        alert("CSV scenes imported. Check scene links before publishing.");
      } catch (error) {
        alert("CSV import failed: " + error.message);
      }
      event.target.value = "";
    };
    reader.readAsText(file);
  }

  function renderAll() {
    renderStories();
    renderEditor();
    $("#undoButton").disabled = !(JSON.parse(localStorage.getItem(UNDO_KEY) || "[]").length);
  }

  function init() {
    const loginForm = $("#loginForm");
    loginForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if ($("#adminPassword").value !== window.STORY_STUDIO_CONFIG.adminPassword) {
        $("#loginError").textContent = "Incorrect password.";
        return;
      }
      sessionStorage.setItem(AUTH_KEY, "1");
      unlock();
    });
    $("#lockButton").addEventListener("click", () => {
      sessionStorage.removeItem(AUTH_KEY);
      $("#studioView").hidden = true;
      $("#loginView").hidden = false;
      $("#adminPassword").value = "";
    });
    if (sessionStorage.getItem(AUTH_KEY) === "1") unlock();
  }

  function unlock() {
    $("#loginView").hidden = true;
    $("#studioView").hidden = false;
    loadStories().then(renderAll).catch((error) => {
      $("#storiesList").innerHTML = '<div class="validation-list">' + esc(error.message) + '</div>';
    });
  }

  $("#createStory").addEventListener("click", createStory);
  $("#undoButton").addEventListener("click", undo);
  $("#exportButton").addEventListener("click", exportStory);
  $("#importInput").addEventListener("change", importStory);
  $$(".nav-item").forEach((button) => button.addEventListener("click", () => showPanel(button.dataset.panel)));
  $$(".editor-tab").forEach((button) => button.addEventListener("click", () => setEditorTab(button.dataset.editorTab)));
  $$(".studio-panel [data-go-editor]").forEach((button) => button.addEventListener("click", () => {
    setEditorTab("scenes");
    showPanel("editor");
  }));
  $("#storiesList").addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    if (action === "edit") switchStory(id);
    if (action === "duplicate") duplicateStory(id);
    if (action === "delete") confirmAction("Delete this story?", "This removes the story and its browser-saved content.", () => deleteStory(id));
  });
  $("#editorContent").addEventListener("click", (event) => {
    if (event.target.matches("[data-remove-character]")) removeCharacter(Number(event.target.dataset.removeCharacter));
    if (event.target.matches("[data-remove-tag]")) removeTag(Number(event.target.dataset.removeTag));
  });
  window.addEventListener("resize", () => {
    if (!$("#panel-map").hidden) renderMap();
  });
  init();
})();
