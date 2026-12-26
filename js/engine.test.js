const assert = require("node:assert");
const StoryEngine = require("./engine");

const testStory = {
  world: { trust: 0, anger: 0, secret: false },
  characters: [{ id: "a", name: "A", start_scene: "a1" }],
  scenes: {
    a1: {
      character: "a",
      choices: [
        { label: "Trust", effects: { trust: 3, secret: true }, next: "a2" },
        { label: "Hide", effects: { trust: -2, anger: 2 }, next: "a2" }
      ]
    },
    a2: {
      character: "a",
      choices: [],
      next_rules: [
        { if: { trust: { gte: 3 } }, next: "warm" },
        { if: { anger: { lte: 1 } }, next: "calm" },
        { if: { secret: true }, next: "secret" },
        { else: true, next: "cold" }
      ]
    },
    warm: { character: "a", choices: [], ending: { title: "Warm", text: "Warm ending" } },
    calm: { character: "a", choices: [], ending: { title: "Calm", text: "Calm ending" } },
    secret: { character: "a", choices: [], ending: { title: "Secret", text: "Secret ending" } },
    cold: { character: "a", choices: [], ending: { title: "Cold", text: "Cold ending" } }
  }
};

function test(name, fn) {
  fn();
  console.log("PASS " + name);
}

test("choice applies number effects", () => {
  const engine = new StoryEngine(testStory);
  engine.start();
  engine.choose(0);
  assert.strictEqual(engine.world.trust, 3);
});

test("choice sets boolean flags", () => {
  const engine = new StoryEngine(testStory);
  engine.start();
  engine.choose(0);
  assert.strictEqual(engine.world.secret, true);
});

test("gte condition resolves first matching rule", () => {
  const engine = new StoryEngine(testStory);
  engine.start();
  engine.choose(0);
  assert.strictEqual(engine.resolveNextRules(engine.getScene()), "warm");
});

test("equals and false conditions work", () => {
  const engine = new StoryEngine(testStory);
  engine.start();
  assert.strictEqual(engine.conditionMatches({ secret: false }), true);
  assert.strictEqual(engine.conditionMatches({ trust: { equals: 0 } }), true);
});

test("restore uses saved world and scene", () => {
  const engine = new StoryEngine(testStory);
  const restored = engine.restore({
    world: { trust: 4, secret: true },
    currentSceneId: "a2",
    visited: ["a1", "a2"],
    choices: []
  });
  assert.strictEqual(restored.character, "a");
  assert.strictEqual(engine.world.trust, 4);
});

test("tag effect supports explicit set and configured bounds", () => {
  const story = JSON.parse(JSON.stringify(testStory));
  story.tags = [{ name: "trust", type: "number", start: 0, min: 0, max: 5 }];
  story.scenes.a1.choices[0].effects = { trust: { action: "set", value: 9 } };
  const engine = new StoryEngine(story);
  engine.start();
  engine.choose(0);
  assert.strictEqual(engine.world.trust, 5);
});

test("entry conditions prevent entering scenes that do not match", () => {
  const story = JSON.parse(JSON.stringify(testStory));
  story.scenes.a2.entry_conditions = [{ secret: true }];
  const engine = new StoryEngine(story);
  engine.start();
  assert.strictEqual(engine.goTo("a2"), null);
  engine.choose(0);
  assert.strictEqual(engine.currentSceneId, "a2");
});

test("choice visibility and conditional destinations use shared world tags", () => {
  const story = JSON.parse(JSON.stringify(testStory));
  story.scenes.a1.choices[0].visibility_rule = { trust: { gte: 1 } };
  story.scenes.a1.choices[1].conditional_next = {
    if: { secret: true },
    next: "warm",
    else: "cold"
  };
  const engine = new StoryEngine(story);
  engine.start();
  assert.strictEqual(engine.getAvailableChoices(engine.getScene()).length, 1);
  engine.choose(1);
  assert.strictEqual(engine.currentSceneId, "warm");
});
