import { useEffect, useRef, useState } from "react";
import rohanStory from "./data/story.json";
import aakhriCallStory from "./data/aakhri-call.json";
import room13Story from "./data/room-13.json";
import { CHOICE_SECONDS, CHOICE_TIME_OPTIONS, choose, conditionMatches, continueScene, createInitialTags, getEndingProgress, getScene, normalizeChoiceDuration } from "./engine.js";

const ENDINGS_KEY = "story-1147-unlocked-endings";
const LANGUAGE_KEY = "story-1147-language";
const MOTION_KEY = "story-1147-reduced-motion";
const TIMER_KEY = "story-1147-choice-duration";
const STORIES = [rohanStory, aakhriCallStory, room13Story];

function endingStorageKey(storyId) {
  return storyId === "story-1147" ? ENDINGS_KEY : `${ENDINGS_KEY}-${storyId}`;
}

function readChoiceDuration() {
  try {
    return normalizeChoiceDuration(localStorage.getItem(TIMER_KEY));
  } catch {
    return CHOICE_SECONDS;
  }
}

const COPY = {
  hinglish: {
    incoming: "INCOMING CALL", unknownSignal: "MOBILE · UNKNOWN SIGNAL", calling: "Calling…",
    hook: "Ek saal baad. Raat ke 11:47.", answer: "Call uthao", tapAnswer: "TAP TO ANSWER",
    yearLater: "EK SAAL BAAD", night: "EK ANJAANI RAAT",
    onPhone: "ROHAN · LINE PAR", restart: "Restart story", tapContinue: "TAP TO CONTINUE",
    continue: "Aage badho", decision: "AAPKA FAISLA", timer: "FAISLA KARNE KA WAQT",
    question: "Ab kya karoge?", subQuestion: "Jo bhi chuno, kuch badal jayega.",
    timeout: "WAQT KHATAM HUA TOH B: APNE AAP CHUNA JAYEGA", ending: "IS RAAT KA ANJAAM",
    timeSetting: "WAQT CHUNO", noTimer: "KOI TIME LIMIT NAHI",
    noTimerNote: "ARAAAM SE CHUNO — KOI OPTION APNE AAP NAHI CHUNEGA",
    memory: "Yeh faisla yaad rakha jayega.", endingCount: (count, total) => `${total} mein se ${count} ending mili`,
    replay: "Doosra raasta aazmao", footer: "HAR CHOICE EK NAYA ANJAAM",
    endingLabel: (number, total) => `ENDING ${number} / ${total}`,
    languageButton: "हिंदी", languageName: "Hinglish",
    part: (number) => `HISSA ${number}`,
    tags: { bharosa: "BHAROSA", sach: "SACH", khatra: "KHATRA" },
    continueScene: "AAGE BADHO",
    chooseStory: "STORY BADLO",
    chooseTitle: "Apni kahani chuno",
    chooseSubtitle: "Har raasta ek alag raaz kholta hai.",
    playStory: "KAHANI SHURU KARO",
    backToStories: "STORIES",
    storyCast: "KIRDAR",
    firstSummary: "Rohan ki ek saal baad aayi call. Kya tum phone uthaaoge?",
    secondSummary: "Meera teen din se laapata hai. Aakhri call ka raaz dhoondho.",
    motionEnable: "Turn animations on",
    motionDisable: "Turn animations off"
  },
  hi: {
    incoming: "आ रही कॉल", unknownSignal: "मोबाइल · अनजान सिग्नल", calling: "कॉल जारी है…",
    hook: "एक साल बाद। रात के 11:47 बजे।", answer: "कॉल उठाएँ", tapAnswer: "जवाब देने के लिए टैप करें",
    yearLater: "एक साल बाद", night: "एक अनजान रात",
    onPhone: "रोहन · फ़ोन पर", restart: "कहानी फिर से शुरू करें", tapContinue: "आगे बढ़ने के लिए टैप करें",
    continue: "आगे बढ़ें", decision: "आपका फ़ैसला", timer: "फ़ैसला करने का समय",
    question: "अब आप क्या करेंगे?", subQuestion: "आपका हर चुनाव कुछ बदल देगा।",
    timeout: "समय पूरा होने पर विकल्प B अपने-आप चुना जाएगा", ending: "इस रात का अंजाम",
    timeSetting: "समय चुनें", noTimer: "कोई समय सीमा नहीं",
    noTimerNote: "आराम से चुनें — कोई विकल्प अपने-आप नहीं चुना जाएगा",
    memory: "यह फ़ैसला याद रखा जाएगा।", endingCount: (count, total) => `${total} में से ${count} अंत ${count === 1 ? "मिला" : "मिले"}`,
    replay: "दूसरा रास्ता आज़माएँ", footer: "हर चुनाव एक नया अंजाम",
    endingLabel: (number, total) => `अंत ${number} / ${total}`,
    languageButton: "Hinglish", languageName: "हिंदी",
    part: (number) => `हिस्सा ${number}`,
    tags: { bharosa: "भरोसा", sach: "सच", khatra: "ख़तरा" },
    continueScene: "आगे बढ़ें",
    chooseStory: "कहानी बदलें",
    chooseTitle: "अपनी कहानी चुनें",
    chooseSubtitle: "हर रास्ता एक अलग राज़ खोलता है।",
    playStory: "कहानी शुरू करें",
    backToStories: "कहानियाँ",
    storyCast: "किरदार",
    firstSummary: "एक साल बाद रोहन का फ़ोन आता है। क्या आप कॉल उठाएँगे?",
    secondSummary: "मीरा तीन दिन से लापता है। आख़िरी कॉल का राज़ खोजें।",
    motionEnable: "एनिमेशन चालू करें",
    motionDisable: "एनिमेशन बंद करें"
  }
};

