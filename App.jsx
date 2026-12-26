import { useEffect, useRef, useState } from "react";
import story from "./data/story.json";
import { CHOICE_SECONDS, choose, continueScene, createInitialTags, getEndingProgress, getScene } from "./engine.js";

const ENDINGS_KEY = "story-1147-unlocked-endings";
const LANGUAGE_KEY = "story-1147-language";
const COPY = {
  hinglish: {
    incoming: "INCOMING CALL", unknownSignal: "MOBILE · UNKNOWN SIGNAL", calling: "Calling…",
    hook: "Ek saal baad. Raat ke 11:47.", answer: "Call uthao", tapAnswer: "TAP TO ANSWER",
    yearLater: "EK SAAL BAAD", night: "EK ANJAANI RAAT",
    onPhone: "ROHAN · LINE PAR", restart: "Restart story", tapContinue: "TAP TO CONTINUE",
    continue: "Aage badho", decision: "AAPKA FAISLA", timer: "FAISLA KARNE KA WAQT",
    question: "Ab kya karoge?", subQuestion: "Jo bhi chuno, kuch badal jayega.",
    timeout: "WAQT KHATAM HUA TOH B: APNE AAP CHUNA JAYEGA", ending: "IS RAAT KA ANJAAM",
    memory: "Yeh faisla yaad rakha jayega.", endingCount: (count, total) => `${total} mein se ${count} ending mili`,
    replay: "Doosra raasta aazmao", footer: "HAR CHOICE EK NAYA ANJAAM",
    endingLabel: (number, total) => `ENDING ${number} / ${total}`,
    languageButton: "हिंदी", languageName: "Hinglish",
    part: (number) => `HISSA ${number}`,
    tags: { bharosa: "BHAROSA", sach: "SACH", khatra: "KHATRA" },
    continueScene: "AAGE BADHO"
  },
  hi: {
    incoming: "आ रही कॉल", unknownSignal: "मोबाइल · अनजान सिग्नल", calling: "कॉल जारी है…",
    hook: "एक साल बाद। रात के 11:47 बजे।", answer: "कॉल उठाएँ", tapAnswer: "जवाब देने के लिए टैप करें",
    yearLater: "एक साल बाद", night: "एक अनजान रात",
    onPhone: "रोहन · फ़ोन पर", restart: "कहानी फिर से शुरू करें", tapContinue: "आगे बढ़ने के लिए टैप करें",
    continue: "आगे बढ़ें", decision: "आपका फ़ैसला", timer: "फ़ैसला करने का समय",
    question: "अब आप क्या करेंगे?", subQuestion: "आपका हर चुनाव कुछ बदल देगा।",
    timeout: "समय पूरा होने पर विकल्प B अपने-आप चुना जाएगा", ending: "इस रात का अंजाम",
    memory: "यह फ़ैसला याद रखा जाएगा।", endingCount: (count, total) => `${total} में से ${count} अंत ${count === 1 ? "मिला" : "मिले"}`,
    replay: "दूसरा रास्ता आज़माएँ", footer: "हर चुनाव एक नया अंजाम",
    endingLabel: (number, total) => `अंत ${number} / ${total}`,
    languageButton: "Hinglish", languageName: "हिंदी",
    part: (number) => `हिस्सा ${number}`,
    tags: { bharosa: "भरोसा", sach: "सच", khatra: "ख़तरा" },
    continueScene: "आगे बढ़ें"
  }
};

