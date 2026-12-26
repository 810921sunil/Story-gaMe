export const CHOICE_SECONDS = 10;
export const CHOICE_TIME_OPTIONS = [0, 5, 10, 15, 20, 30, 45, 60];

export function normalizeChoiceDuration(value) {
  if (value === null || value === "") return CHOICE_SECONDS;
  const seconds = Number(value);
  return CHOICE_TIME_OPTIONS.includes(seconds) ? seconds : CHOICE_SECONDS;
}

export function getScene(story, sceneId) {
  return story.scenes[sceneId] ?? null;
}

export function createInitialTags(story) {
  return Object.fromEntries(story.tags.map((tag) => [tag.id, tag.start]));
}

export function applyTagEffects(tags, effects = {}) {
  const nextTags = { ...tags };
  Object.entries(effects).forEach(([tag, amount]) => {
    if (Object.prototype.hasOwnProperty.call(nextTags, tag)) {
      nextTags[tag] = typeof nextTags[tag] === "number" && typeof amount === "number"
        ? nextTags[tag] + amount
        : amount;
    }
  });
  return nextTags;
}

export function conditionMatches(tags, conditions = {}) {
  return Object.entries(conditions).every(([tag, rules]) => {
    const value = tags[tag];
    return Object.entries(rules).every(([operator, target]) => {
      if (operator === "gte") return value >= target;
      if (operator === "lte") return value <= target;
      if (operator === "equals") return value === target;
      return false;
    });
  });
}

function enterScene(story, sceneId, tags) {
  const scene = getScene(story, sceneId);
  if (!scene) return { type: "invalid" };
  return {
    type: "scene",
    sceneId,
    tags: applyTagEffects(tags, scene.entryEffects)
  };
}

export function choose(story, sceneId, choiceIndex, currentTags = createInitialTags(story)) {
  const scene = getScene(story, sceneId);
  const choice = scene?.choices?.[choiceIndex];
  if (!choice) return { type: "invalid", tags: currentTags };

  const tags = applyTagEffects(currentTags, choice.effects);
  if (scene.finalDecision) {
    const choiceLetter = choice.choice || (choiceIndex === 0 ? "A" : "B");
    const rule = story.endingRules.find((candidate) =>
      (candidate.choice === choiceLetter || candidate.choice === "*") &&
      (candidate.else === true || conditionMatches(tags, candidate.if))
    );
    if (!rule || !getScene(story, rule.ending)?.ending) {
      return { type: "invalid", tags };
    }
    return {
      type: "ending",
      sceneId: rule.ending,
      ending: getScene(story, rule.ending).ending,
      tags
    };
  }

  const conditionalNext = choice.nextRules?.find((rule) => conditionMatches(tags, rule.if))?.next;
  return enterScene(story, conditionalNext || choice.next, tags);
}

export function continueScene(story, sceneId, tags) {
  const scene = getScene(story, sceneId);
  if (!scene?.next) return { type: "invalid", tags };
  return enterScene(story, scene.next, tags);
}

export function getEndingProgress(story, unlockedIds) {
  const endings = Object.entries(story.scenes)
    .filter(([, scene]) => scene.ending)
    .map(([id, scene]) => ({ id, ...scene.ending }));

  return {
    total: endings.length,
    unlocked: endings.filter((ending) => unlockedIds.includes(ending.id)).length,
    endings
  };
}
