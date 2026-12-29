"use strict";
/* Saqlash: Telegram CloudStorage (4096 belgi limiti — uzun ro'yxatlar bo'linadi),
   oddiy brauzerda localStorage. Barcha kalitlar "lb:" prefiksida. */

(function () {
  var PREFIX = "lb:";
  var memory = {}; // oxirgi chora: xotirada (reload'da yo'qoladi)

  function cloud() {
    try {
      var s = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.CloudStorage;
      return s && typeof s.getItem === "function" ? s : null;
    } catch (e) { return null; }
  }

  function localGet(key) {
    try { return localStorage.getItem(PREFIX + key); } catch (e) { return memory[PREFIX + key] || null; }
  }
  function localSet(key, value) {
    try { localStorage.setItem(PREFIX + key, value); }
    catch (e) { memory[PREFIX + key] = value; }
  }
  function localRemove(key) {
    try { localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
    delete memory[PREFIX + key];
  }

  // CloudStorage getItem: callback (key, error, value)
  function cloudGet(key) {
    return new Promise(function (resolve) {
      var c = cloud();
      if (!c) { resolve(localGet(key)); return; }
      try {
        c.getItem(PREFIX + key, function (err, value) {
          if (!err && typeof value === "string") resolve(value);
          else resolve(localGet(key)); // xato bo'lsa local nusxaga tushamiz
        });
      } catch (e) { resolve(localGet(key)); }
    });
  }

  function cloudSet(key, value) {
    return new Promise(function (resolve) {
      localSet(key, value); // har doim lokal nusxa ham yoziladi (tezlik + fallback)
      var c = cloud();
      if (!c) { resolve(true); return; }
      try {
        c.setItem(PREFIX + key, value, function (err, ok) { resolve(!err && ok !== false); });
      } catch (e) { resolve(false); }
    });
  }

  function cloudRemove(key) {
    return new Promise(function (resolve) {
      localRemove(key);
      var c = cloud();
      if (!c) { resolve(true); return; }
      try { c.removeItem(PREFIX + key, function (err) { resolve(!err); }); }
      catch (e) { resolve(false); }
    });
  }

  /* --- Qiymatlarni bo'lish (chunking): 4096 limitidan oshsa bir nechta kalitga --- */
  var CHUNK = 3000;

  function setValue(key, value) {
    if (value.length <= CHUNK) {
      return cloudSet(key, value).then(function () { return cloudRemove(key + ".__parts"); });
    }
    var parts = [];
    for (var i = 0; i < value.length; i += CHUNK) parts.push(value.slice(i, i + CHUNK));
    var jobs = [cloudSet(key, String(parts.length))];
    parts.forEach(function (part, idx) { jobs.push(cloudSet(key + ".__p" + idx, part)); });
    return Promise.all(jobs).then(function () { return cloudSet(key + ".__meta", "chunked:" + parts.length); });
  }

  function getValue(key) {
    return cloudGet(key + ".__meta").then(function (meta) {
      if (meta && meta.indexOf("chunked:") === 0) {
        var n = parseInt(meta.slice(8), 10) || 0;
        var jobs = [];
        for (var i = 0; i < n; i++) jobs.push(cloudGet(key + ".__p" + i));
        return Promise.all(jobs).then(function (chunks) {
          var joined = chunks.map(function (x) { return x || ""; }).join("");
          return joined || null;
        });
      }
      return cloudGet(key);
    });
  }

  function removeValue(key) {
    return cloudGet(key + ".__meta").then(function (meta) {
      var jobs = [cloudRemove(key), cloudRemove(key + ".__meta")];
      if (meta && meta.indexOf("chunked:") === 0) {
        var n = parseInt(meta.slice(8), 10) || 0;
        for (var i = 0; i < n; i++) jobs.push(cloudRemove(key + ".__p" + i));
      }
      return Promise.all(jobs);
    });
  }

  /* --- JSON yordamchilari --- */
  function getJSON(key, fallback) {
    return getValue(key).then(function (raw) {
      if (!raw) return fallback;
      try { return JSON.parse(raw); } catch (e) { return fallback; }
    });
  }
  function setJSON(key, value) { return setValue(key, JSON.stringify(value)); }

  /* --- Ilova holati --- */
  var state = {
    profile: null,      // { goal, level, weaknesses[], placementScore, placementCompletedAt }
    lessons: [],        // Lesson[] (Mening kitobim)
    completed: [],      // lessonId[]
    settings: null,     // { speed } — kalitlar bu yerda yo'q, ular faqat admin serverida
    curriculum: null,   // Chapter[] (AI mundarija keshi)
    adminToken: "",     // admin paneli sessiya tokeni (kalit emas)
  };

  function loadAll() {
    return Promise.all([
      getJSON("profile", null),
      getJSON("lessons", []),
      getJSON("completed", []),
      getJSON("settings", null),
      getJSON("curriculum", null),
      getValue("adminToken"),
    ]).then(function (r) {
      state.profile = r[0] || null;
      state.lessons = Array.isArray(r[1]) ? r[1] : [];
      state.completed = Array.isArray(r[2]) ? r[2] : [];
      state.settings = r[3] || null;
      // Eski foydalanuvchi kalitlari qolgan bo'lsa — darhol tozalaymiz (ular endi ishlatilmaydi)
      if (state.settings && (state.settings.geminiKey || state.settings.elevenKey)) {
        state.settings = { speed: state.settings.speed === 0.75 ? 0.75 : 1 };
        setJSON("settings", state.settings);
      }
      state.curriculum = Array.isArray(r[4]) && r[4].length ? r[4] : null;
      state.adminToken = r[5] || "";
      return state;
    });
  }

  function saveProfile(profile) { state.profile = profile; return setJSON("profile", profile); }
  function saveLessons(lessons) { state.lessons = lessons; return setJSON("lessons", lessons); }
  function saveCompleted(list) { state.completed = list; return setJSON("completed", list); }
  function saveSettings(settings) { state.settings = settings; return setJSON("settings", settings); }
  function saveCurriculum(list) { state.curriculum = list; return setJSON("curriculum", list); }

  function addLesson(lesson) {
    var exists = state.lessons.some(function (x) { return x.id === lesson.id; });
    var next = exists ? state.lessons.map(function (x) { return x.id === lesson.id ? lesson : x; })
      : [lesson].concat(state.lessons);
    return saveLessons(next);
  }
  function removeLesson(id) {
    return saveLessons(state.lessons.filter(function (x) { return x.id !== id; }))
      .then(function () { return saveCompleted(state.completed.filter(function (x) { return x !== id; })); });
  }
  function markCompleted(id) {
    if (state.completed.indexOf(id) !== -1) return Promise.resolve();
    return saveCompleted(state.completed.concat([id]));
  }

  window.LinguaStore = {
    state: state,
    loadAll: loadAll,
    getJSON: getJSON,
    setJSON: setJSON,
    saveProfile: saveProfile,
    saveLessons: saveLessons,
    saveCompleted: saveCompleted,
    saveSettings: saveSettings,
    saveCurriculum: saveCurriculum,
    addLesson: addLesson,
    removeLesson: removeLesson,
    markCompleted: markCompleted,
    isTelegram: function () { return !!cloud(); },
  };
})();