function readUnlockedEndings() {
  try {
    const saved = JSON.parse(localStorage.getItem(ENDINGS_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [screen, setScreen] = useState("ring");
  const [sceneId, setSceneId] = useState(story.start);
  const [typedLength, setTypedLength] = useState(0);
  const [choiceTime, setChoiceTime] = useState(CHOICE_SECONDS);
  const [memoryNote, setMemoryNote] = useState(false);
  const [language, setLanguage] = useState(() => localStorage.getItem(LANGUAGE_KEY) || "hinglish");
  const [tags, setTags] = useState(() => createInitialTags(story));
  const [unlockedEndings, setUnlockedEndings] = useState(readUnlockedEndings);
  const [ringDismissed, setRingDismissed] = useState(false);
  const timerRef = useRef(null);
  const memoryTimerRef = useRef(null);
  const scene = getScene(story, sceneId);
  const text = scene ? (language === "hi" ? scene.text_hi || scene.text : scene.text) : "";
  const copy = COPY[language];
  const typingDone = typedLength >= text.length;
  const progress = getEndingProgress(story, unlockedEndings);
  const activeEnding = screen === "ending" ? getScene(story, sceneId)?.ending : null;

  useEffect(() => {
    if (screen !== "story" || typingDone) return undefined;
    const interval = window.setInterval(() => {
      setTypedLength((length) => Math.min(text.length, length + 1));
    }, 26);
    return () => window.clearInterval(interval);
  }, [screen, sceneId, text.length, typingDone]);

  useEffect(() => {
    if (screen !== "choices") return undefined;
    setChoiceTime(CHOICE_SECONDS);
    const startedAt = Date.now();
    timerRef.current = window.setInterval(() => {
      const remaining = Math.max(0, CHOICE_SECONDS - (Date.now() - startedAt) / 1000);
      setChoiceTime(remaining);
      if (remaining <= 0) {
        window.clearInterval(timerRef.current);
        makeChoice(1);
      }
    }, 50);
    return () => window.clearInterval(timerRef.current);
  }, [screen, sceneId]);

  useEffect(() => {
    localStorage.setItem(ENDINGS_KEY, JSON.stringify(unlockedEndings));
  }, [unlockedEndings]);

  useEffect(() => {
    localStorage.setItem(LANGUAGE_KEY, language);
    document.documentElement.lang = language === "hi" ? "hi" : "en";
  }, [language]);

  function toggleLanguage() {
    setLanguage((current) => current === "hi" ? "hinglish" : "hi");
    if (screen === "story") setTypedLength(0);
  }

  function beginStory() {
    if ("vibrate" in navigator) navigator.vibrate([100, 70, 140]);
    setRingDismissed(true);
    setSceneId(story.start);
    setTypedLength(0);
    setTags(createInitialTags(story));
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
      setUnlockedEndings((previous) => previous.includes(result.sceneId) ? previous : [...previous, result.sceneId]);
      setSceneId(result.sceneId);
      setScreen("ending");
      return;
    }
    setSceneId(result.sceneId);
    setTypedLength(0);
    setScreen("story");
  }

  function makeChoice(index) {
    window.clearInterval(timerRef.current);
    const result = choose(story, sceneId, index, tags);
    if (result.type === "invalid") return;
    setTags(result.tags);
    setMemoryNote(true);
    memoryTimerRef.current = window.setTimeout(() => applyChoiceResult(result), 1200);
  }

  function advanceScene() {
    const result = continueScene(story, sceneId, tags);
    if (result.type === "invalid") return;
    setTags(result.tags);
    setSceneId(result.sceneId);
    setTypedLength(0);
  }

  function replay() {
    window.clearTimeout(memoryTimerRef.current);
    setMemoryNote(false);
    setSceneId(story.start);
    setTypedLength(0);
    setTags(createInitialTags(story));
    setScreen("ring");
    setRingDismissed(false);
  }

  const visibleText = text.slice(0, typedLength);
  const visibleLines = visibleText.split("\n");
  const chapter = sceneId === story.start
    ? copy.yearLater
    : scene?.ending
      ? copy.ending
      : (language === "hi" ? scene?.title_hi : scene?.title) || sceneId.toUpperCase();

  return (
    <main className={`stage mood-${scene?.mood ?? (activeEnding ? getScene(story, sceneId).mood : "phone")}`}>
      <div className="grain" aria-hidden="true" />
      {screen === "ring" && (
        <section className="incoming-call screen-enter" aria-labelledby="incoming-title">
          <div className="topline"><span>{copy.incoming}</span><span>11:47 PM</span><button className="language-toggle" onClick={toggleLanguage}>{copy.languageButton}</button></div>
          <div className="call-scene">
            <div className={`ring-orbit ${ringDismissed ? "ring-stopped" : ""}`} aria-hidden="true">
              <span /><span /><span />
            </div>
            <div className="phone-glyph" aria-hidden="true"><span>☎</span></div>
            <span className="call-status">{copy.unknownSignal}</span>
            <h1 id="incoming-title">Rohan</h1>
            <p>{copy.calling}</p>
          </div>
          <div className="incoming-bottom">
            <p className="hook-line">{copy.hook}</p>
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
            <button className="language-toggle" onClick={(event) => { event.stopPropagation(); toggleLanguage(); }}>{copy.languageButton}</button>
            <button className="sound-button" aria-label={copy.restart} onClick={(event) => { event.stopPropagation(); replay(); }}>↺</button>
          </header>
          <div className="scene-art" aria-hidden="true">
            <div className="moon" />
            <div className="window-light" />
            <div className="door"><div className="door-handle" /></div>
            <div className="room-floor" />
            <div className="phone-light"><span>ROHAN</span><b>☎</b></div>
            <div className="scene-shade" />
          </div>
          <div className="story-copy" role="button" tabIndex={0} onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") revealChoices();
          }}>
            <span className="scene-kicker">
              {language === "hi"
                ? story.characters.find((character) => character.name === scene?.speaker)?.name_hi || scene?.speaker || copy.night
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
            <button className="language-toggle" onClick={toggleLanguage}>{copy.languageButton}</button>
            <span className="sound-button" aria-hidden="true">●</span>
          </header>
          <div className="choice-backdrop" aria-hidden="true"><div className="door" /><div className="scene-shade" /></div>
          <div className="choice-content">
            <div className="choice-timer">
              <div className="timer-label"><span>{copy.timer}</span><b>{Math.ceil(choiceTime)}s</b></div>
              <div className="timer-track"><i style={{ transform: `scaleX(${choiceTime / CHOICE_SECONDS})` }} /></div>
            </div>
            <h1>{copy.question}</h1>
            <p>{copy.subQuestion}</p>
            <div className="tag-hud" aria-label={language === "hi" ? "कहानी के टैग" : "Story tags"}>
              {story.tags.map((tag) => (
                <span key={tag.id}>{copy.tags[tag.id]} <b>{tags[tag.id]}</b></span>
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
            <span className="timeout-note">{copy.timeout}</span>
          </div>
        </section>
      )}

      {screen === "ending" && activeEnding && (
        <section className="ending-screen screen-enter">
          <header className="story-header">
            <span className="story-brand"><i>11</i>:47</span>
            <span className="chapter-pill">{copy.ending}</span>
            <button className="language-toggle" onClick={toggleLanguage}>{copy.languageButton}</button>
            <span className="sound-button" aria-hidden="true">✦</span>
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
