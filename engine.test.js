import test from "node:test";
import assert from "node:assert/strict";
import story from "./data/story.json" with { type: "json" };
import {
  CHOICE_SECONDS,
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
  assert.equal(getEndingProgress(story, ["ending_last_call", "ending_homecoming", "ending_last_call"]).unlocked, 2);
});
