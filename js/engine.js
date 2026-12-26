(function (root) {
  "use strict";

  class StoryEngine {
    constructor(story) {
      this.story = story;
      this.world = { ...story.world };
      this.visited = [];
      this.choices = [];
      this.currentSceneId = null;
      this.sceneStartedAt = null;
    }

    start() {
      this.world = { ...this.story.world };
      this.visited = [];
      this.choices = [];
      const firstCharacter = this.story.characters.find((character) => character.id === this.story.startingCharacter) || this.story.characters[0];
      this.goTo(firstCharacter.start_scene);
      return this.getScene();
    }

    restore(saved) {
      if (!saved || !saved.world || !saved.currentSceneId) return this.start();
      this.world = { ...this.story.world, ...saved.world };
      this.visited = Array.isArray(saved.visited) ? saved.visited : [];
      this.choices = Array.isArray(saved.choices) ? saved.choices : [];
      this.currentSceneId = saved.currentSceneId;
      this.sceneStartedAt = Date.now();
      return this.getScene();
    }

    getScene() {
      return this.story.scenes[this.currentSceneId] || null;
    }

    goTo(sceneId) {
      if (!this.story.scenes[sceneId]) return null;
      const entryConditions = this.story.scenes[sceneId].entry_conditions || [];
      if (!entryConditions.every((condition) => this.conditionMatches(condition))) return null;
      this.currentSceneId = sceneId;
      this.sceneStartedAt = Date.now();
      this.visited.push(sceneId);
      return this.getScene();
    }

    applyEffects(effects) {
      effects = effects || {};
      Object.keys(effects).forEach((key) => {
        const value = effects[key];
        if (value && typeof value === "object" && value.action) {
          const current = this.world[key];
          if (value.action === "set") this.world[key] = value.value;
          else if (value.action === "on") this.world[key] = true;
          else if (value.action === "off") this.world[key] = false;
          else if (value.action === "subtract") this.world[key] = (current || 0) - Number(value.value || 0);
          else if (value.action === "add") this.world[key] = (current || 0) + Number(value.value || 0);
          return;
        }
        if (typeof value === "number") {
          this.world[key] = (this.world[key] || 0) + value;
        } else if (typeof value === "boolean") {
          this.world[key] = value;
        }
        const tag = (this.story.tags || []).find((item) => item.name === key);
        if (tag && typeof this.world[key] === "number") {
          if (typeof tag.min === "number") this.world[key] = Math.max(tag.min, this.world[key]);
          if (typeof tag.max === "number") this.world[key] = Math.min(tag.max, this.world[key]);
        }
      });
    }

    conditionMatches(condition) {
      return Object.keys(condition).every((key) => {
        const rule = condition[key];
        if (typeof rule === "boolean") return this.world[key] === rule;
        if (typeof rule !== "object" || rule === null) return this.world[key] === rule;
        if (Object.prototype.hasOwnProperty.call(rule, "gte")) {
          return (this.world[key] || 0) >= rule.gte;
        }
        if (Object.prototype.hasOwnProperty.call(rule, "lte")) {
          return (this.world[key] || 0) <= rule.lte;
        }
        if (Object.prototype.hasOwnProperty.call(rule, "equals")) {
          return this.world[key] === rule.equals;
        }
        return false;
      });
    }

    resolveNextRules(scene) {
      if (!scene || !Array.isArray(scene.next_rules)) return null;
      for (const rule of scene.next_rules) {
        if (rule.else === true || (rule.if && this.conditionMatches(rule.if))) {
          return rule.next;
        }
      }
      return null;
    }

    choose(choiceIndex) {
      const scene = this.getScene();
      if (!scene || !Array.isArray(scene.choices) || !scene.choices[choiceIndex]) {
        return null;
      }
      const choice = scene.choices[choiceIndex];
      if (choice.visibility_rule && !this.conditionMatches(choice.visibility_rule)) return null;
      const timeTakenMs = this.sceneStartedAt ? Date.now() - this.sceneStartedAt : 0;
      this.applyEffects(choice.effects);
      this.choices.push({
        sceneId: scene.id || this.currentSceneId,
        choiceIndex,
        label: choice.label,
        timeTakenMs
      });
      let next = choice.next;
      if (choice.conditional_next) {
        next = this.conditionMatches(choice.conditional_next.if || {})
          ? choice.conditional_next.next
          : (choice.conditional_next.else || choice.conditional_next.fallback || next);
      }
      if (choice.reaction_video) this.lastReactionVideo = choice.reaction_video;
      return this.goTo(next);
    }

    autoAdvance() {
      const scene = this.getScene();
      const nextId = this.resolveNextRules(scene);
      return nextId ? this.goTo(nextId) : null;
    }

    getCharacter(characterId) {
      return this.story.characters.find((character) => character.id === characterId) || null;
    }

    getAvailableChoices(scene) {
      return (scene && scene.choices ? scene.choices : [])
        .map((choice, index) => ({ choice, index }))
        .filter((item) => !item.choice.visibility_rule || this.conditionMatches(item.choice.visibility_rule));
    }

    serialize() {
      return {
        world: this.world,
        currentSceneId: this.currentSceneId,
        visited: this.visited,
        choices: this.choices
      };
    }
  }

  root.StoryEngine = StoryEngine;
  if (typeof module !== "undefined" && module.exports) module.exports = StoryEngine;
})(typeof window !== "undefined" ? window : globalThis);
