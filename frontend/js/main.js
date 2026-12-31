"use strict";
/* LinguaBook Mini — asosiy fayl: start, ekran almashinuvi, onboarding, placement testi, AI dars yaratish.
   Ma'lumot: Telegram CloudStorage (store.js), brauzerda localStorage. Server bo'lsa api/ orqali AI. */

(function () {
  var D = window.LinguaData;
  var S = window.LinguaStore;
  var TG = window.LinguaTG;

  var root = document.getElementById("screen-root");
  var API_BASE = (window.LINGUA_API_BASE || "").replace(/\/+$/, "");
  function apiUrl(path) {
    var clean = String(path || "").replace(/^\/+/, "");
    return API_BASE ? API_BASE + "/" + clean : clean;
  }
  window.LinguaApiUrl = apiUrl;
  var navBtns = document.querySelectorAll(".nav-btn");
  var levelChip = document.getElementById("level-chip");
  var installBtn = document.getElementById("install-btn");
  var currentScreen = "home";

  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  /* ---------- PWA o'rnatish tugmasi (faqat taklif kelganda) ---------- */
  var deferredInstall = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredInstall = e;
    if (installBtn) installBtn.hidden = false;
  });
  if (installBtn) {
    installBtn.hidden = false;
    installBtn.addEventListener("click", function () {
      if (!deferredInstall) {
        TG.showAlert("Ilovani o‘rnatish uchun Chrome menyusini (⋮) oching va ‘Ilovani o‘rnatish’ yoki ‘Bosh ekranga qo‘shish’ni tanlang.");
        return;
      }
      deferredInstall.prompt();
      deferredInstall.userChoice.then(function (choice) {
        deferredInstall = null;
        if (choice && choice.outcome === "accepted") installBtn.hidden = true;
      });
    });
  }
  window.addEventListener("appinstalled", function () {
    if (installBtn) installBtn.hidden = true;
  });

  /* ---------- Topbar ---------- */
  function refreshTopbar() {
    var p = S.state.profile || {};
    if (p.level && levelChip) {
      levelChip.hidden = false;
      levelChip.textContent = p.level;
    } else if (levelChip) {
      levelChip.hidden = true;
    }
  }

  /* ---------- Navigatsiya ---------- */
  function paintNav(screen) {
    navBtns.forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-nav") === screen);
    });
  }

  navBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      var target = b.getAttribute("data-nav");
      TG.haptic("selection");
      show(target);
    });
  });

  function show(screen) {
    currentScreen = screen;
    paintNav(screen);
    if (screen === "home") window.LinguaHome.render(root, app);
    else if (screen === "library") window.LinguaLibrary.render(root, app);
    else if (screen === "tutor") window.LinguaTutor.render(root, app);
    else if (screen === "vocabulary") window.LinguaVocabulary.render(root, app);
    else if (screen === "media") window.LinguaMedia.render(root, app);
    else if (screen === "settings") window.LinguaSettings.render(root, app);
    else if (screen === "onboarding") renderOnboarding();
    window.scrollTo(0, 0);
  }

  function showLesson(lessonId) {
    paintNav("");
    var lesson = S.state.lessons.filter(function (l) { return l.id === lessonId; })[0];
    if (!lesson) {
      TG.showAlert("Dars topilmadi. Kitobimdan qayta ochib ko‘ring.");
      show("library");
      return;
    }
    TG.setBackButton(function () { show("library"); });
    window.LinguaLesson.renderLesson(root, app, lesson);
    window.scrollTo(0, 0);
  }

  function goBackHome() {
    TG.setBackButton(null);
    show("home");
  }

  /* ---------- Onboarding: maqsad tanlash ---------- */
  function renderOnboarding() {
    TG.setBackButton(null);
    root.textContent = "";
    var wrap = el("<div></div>");
    var head = el('<div><div class="kicker">XUSH KELIBSIZ</div><h1>Maqsadingizni tanlang</h1><p class="muted">Gemini barcha misol va dialoglarni aynan shu sohaga moslab yaratadi.</p></div>');
    wrap.appendChild(head);

    D.goals.forEach(function (g) {
      var card = el('<button type="button" class="option-card"><strong></strong><span></span></button>');
      card.querySelector("strong").textContent = g.name;
      card.querySelector("span").textContent = g.desc;
      card.addEventListener("click", function () {
        TG.haptic("light");
        var profile = Object.assign({}, S.state.profile || {}, { goal: g.id });
        S.saveProfile(profile).then(function () {
          renderPlacement();
        });
      });
      wrap.appendChild(card);
    });
    root.appendChild(wrap);
    TG.setMainButton(null, null);
  }

  /* ---------- Placement testi (12 savol) ---------- */
  function scorePlacement(answers) {
    var score = 0;
    var bySkill = { grammar: [0, 0], vocabulary: [0, 0], reading: [0, 0] };
    D.placementQuestions.forEach(function (q, i) {
      if (bySkill[q.skill]) bySkill[q.skill][1]++;
      if (answers[i] === q.correct) {
        score++;
        if (bySkill[q.skill]) bySkill[q.skill][0]++;
      }
    });
    var ratio = score / D.placementQuestions.length;
    var level = ratio < 0.3 ? "A1" : ratio < 0.5 ? "A2" : ratio < 0.7 ? "B1" : ratio < 0.84 ? "B2" : ratio < 1 ? "C1" : "C2";
    var weaknesses = Object.keys(bySkill).filter(function (k) {
      var t = bySkill[k];
      return t[1] > 0 && t[0] / t[1] < 0.6;
    });
    return { score: score, level: level, weaknesses: weaknesses };
  }

  function renderPlacement() {
    TG.setBackButton(function () { renderOnboarding(); });
    root.textContent = "";
    var wrap = el("<div></div>");
    var head = el('<div><div class="kicker">DARAJANI ANIQLASH</div><h1>' + D.placementQuestions.length + ' ta tezkor savol</h1><p class="muted">Har bir savolda bitta javobni tanlang. Xato bo‘lsa ham tushuntirish chiqadi.</p></div>');
    wrap.appendChild(head);

    var answers = {};
    var finishBound = false;
    var list = el("<div></div>");
    D.placementQuestions.forEach(function (q, qi) {
      var card = el('<section class="card"><div class="kicker"></div><h3 class="q-text"></h3><div class="q-opts"></div><div class="q-feed"></div></section>');
      card.querySelector(".kicker").textContent = q.level + " · " + (qi + 1) + "/" + D.placementQuestions.length;
      card.querySelector(".q-text").textContent = q.prompt;
      var opts = card.querySelector(".q-opts");
      var feed = card.querySelector(".q-feed");
      q.options.forEach(function (opt, oi) {
        var b = el('<button type="button" class="option-card quiz-option"><span class="opt-letter"></span><span class="opt-text"></span></button>');
        b.querySelector(".opt-letter").textContent = String.fromCharCode(65 + oi);
        b.querySelector(".opt-text").textContent = opt;
        b.addEventListener("click", function () {
          if (answers[qi] !== undefined) return;
          answers[qi] = oi;
          TG.haptic(oi === q.correct ? "success" : "error");
          opts.querySelectorAll(".quiz-option").forEach(function (ob, obi) {
            ob.disabled = true;
            if (obi === q.correct) ob.classList.add("correct");
            else if (obi === oi) ob.classList.add("wrong");
          });
          var fb = el('<div class="feedback-box"></div>');
          fb.className = "feedback-box " + (oi === q.correct ? "ok" : "bad");
          fb.textContent = oi === q.correct
            ? "To‘g‘ri! " + opt
            : "To‘g‘ri javob: " + q.options[q.correct];
          feed.appendChild(fb);
          maybeFinish();
        });
        opts.appendChild(b);
      });
      list.appendChild(card);
    });
    wrap.appendChild(list);

    var finishBox = el('<div id="placement-finish" hidden><button type="button" class="btn-primary finish-btn">Natijani saqlash va kitobni ochish</button></div>');
    wrap.appendChild(finishBox);

    function maybeFinish() {
      if (Object.keys(answers).length < D.placementQuestions.length) return;
      finishBox.hidden = false;
      TG.setMainButton("Kitobni ochish", finish);
      if (!finishBound) {
        finishBound = true;
        finishBox.querySelector(".finish-btn").addEventListener("click", finish);
      }
    }

    function finish() {
      var result = scorePlacement(answers);
      var skillNames = { grammar: "grammatika", vocabulary: "lug‘at", reading: "o‘qish" };
      var weakText = result.weaknesses.length
        ? result.weaknesses.map(function (w) { return skillNames[w] || w; }).join(", ")
        : "kuchli tomonlaringiz ko‘p";
      TG.setMainButton(null, null);
      TG.setBackButton(null);
      var profile = Object.assign({}, S.state.profile || {}, {
        level: result.level,
        weaknesses: result.weaknesses,
        placementScore: result.score,
        placementCompletedAt: new Date().toISOString(),
      });
      S.saveProfile(profile).then(function () {
        refreshTopbar();
        show("home");
        TG.showAlert("Darajangiz: " + result.level + " (" + result.score + "/" + D.placementQuestions.length + "). Zaif tomonlar: " + weakText + ". Kitob aynan shu darajadan boshlanadi.");
      });
    }

    root.appendChild(wrap);
    TG.setMainButton(null, null);
    window.scrollTo(0, 0);
  }

  /* ---------- AI: server orqali (api/lesson) -> shaxsiy kalit -> namuna ---------- */
  var SYSTEM_HINT = "Sen o'zbek o'quvchilari uchun ingliz tili metodistisan. Faqat JSON qaytar, _en maydonlar toza inglizcha bo'lsin.";

  function normalizeLesson(raw, title, level) {
    var src = raw && typeof raw === "object" ? raw : {};
    var meta = src.lesson_meta && typeof src.lesson_meta === "object" ? src.lesson_meta : {};
    function str(v, fb) { return typeof v === "string" && v.trim() ? v : (fb || ""); }
    function arr(v) { return Array.isArray(v) ? v : []; }
    var dlg = src.immersive_dialogue && typeof src.immersive_dialogue === "object" ? src.immersive_dialogue : {};
    var lines = arr(dlg.lines).filter(function (l) { return l && typeof l === "object"; }).map(function (l) {
      return { speaker: str(l.speaker, "Speaker"), en: str(l.en), uz: str(l.uz) };
    }).filter(function (l) { return l.en; });
    if (!lines.length) lines = [{ speaker: "Alex", en: "Hello! Let's practice English together.", uz: "Salom! Keling, ingliz tilini birga mashq qilamiz." }];
    var lesson = {
      id: "lesson-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      createdAt: Date.now(),
      lesson_meta: {
        level: str(meta.level, level || "A1"),
        field: str(meta.field, (S.state.profile && S.state.profile.goal) || "daily-life"),
        title_uz: str(meta.title_uz, title),
        title_en: str(meta.title_en, title),
        estimated_time_minutes: Number(meta.estimated_time_minutes) || 15,
      },
      hook_and_motivation_uz: str(src.hook_and_motivation_uz),
      learning_goals_uz: arr(src.learning_goals_uz).map(function (x) { return String(x); }).filter(Boolean).slice(0, 6),
      core_explanation_uz: str(src.core_explanation_uz),
      grammar_focus: (function () {
        var g = src.grammar_focus && typeof src.grammar_focus === "object" ? src.grammar_focus : {};
        return {
          title_uz: str(g.title_uz), rule_uz: str(g.rule_uz), formula_en: str(g.formula_en),
          examples: arr(g.examples).filter(function (e) { return e && e.en; }).map(function (e) { return { en: str(e.en), uz: str(e.uz) }; }).slice(0, 5),
          common_mistake_uz: str(g.common_mistake_uz),
        };
      })(),
      uzbek_speaker_trap_uz: str(src.uzbek_speaker_trap_uz),
      memory_hack_uz: str(src.memory_hack_uz),
      pronunciation_tip_uz: str(src.pronunciation_tip_uz),
      pronunciation_drills: arr(src.pronunciation_drills).filter(function (d) { return d && d.phrase_en; }).map(function (d) {
        return { phrase_en: str(d.phrase_en), sound_focus_uz: str(d.sound_focus_uz), tip_uz: str(d.tip_uz) };
      }).slice(0, 6),
      pop_culture_example: {
        reference_uz: str(src.pop_culture_example && src.pop_culture_example.reference_uz),
        en: str(src.pop_culture_example && src.pop_culture_example.en),
        uz: str(src.pop_culture_example && src.pop_culture_example.uz),
      },
      real_life_examples: arr(src.real_life_examples).filter(function (e) { return e && e.en; }).map(function (e) {
        return { situation_uz: str(e.situation_uz), en: str(e.en), uz: str(e.uz), native_pronunciation_tip_uz: str(e.native_pronunciation_tip_uz) };
      }),
      essential_vocabulary: arr(src.essential_vocabulary).filter(function (w) { return w && w.word_en; }).map(function (w) {
        return {
          word_en: str(w.word_en), part_of_speech: str(w.part_of_speech), transcription: str(w.transcription), translation_uz: str(w.translation_uz),
          collocation_en: str(w.collocation_en), collocation_uz: str(w.collocation_uz),
          context_sentence_en: str(w.context_sentence_en), context_sentence_uz: str(w.context_sentence_uz),
        };
      }),
      reading_passage: (function () {
        var r = src.reading_passage && typeof src.reading_passage === "object" ? src.reading_passage : {};
        return { title_en: str(r.title_en), text_en: str(r.text_en), translation_uz: str(r.translation_uz) };
      })(),
      immersive_dialogue: {
        setting_uz: str(dlg.setting_uz),
        full_audio_script_en: str(dlg.full_audio_script_en, lines.map(function (l) { return l.en; }).join(" ")),
        lines: lines,
      },
      mini_podcast_script_en: str(src.mini_podcast_script_en, lines.map(function (l) { return l.en; }).join(" ")),
      interactive_practice: arr(src.interactive_practice).filter(function (q) { return q && q.question_uz; }).map(function (q) {
        var opts = arr(q.options).map(function (o) { return String(o); });
        return {
          type: "multiple_choice",
          question_uz: str(q.question_uz),
          options: opts.length ? opts : [String(q.correct_answer || "")],
          correct_answer: str(q.correct_answer, opts[0] || ""),
          explanation_uz: str(q.explanation_uz),
        };
      }),
      fill_blank_practice: arr(src.fill_blank_practice).filter(function (f) { return f && f.sentence_en; }).map(function (f) {
        return { sentence_en: str(f.sentence_en), answer_en: str(f.answer_en), hint_uz: str(f.hint_uz) };
      }).slice(0, 6),
      writing_task: (function () {
        var w = src.writing_task && typeof src.writing_task === "object" ? src.writing_task : {};
        return { prompt_uz: str(w.prompt_uz), useful_phrases_en: arr(w.useful_phrases_en).map(function (x) { return String(x); }).filter(Boolean).slice(0, 8), model_sentence_en: str(w.model_sentence_en) };
      })(),
      speaking_task_uz: str(src.speaking_task_uz),
      review_checklist_uz: arr(src.review_checklist_uz).map(function (x) { return String(x); }).filter(Boolean).slice(0, 8),
      mini_challenge_uz: str(src.mini_challenge_uz),
    };
    if (!lesson.essential_vocabulary.length) {
      lesson.essential_vocabulary = [
        { word_en: "hello", transcription: "[həˈləʊ]", translation_uz: "salom", collocation_en: "say hello", collocation_uz: "salom bermoq", context_sentence_en: "Say hello to my team.", context_sentence_uz: "Jamoamga salom bering." },
      ];
    }
    return lesson;
  }

  function lessonFromServer(title, level) {
    var profile = S.state.profile || {};
    return fetch(apiUrl("api/lesson"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ title: title, level: level, field: profile.goal || "daily-life", weaknesses: profile.weaknesses || [] }),
    }).then(function (res) {
      return res.text().then(function (t) {
        if (!res.ok) {
          var msg = "";
          try { msg = (JSON.parse(t) || {}).error || ""; } catch (e) { msg = ""; }
          var err = new Error(msg || "Server dars yarata olmadi.");
          err.status = res.status;
          throw err;
        }
        return JSON.parse(t);
      });
    });
  }

  /* Zaxira: mavzudan to'liq dars yig'ish (lug'at + namuna asosida).
     Admin serveri javob bermasa ham dars o'z mavzusida ochiladi. */
  function lessonFromTopic(title, level) {
    var profile = S.state.profile || {};
    var sample = JSON.parse(JSON.stringify(D.sampleLesson));
    var vocabSrc = sample.essential_vocabulary || [];
    var dict = D.dictionary || {};
    var extraWords = Object.keys(dict).slice(0, 6).map(function (k) {
      return { word_en: k, transcription: "", translation_uz: dict[k], collocation_en: k, collocation_uz: dict[k], context_sentence_en: sample.immersive_dialogue.lines[0].en, context_sentence_uz: sample.immersive_dialogue.lines[0].uz };
    });
    var vocab = vocabSrc.concat(extraWords).slice(0, 8);
    var firstWord = (vocab[0] && vocab[0].word_en) || "hello";
    sample.lesson_meta.title_uz = title;
    sample.lesson_meta.level = level || sample.lesson_meta.level;
    sample.lesson_meta.field = profile.goal || sample.lesson_meta.field;
    sample.lesson_meta.estimated_time_minutes = 12;
    sample.hook_and_motivation_uz = "Bugungi mavzu: " + title + ". " + sample.hook_and_motivation_uz;
    sample.core_explanation_uz = "## Mavzu: " + title + "\n\n" + sample.core_explanation_uz;
    sample.essential_vocabulary = vocab;
    sample.interactive_practice = [
      { type: "multiple_choice", question_uz: "'" + firstWord + "' so'zi nimani anglatadi?", options: [(vocab[0] && vocab[0].translation_uz) || "salom", "xayr", "rahmat"], correct_answer: (vocab[0] && vocab[0].translation_uz) || "salom", explanation_uz: "Dars lug'atidagi birinchi so'zni eslang." },
      { type: "multiple_choice", question_uz: "Bugungi mavzu qaysi?", options: [title, "Sport", "Ob-havo"], correct_answer: title, explanation_uz: "Mavzu sarlavhada yozilgan." },
    ];
    sample.mini_challenge_uz = "Bugun '" + title + "' mavzusidan kamida bitta gapni ovoz chiqarib takrorlang.";
    sample.id = "lesson-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
    sample.createdAt = Date.now();
    return sample;
  }

  function createLesson(title, level) {
    var cleanTitle = String(title || "").trim();
    if (!cleanTitle) return Promise.reject(new Error("Mavzu kiriting."));

    // Admin panelda kalitlar sozlangan bo‘lsa, Gemini/Groq to‘g‘ridan-to‘g‘ri ishlatiladi.
    var lessonRequest = window.LinguaAI && window.LinguaAI.hasKeys()
      ? window.LinguaAI.generateLesson(cleanTitle, level || "A1", (S.state.profile || {}).goal || "daily-life")
      : lessonFromServer(cleanTitle, level);
    return lessonRequest
      .then(function (raw) {
        var lesson = raw && raw.lesson_meta ? raw : normalizeLesson(raw, cleanTitle, level);
        if (!lesson.id) lesson.id = "lesson-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
        if (!lesson.createdAt) lesson.createdAt = Date.now();
        return S.addLesson(lesson).then(function () { return lesson; });
      });
  }

  function openTopic(title, level) {
    window.LinguaLesson.renderLoading(root);
    TG.setBackButton(function () { goBackHome(); });
    createLesson(title, level).then(function (lesson) {
      TG.setBackButton(function () { show("library"); });
      window.LinguaLesson.renderLesson(root, app, lesson);
      window.scrollTo(0, 0);
    }).catch(function (err) {
      TG.setBackButton(function () { goBackHome(); });
      window.LinguaLesson.renderError(root, err.message || "Dars yaratilmadi. Qayta urinib ko‘ring.", function () {
        openTopic(title, level);
      });
    });
  }

  function openChapter(chapter) {
    openTopic(chapter.title_uz, chapter.level);
  }

  /* ---------- AI mundarija (server bo'lsa) ---------- */
  function refreshCurriculumFromServer() {
    return fetch(apiUrl("api/curriculum"), { credentials: "same-origin" })
      .then(function (res) {
        if (!res.ok) throw new Error("Mundarija serverda yo‘q.");
        return res.json();
      })
      .then(function (data) {
        var chapters = Array.isArray(data) ? data : (data && data.chapters);
        if (!Array.isArray(chapters) || !chapters.length) throw new Error("Mundarija bo‘sh.");
        return S.saveCurriculum(chapters);
      })
      .catch(function () { return null; });
  }

  /* ---------- Ilova obyekti (ekranlar shu orqali gaplashadi) ---------- */
  var app = {
    show: show,
    showLesson: showLesson,
    openTopic: openTopic,
    openChapter: openChapter,
    render: function (screen) { show(screen); },
    renderOnboarding: renderOnboarding,
    refreshTopbar: refreshTopbar,
  };
  window.LinguaApp = app;

  /* ---------- Start ---------- */
  function start() {
    TG.ready();
    var subtitle = document.getElementById("topbar-subtitle");
    var name = TG.userName();
    if (subtitle) subtitle.textContent = name ? ("Salom, " + name.split(" ")[0] + "!") : "Bugun bir qadam";

    var loading = el('<div class="state-box"><span class="spinner"></span><p>Kitobingiz ochilmoqda…</p></div>');
    root.appendChild(loading);

    Promise.resolve(window.LinguaAuthReady).then(function () { return S.loadAll(); }).then(function () {
      refreshTopbar();
      var p = S.state.profile || {};
      // Server mundarijasini fon rejimida yangilash (xato bo'lsa ichki ro'yxat qoladi)
      refreshCurriculumFromServer();
      if (!p.goal) renderOnboarding();
      else if (!p.placementCompletedAt) renderPlacement();
      else show("home");
    }).catch(function () {
      // Saqlash qatlami ishlamasa ham ilova ochiladi (xotiradagi holat bilan)
      refreshTopbar();
      show("home");
    });
  }

  /* PWA: service worker (faqat HTTPS yoki localhost da ishlaydi, xato bo'lsa jim o'tadi) */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () { /* oflayn qobiq ixtiyoriy */ });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