function readUnlockedEndings(storyId) {
  try {
    const saved = JSON.parse(localStorage.getItem(endingStorageKey(storyId)) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [screen, setScreen] = useState("library");
  const [activeStoryId, setActiveStoryId] = useState(null);
  const [sceneId, setSceneId] = useState(rohanStory.start);
  const [typedLength, setTypedLength] = useState(0);
  const [choiceDuration, setChoiceDuration] = useState(readChoiceDuration);
  const [choiceTime, setChoiceTime] = useState(CHOICE_SECONDS);
  const [memoryNote, setMemoryNote] = useState(false);
  const [language, setLanguage] = useState(() => localStorage.getItem(LANGUAGE_KEY) || "hinglish");
  const [reduceMotion, setReduceMotion] = useState(() => localStorage.getItem(MOTION_KEY) === "true");
  const [tags, setTags] = useState(() => createInitialTags(rohanStory));
  const [endingHistory, setEndingHistory] = useState(() => Object.fromEntries(
    STORIES.map((item) => [item.id, readUnlockedEndings(item.id)])
  ));
  const [ringDismissed, setRingDismissed] = useState(false);
  const timerRef = useRef(null);
  const memoryTimerRef = useRef(null);
  const storyCopyRef = useRef(null);
  const userScrolledStoryRef = useRef(false);
  const activeStory = STORIES.find((item) => item.id === activeStoryId) || null;
  const unlockedEndings = activeStory ? endingHistory[activeStory.id] || [] : [];
  const scene = activeStory ? getScene(activeStory, sceneId) : null;
  const baseText = scene ? (language === "hi" ? scene.text_hi || scene.text : scene.text) : "";
  const conditionalText = scene?.conditionalText
    ?.filter((rule) => conditionMatches(tags, rule.if))
    .map((rule) => language === "hi" ? rule.text_hi || rule.text : rule.text)
    .filter(Boolean) || [];
  const text = [baseText, ...conditionalText].filter(Boolean).join("\n\n");
  const copy = COPY[language];
  const typingDone = typedLength >= text.length;
  const progress = activeStory ? getEndingProgress(activeStory, unlockedEndings) : null;
  const activeEnding = screen === "ending" ? scene?.ending : null;
  const localizedTitle = (item) => language === "hi" ? item.title_hi || item.title : item.title;
  const localizedSummary = (item) => language === "hi" ? item.summary_hi || item.summary : item.summary;
  const motionControl = (
    <button
      className="motion-toggle"
      type="button"
      aria-pressed={reduceMotion}
      aria-label={reduceMotion ? copy.motionEnable : copy.motionDisable}
      title={reduceMotion ? copy.motionEnable : copy.motionDisable}
      onClick={toggleMotion}
    >
      FX
    </button>
  );

  useEffect(() => {
    if (screen !== "story" || typingDone) return undefined;
    const interval = window.setInterval(() => {
      setTypedLength((length) => Math.min(text.length, length + 1));
    }, 26);
    return () => window.clearInterval(interval);
  }, [screen, sceneId, text.length, typingDone]);

  useEffect(() => {
    if (screen !== "story") return;
    userScrolledStoryRef.current = false;
    if (storyCopyRef.current) storyCopyRef.current.scrollTop = 0;
  }, [screen, sceneId]);

  useEffect(() => {
    const storyCopy = storyCopyRef.current;
    if (screen !== "story" || !storyCopy || userScrolledStoryRef.current) return;
    storyCopy.scrollTop = storyCopy.scrollHeight;
  }, [screen, sceneId, typedLength]);

  useEffect(() => {
    if (screen !== "choices") return undefined;
    if (choiceDuration === 0) {
      setChoiceTime(0);
      return undefined;
    }
    setChoiceTime(choiceDuration);
    const startedAt = Date.now();
    timerRef.current = window.setInterval(() => {
      const remaining = Math.max(0, choiceDuration - (Date.now() - startedAt) / 1000);
      setChoiceTime(remaining);
      if (remaining <= 0) {
        window.clearInterval(timerRef.current);
        makeChoice(1);
      }
    }, 50);
    return () => window.clearInterval(timerRef.current);
  }, [screen, sceneId, activeStoryId, choiceDuration]);

  useEffect(() => {
    if (activeStory) {
      localStorage.setItem(endingStorageKey(activeStory.id), JSON.stringify(unlockedEndings));
    }
  }, [activeStoryId, activeStory, unlockedEndings]);

  useEffect(() => {
    localStorage.setItem(LANGUAGE_KEY, language);
    document.documentElement.lang = language === "hi" ? "hi" : "en";
  }, [language]);

  useEffect(() => {
    localStorage.setItem(MOTION_KEY, String(reduceMotion));
  }, [reduceMotion]);

  useEffect(() => {
    localStorage.setItem(TIMER_KEY, String(choiceDuration));
  }, [choiceDuration]);

  function toggleLanguage() {
    setLanguage((current) => current === "hi" ? "hinglish" : "hi");
    if (screen === "story") {
      userScrolledStoryRef.current = false;
      if (storyCopyRef.current) storyCopyRef.current.scrollTop = 0;
      setTypedLength(0);
    }
  }

  function toggleMotion() {
    setReduceMotion((current) => !current);
  }

  function selectStory(storyId) {
    const selected = STORIES.find((item) => item.id === storyId);
    if (!selected) return;
    window.clearInterval(timerRef.current);
    window.clearTimeout(memoryTimerRef.current);
    setMemoryNote(false);
    setActiveStoryId(selected.id);
    setSceneId(selected.start);
    setTags(createInitialTags(selected));
    setTypedLength(0);
    setRingDismissed(false);
    setScreen(selected.opening === "scene" ? "story" : "ring");
  }

  function returnToStories() {
    window.clearInterval(timerRef.current);
    window.clearTimeout(memoryTimerRef.current);
    setMemoryNote(false);
    setActiveStoryId(null);
    setScreen("library");
  }

  function beginStory() {
    if (!activeStory) return;
    if (!reduceMotion && "vibrate" in navigator) navigator.vibrate([100, 70, 140]);
    setRingDismissed(true);
    setSceneId(activeStory.start);
    setTypedLength(0);
    setTags(createInitialTags(activeStory));
    setScreen("story");
  }

  function revealChoices() {
    if (!typingDone) {
      setTypedLength(text.length);
      return;
    }
    if (!scene?.choices?.length) return;
    setScreen("choices");
  }

  function applyChoiceResult(result) {
    setMemoryNote(false);
    setTags(result.tags);
    if (result.type === "ending") {
      setEndingHistory((previous) => {
        const unlocked = previous[activeStory.id] || [];
        return unlocked.includes(result.sceneId)
          ? previous
          : { ...previous, [activeStory.id]: [...unlocked, result.sceneId] };
      });
      setSceneId(result.sceneId);
      setScreen("ending");
      return;
    }
    setSceneId(result.sceneId);
    setTypedLength(0);
    setScreen("story");
  }

  function makeChoice(index) {
    if (!activeStory) return;
    window.clearInterval(timerRef.current);
    const result = choose(activeStory, sceneId, index, tags);
    if (result.type === "invalid") return;
    setTags(result.tags);
    setMemoryNote(true);
    memoryTimerRef.current = window.setTimeout(() => applyChoiceResult(result), 1200);
  }

  function advanceScene() {
    if (!activeStory) return;
    const result = continueScene(activeStory, sceneId, tags);
    if (result.type === "invalid") return;
    setTags(result.tags);
    setSceneId(result.sceneId);
    setTypedLength(0);
  }

  function replay() {
    window.clearInterval(timerRef.current);
    window.clearTimeout(memoryTimerRef.current);
    setMemoryNote(false);
    if (!activeStory) {
      setScreen("library");
      return;
    }
    setSceneId(activeStory.start);
    setTypedLength(0);
    setTags(createInitialTags(activeStory));
    setScreen(activeStory.opening === "scene" ? "story" : "ring");
    setRingDismissed(false);
  }

  const visibleText = text.slice(0, typedLength);
  const visibleLines = visibleText.split("\n");
  const chapter = scene?.ending
      ? copy.ending
      : (language === "hi" ? scene?.title_hi : scene?.title) || sceneId.toUpperCase();

  return (
    <main className={`stage mood-${scene?.mood || "phone"} ${reduceMotion ? "reduce-motion" : ""}`}>
      <div className="grain" aria-hidden="true" />
      {screen === "library" && (
        <section className="story-library screen-enter" aria-labelledby="library-title">
          <header className="library-header">
            <span className="story-brand"><i>11</i>:47</span>
            <div className="library-controls">
              {motionControl}
              <button className="language-toggle" onClick={toggleLanguage}>{copy.languageButton}</button>
            </div>
          </header>
          <div className="library-intro">
            <span className="scene-kicker">{language === "hi" ? "इंटरैक्टिव कहानियाँ" : "INTERACTIVE STORIES"}</span>
            <h1 id="library-title">{copy.chooseTitle}</h1>
            <p>{copy.chooseSubtitle}</p>
          </div>
          <label className="timer-setting library-timer-setting">
            <span>{copy.timeSetting}</span>
            <select
              aria-label={copy.timeSetting}
              value={choiceDuration}
              onChange={(event) => setChoiceDuration(normalizeChoiceDuration(event.target.value))}
            >
              {CHOICE_TIME_OPTIONS.map((seconds) => (
                <option key={seconds} value={seconds}>
                  {seconds === 0 ? copy.noTimer : `${seconds}${language === "hi" ? " सेकंड" : "s"}`}
                </option>
              ))}
            </select>
          </label>
          <div className="story-card-list">
            {STORIES.map((item, index) => (
              <button className="story-card" key={item.id} onClick={() => selectStory(item.id)}>
                <span className="story-card-number">
                  {String(index + 1).padStart(2, "0")} / {String(STORIES.length).padStart(2, "0")}
                  <span className="story-card-progress">
                    {(endingHistory[item.id] || []).length}/{getEndingProgress(item, endingHistory[item.id] || []).total} endings
                  </span>
                </span>
                <h2>{localizedTitle(item)}</h2>
                <p>{localizedSummary(item)}</p>
                <span className="story-card-cast">
                  {copy.storyCast}: {item.characters.map((character) => language === "hi" ? character.name_hi || character.name : character.name).join(" · ")}
                </span>
                <span className="story-card-action">{copy.playStory} <b>↗</b></span>
              </button>
            ))}
          </div>
          <span className="library-footnote">{language === "hi" ? "आपकी प्रगति हर कहानी के लिए अलग सेव होती है।" : "Progress is saved separately for each story."}</span>
        </section>
      )}
      {screen === "ring" && (
        <section className="incoming-call screen-enter" aria-labelledby="incoming-title">
          <div className="topline"><span>{copy.incoming}</span><span>11:47 PM</span><div className="topline-actions"><button className="choose-story-link" onClick={returnToStories}>{copy.chooseStory}</button><button className="language-toggle" onClick={toggleLanguage}>{copy.languageButton}</button></div></div>
          <div className="call-scene">
            <div className={`ring-orbit ${ringDismissed ? "ring-stopped" : ""}`} aria-hidden="true">
              <span /><span /><span />
            </div>
            <div className="phone-glyph" aria-hidden="true"><span>☎</span></div>
            <span className="call-status">{copy.unknownSignal}</span>
            <h1 id="incoming-title">{activeStory?.callerName}</h1>
            <p>{copy.calling}</p>
          </div>
          <div className="incoming-bottom">
            <p className="hook-line">{language === "hi" ? activeStory?.hook_hi || activeStory?.hook : activeStory?.hook}</p>
            <button className="answer-button" onClick={beginStory}>
              <span className="answer-icon" aria-hidden="true">↗</span>
              <span>{copy.answer}</span>
            </button>
            <span className="bottom-hint">{copy.tapAnswer}</span>
          </div>
        </section>
      )}

      {screen === "story" && (
        <section className="story-screen screen-enter" onClick={revealChoices} aria-label={language === "hi" ? "कहानी का दृश्य" : "Story scene"}>
          <header className="story-header">
            <span className="story-brand"><i>11</i>:47</span>
            <span className="chapter-pill">{scene?.part ? `${copy.part(scene.part)} · ` : ""}{chapter}</span>
            <div className="story-tools">
              <button className="language-toggle" onClick={(event) => { event.stopPropagation(); toggleLanguage(); }}>{copy.languageButton}</button>
              {motionControl}
              <button className="sound-button" aria-label={copy.restart} onClick={(event) => { event.stopPropagation(); replay(); }}>↺</button>
            </div>
          </header>
          <div className="scene-art" aria-hidden="true">
            <div className="moon" />
            <div className="window-light" />
            <div className="door"><div className="door-handle" /></div>
            <div className="room-floor" />
            <div className="phone-light"><span>{activeStory?.callerName?.toUpperCase()}</span><b>☎</b></div>
            <div className="scene-shade" />
          </div>
          <div
            className="story-copy"
            ref={storyCopyRef}
            role="button"
            tabIndex={0}
            onScroll={(event) => {
              const element = event.currentTarget;
              userScrolledStoryRef.current = element.scrollHeight - element.clientHeight - element.scrollTop > 48;
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") revealChoices();
            }}
          >
            <span className="scene-kicker">
              {language === "hi"
                ? activeStory?.characters.find((character) => character.name === scene?.speaker)?.name_hi || scene?.speaker || copy.night
                : scene?.speaker || copy.night}
              {" · "}{language === "hi" ? scene?.title_hi : scene?.title}
            </span>
            <div className="typed-copy" aria-live="polite">
              {visibleLines.map((line, index) => <p key={index}>{line || "\u00a0"}</p>)}
              {!typingDone && <span className="typing-caret" aria-hidden="true" />}
            </div>
            {!typingDone && <span className="tap-hint">{copy.tapContinue} <b>⌄</b></span>}
            {typingDone && scene?.choices?.length > 0 && <button className="continue-button" onClick={(event) => { event.stopPropagation(); setScreen("choices"); }}>{copy.continue} <span>→</span></button>}
            {typingDone && !scene?.choices?.length && scene?.next && <button className="continue-button" onClick={(event) => { event.stopPropagation(); advanceScene(); }}>{copy.continueScene} <span>→</span></button>}
          </div>
        </section>
      )}

      {screen === "choices" && (
        <section className="choice-screen screen-enter">
          <header className="story-header">
            <span className="story-brand"><i>11</i>:47</span>
            <span className="chapter-pill">{copy.decision}</span>
            <div className="story-tools">
              <button className="language-toggle" onClick={toggleLanguage}>{copy.languageButton}</button>
              {motionControl}
              <span className="sound-button" aria-hidden="true">●</span>
            </div>
          </header>
          <div className="choice-backdrop" aria-hidden="true"><div className="door" /><div className="scene-shade" /></div>
          <div className="choice-content">
            <div className="choice-timer">
              <div className="timer-label">
                <span>{copy.timer}</span>
                <b>{choiceDuration > 0 ? `${Math.ceil(choiceTime)}s` : copy.noTimer}</b>
              </div>
              <label className="timer-setting">
                <span>{copy.timeSetting}</span>
                <select
                  aria-label={copy.timeSetting}
                  value={choiceDuration}
                  onChange={(event) => setChoiceDuration(normalizeChoiceDuration(event.target.value))}
                >
                  {CHOICE_TIME_OPTIONS.map((seconds) => (
                    <option key={seconds} value={seconds}>
                      {seconds === 0 ? copy.noTimer : `${seconds}${language === "hi" ? " सेकंड" : "s"}`}
                    </option>
                  ))}
                </select>
              </label>
              {choiceDuration > 0 && (
                <div className="timer-track">
                  <i style={{ transform: `scaleX(${choiceTime / choiceDuration})` }} />
                </div>
              )}
            </div>
            <h1>{copy.question}</h1>
            <p>{copy.subQuestion}</p>
            <div className="tag-hud" aria-label={language === "hi" ? "कहानी के टैग" : "Story tags"}>
              {activeStory.tags.map((tag) => (
                <span key={tag.id}>
                  {language === "hi" ? tag.name_hi || tag.name : tag.name}
                  <b>{typeof tags[tag.id] === "boolean" ? (tags[tag.id] ? "✓" : "—") : tags[tag.id]}</b>
                </span>
              ))}
            </div>
            <div className="choice-list">
              {scene.choices.map((choice, index) => (
                <button className="choice-button" key={`${choice.label}-${index}`} onClick={() => makeChoice(index)}>
                  <span className="choice-letter">{index === 0 ? "A" : "B"}</span>
                  <span className="choice-dialogue">“{language === "hi" ? choice.label_hi : choice.label}”</span>
                  <span className="choice-arrow" aria-hidden="true">↗</span>
                </button>
              ))}
            </div>
            <span className="timeout-note">{choiceDuration > 0 ? copy.timeout : copy.noTimerNote}</span>
          </div>
        </section>
      )}

      {screen === "ending" && activeEnding && (
        <section className="ending-screen screen-enter">
          <header className="story-header">
            <span className="story-brand"><i>11</i>:47</span>
            <span className="chapter-pill">{copy.ending}</span>
            <div className="story-tools">
              <button className="language-toggle" onClick={toggleLanguage}>{copy.languageButton}</button>
              {motionControl}
              <span className="sound-button" aria-hidden="true">✦</span>
            </div>
          </header>
          <div className="ending-art" aria-hidden="true"><div className="ending-door" /><div className="ending-glow" /></div>
          <div className="ending-content">
            <span className="scene-kicker">{copy.endingLabel(String(progress.unlocked).padStart(2, "0"), progress.total)}</span>
            <h1>{language === "hi" ? activeEnding.name_hi : activeEnding.name}</h1>
            <div className="ending-copy">{(language === "hi" ? activeEnding.text_hi : activeEnding.text).split("\n").map((line) => <p key={line}>{line}</p>)}</div>
            <div className="ending-progress">
              <div><span>{copy.endingCount(progress.unlocked, progress.total)}</span><b>{progress.unlocked}/{progress.total}</b></div>
              <div className="ending-track"><i style={{ width: `${(progress.unlocked / progress.total) * 100}%` }} /></div>
            </div>
            <div className="locked-endings">
              {progress.endings.map((ending) => {
                const unlocked = unlockedEndings.includes(ending.id);
                return <div className={`ending-chip ${unlocked ? "is-unlocked" : ""}`} key={ending.id}>
                  <span>{unlocked ? "✦" : "▧"}</span>{unlocked ? (language === "hi" ? ending.name_hi : ending.name) : "????"}
                </div>;
              })}
            </div>
            <button className="replay-button" onClick={replay}>{copy.replay} <span>↗</span></button>
            <span className="bottom-hint">{copy.footer}</span>
          </div>
        </section>
      )}
      {memoryNote && (
        <div className="memory-overlay" role="status">
          <span>✦</span>
          <p>{copy.memory}</p>
        </div>
      )}
    </main>
  );
}
