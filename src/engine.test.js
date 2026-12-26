import test from "node:test";
import assert from "node:assert/strict";
import story from "./data/story.json" with { type: "json" };
import aakhriCall from "./data/aakhri-call.json" with { type: "json" };
import room13 from "./data/room-13.json" with { type: "json" };
import {
  CHOICE_SECONDS,
  normalizeChoiceDuration,
  choose,
  continueScene,
  createInitialTags,
  getEndingProgress,
  getScene
} from "./engine.js";

test("expanded story includes its characters, shared tags, scenes, and five endings", () => {
  assert.equal(story.characters.length, 5);
  assert.deepEqual(createInitialTags(story), { bharosa: 0, sach: 0, khatra: 0 });
  assert.equal(getScene(story, story.start).choices.length, 2);
  assert.equal(story.scenes.scene1.title, "Raat 11:47");
  assert.ok(story.scenes.scene1.text_hi.includes("बारिश हो रही है"));
  assert.equal(story.scenes.scene9.choices.length, 2);
  assert.equal(getEndingProgress(story, []).total, 5);
});

test("choices route correctly and update the shared tag state", () => {
  const initialTags = createInitialTags(story);
  const call = choose(story, "scene1", 0, initialTags);
  assert.equal(call.sceneId, "scene2a");
  assert.deepEqual(call.tags, initialTags);

  const trustChoice = choose(story, "scene2a", 0, call.tags);
  assert.equal(trustChoice.sceneId, "scene3");
  assert.equal(trustChoice.tags.bharosa, 1);

  const doorChoice = choose(story, "scene2b", 0, initialTags);
  assert.equal(doorChoice.sceneId, "scene3");
  assert.deepEqual(doorChoice.tags, { bharosa: 0, sach: 1, khatra: 1 });

  assert.equal(choose(story, "missing", 0).type, "invalid");
});

test("auto scenes apply their entry effects once and continue to the next scene", () => {
  const police = choose(story, "scene6", 0, createInitialTags(story));
  assert.equal(police.sceneId, "scene7a");
  assert.equal(police.tags.sach, 1);
  const afterPolice = continueScene(story, police.sceneId, police.tags);
  assert.equal(afterPolice.sceneId, "scene8");
  assert.equal(afterPolice.tags.sach, 1);

  const factory = choose(story, "scene6", 1, createInitialTags(story));
  assert.equal(factory.sceneId, "scene7b");
  assert.deepEqual(factory.tags, { bharosa: 0, sach: 1, khatra: 3 });
  assert.equal(continueScene(story, factory.sceneId, factory.tags).sceneId, "scene8");
});

test("ordered final-decision rules resolve all five endings", () => {
  const finalChoice = (index, tags) => choose(story, "scene9", index, tags).sceneId;
  assert.equal(finalChoice(1, { bharosa: 0, sach: 0, khatra: 3 }), "ending_last_call");
  assert.equal(finalChoice(1, { bharosa: 0, sach: 0, khatra: 2 }), "ending_witness");
  assert.equal(finalChoice(0, { bharosa: 2, sach: 3, khatra: 0 }), "ending_homecoming");
  assert.equal(finalChoice(0, { bharosa: 1, sach: 3, khatra: 0 }), "ending_unfinished_apology");
  assert.equal(finalChoice(0, { bharosa: 1, sach: 2, khatra: 0 }), "ending_shadow");
});

test("ending progress counts unique unlocked endings and the choice timer stays ten seconds", () => {
  assert.equal(CHOICE_SECONDS, 10);
  assert.equal(normalizeChoiceDuration("30"), 30);
  assert.equal(normalizeChoiceDuration("0"), 0);
  assert.equal(normalizeChoiceDuration("11"), CHOICE_SECONDS);
  assert.equal(normalizeChoiceDuration(null), CHOICE_SECONDS);
  assert.equal(getEndingProgress(story, ["ending_last_call", "ending_homecoming", "ending_last_call"]).unlocked, 2);
});

test("Aakhri Call keeps boolean and numeric tags while branching to both major paths", () => {
  const initialTags = createInitialTags(aakhriCall);
  assert.deepEqual(initialTags, {
    kabirTrust: 0,
    meeraTrust: 0,
    fileToPolice: false,
    searchedAlone: false,
    caution: 0
  });

  const cautiousChoice = choose(aakhriCall, "scene1", 1, initialTags);
  assert.equal(cautiousChoice.sceneId, "scene2");
  assert.equal(cautiousChoice.tags.caution, 1);

  const soloPath = choose(aakhriCall, "scene4", 1, cautiousChoice.tags);
  assert.equal(soloPath.sceneId, "scene4b");
  assert.equal(soloPath.tags.searchedAlone, true);

  const policePath = choose(aakhriCall, "scene7", 0, soloPath.tags);
  assert.equal(policePath.sceneId, "scene8a");
  assert.equal(policePath.tags.fileToPolice, true);
  assert.equal(continueScene(aakhriCall, policePath.sceneId, policePath.tags).sceneId, "scene9");
});

test("Aakhri Call resolves its three endings from final choice and trust tags", () => {
  const endingChoice = (choiceIndex, tags) => choose(aakhriCall, "scene9", choiceIndex, tags).sceneId;
  const initialTags = createInitialTags(aakhriCall);
  assert.equal(endingChoice(0, initialTags), "ending_own_choice");

  const trustedTags = { ...initialTags, kabirTrust: 1, meeraTrust: 1 };
  assert.equal(endingChoice(1, trustedTags), "ending_together");
  assert.equal(endingChoice(0, { ...trustedTags, fileToPolice: true }), "ending_incomplete_trust");
  assert.equal(endingChoice(1, { ...initialTags, kabirTrust: -1 }), "ending_incomplete_trust");
  assert.equal(getEndingProgress(aakhriCall, []).total, 3);
});

test("Room 13 keeps choice branches and their consequences through to the ending", () => {
  const tags = createInitialTags(room13);
  const opening = continueScene(room13, "scene1", tags);
  assert.equal(opening.sceneId, "scene2");

  const backup = choose(room13, "scene2", 1, opening.tags);
  assert.equal(backup.tags.evidenceBackup, true);
  assert.equal(backup.tags.curiosity, 1);

  const investigateAlone = choose(room13, "scene4", 0, backup.tags);
  assert.equal(investigateAlone.sceneId, "scene4a");
  const register = continueScene(room13, investigateAlone.sceneId, investigateAlone.tags);
  assert.equal(register.sceneId, "scene5");

  const recordVoice = choose(room13, "scene7", 1, register.tags);
  assert.equal(recordVoice.sceneId, "scene7b");
  assert.equal(recordVoice.tags.evidenceRecorded, true);
  const mirror = continueScene(room13, recordVoice.sceneId, recordVoice.tags);
  assert.equal(mirror.sceneId, "scene8");
  assert.equal(continueScene(room13, mirror.sceneId, mirror.tags).sceneId, "scene9");
});

test("Room 13's final choices select all three endings", () => {
  const tags = createInitialTags(room13);
  assert.equal(choose(room13, "scene9", 0, tags).sceneId, "ending_morning");
  assert.equal(choose(room13, "scene9", 1, tags).sceneId, "ending_locked_room");
  assert.equal(
    choose(room13, "scene9", 2, { ...tags, doorOpened: true }).sceneId,
    "ending_new_entry"
  );
  assert.equal(getEndingProgress(room13, []).total, 3);
});
