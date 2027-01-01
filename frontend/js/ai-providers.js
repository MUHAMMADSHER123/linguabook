"use strict";
(function () {
  // Old versions stored provider secrets in browser localStorage. Remove that legacy entry.
  try { localStorage.removeItem("linguabook.ai.providers.v1"); } catch (_) {}
  // All AI requests now use authenticated same-origin gateway routes.
  window.LinguaAI = { hasKeys: function () { return false; } };
})();
