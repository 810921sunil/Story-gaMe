(function (root) {
  "use strict";

  const STORAGE_KEY = "midnightStoriesAnalytics";

  function read() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch (_) {
      return [];
    }
  }

  function write(events) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events.slice(-1000)));
  }

  function log(event) {
    const events = read();
    events.push({
      ...event,
      at: new Date().toISOString(),
      sessionId: getSessionId()
    });
    write(events);
  }

  function getSessionId() {
    let id = sessionStorage.getItem("storySessionId");
    if (!id) {
      id = Math.random().toString(36).slice(2);
      sessionStorage.setItem("storySessionId", id);
    }
    return id;
  }

  function clear() {
    localStorage.removeItem(STORAGE_KEY);
  }

  root.StoryLog = { read, write, log, clear };
})(typeof window !== "undefined" ? window : globalThis);
