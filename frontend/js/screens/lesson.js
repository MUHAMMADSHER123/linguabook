"use strict";
/* Dars ekrani: AI darsni ko'rsatish, audio (admin serveri -> brauzer ovozi zaxirasi),
   tap-to-translate popover, dialog pleyeri, interaktiv test, "Bajardim". */

window.LinguaLesson = (function () {
  var D = window.LinguaData;
  var S = window.LinguaStore;
  var TG = window.LinguaTG;

  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  function iconPlay() {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  }
  function iconPause() {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
  }
  function iconVolume() {
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  }
  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  /* ---------- Audio: faqat admin serveri (api/audio). Kalit brauzerga chiqmaydi. ---------- */
  var audioMem = {}; // session keshi: key -> Blob (tez takror ijro)

  function sha256Hex(text) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve("x" + text.length + "-" + text.slice(0, 60));
    var bytes = new TextEncoder().encode(text);
    return crypto.subtle.digest("SHA-256", bytes).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ("0" + b.toString(16)).slice(-2);
      }).join("");
    });
  }

  function audioKey(text, voiceId) {
    return sha256Hex(voiceId + "|eleven_turbo_v2_5|" + text.trim());
  }

  /* ---------- Brauzer ovozi (zaxira): admin serveri bo'lmasa ---------- */
  var browserVoices = [];
  function loadBrowserVoices() {
    if (!("speechSynthesis" in window)) return;
    function fill() {
      browserVoices = window.speechSynthesis.getVoices().filter(function (v) { return /^en/i.test(v.lang || ""); });
    }
    fill();
    if (window.speechSynthesis.addEventListener) window.speechSynthesis.addEventListener("voiceschanged", fill);
  }
  loadBrowserVoices();

  function speakWithBrowser(text, settings, onEnd) {
    if (!("speechSynthesis" in window)) return false;
    var clean = String(text || "").trim();
    if (!clean) return false;
    window.speechSynthesis.cancel();
    var utter = new SpeechSynthesisUtterance(clean);
    utter.lang = "en-US";
    var voice = browserVoices.find(function (v) { return v.lang === "en-US" || v.lang === "en_US"; }) || browserVoices[0];
    if (voice) utter.voice = voice;
    utter.rate = (settings && settings.speed) || 1;
    utter.onend = function () { if (onEnd) onEnd(); };
    utter.onerror = function () { if (onEnd) onEnd(); };
    window.speechSynthesis.speak(utter);
    return true;
  }

  function stopBrowserVoice() {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  function getAudioBlob(text, settings) {
    var clean = (text || "").trim();
    if (!clean) return Promise.reject(new Error("Tinglash uchun matn topilmadi."));
    var voiceId = (settings && settings.voiceId) || D.defaultVoiceId;
    return audioKey(clean, voiceId).then(function (key) {
      if (audioMem[key]) return audioMem[key];

      return fetch(window.LinguaApiUrl ? window.LinguaApiUrl("api/audio") : "api/audio", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "audio/mpeg" },
        credentials: "same-origin",
        body: JSON.stringify({ text: clean }),
      }).then(function (res) {
        if (!res.ok) {
          return res.text().then(function (t) {
            var msg = "";
            try { msg = (JSON.parse(t) || {}).error || ""; } catch (e) { msg = ""; }
            var err = new Error(msg || "Audio hozircha mavjud emas.");
            err.status = res.status;
            throw err;
          });
        }
        return res.blob();
      })
        .then(function (blob) { audioMem[key] = blob; return blob; });
    });
  }

  /* ---------- Tap-to-translate ---------- */
  function normalizeWord(w) {
    return (w || "").toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, "");
  }
  function lookupWord(word, lesson) {
    var clean = normalizeWord(word);
    if (!clean) return null;
    var vocab = (lesson && lesson.essential_vocabulary) || [];
    for (var i = 0; i < vocab.length; i++) {
      if (normalizeWord(vocab[i].word_en) === clean) return vocab[i].translation_uz;
      if (normalizeWord(vocab[i].collocation_en) === clean) return vocab[i].collocation_uz;
    }
    var dict = D.dictionary || {};
    return dict[clean] || null;
  }

  function makeTappable(text, lesson, settings) {
    var wrap = document.createElement("span");
    wrap.className = "tappable-wrap";
    var parts = String(text || "").split(/(\s+)/);
    var selectedBtn = null;
    var popover = null;

    function closePop() {
      if (popover && popover.parentNode) popover.parentNode.removeChild(popover);
      popover = null;
      if (selectedBtn) selectedBtn.classList.remove("selected");
      selectedBtn = null;
    }

    parts.forEach(function (part) {
      if (!part || /^\s+$/.test(part) || !/[A-Za-z']/.test(part)) {
        wrap.appendChild(document.createTextNode(part));
        return;
      }
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tappable-word";
      btn.textContent = part;
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        TG.haptic("selection");
        if (selectedBtn === btn) { closePop(); return; }
        closePop();
        selectedBtn = btn;
        btn.classList.add("selected");
        popover = el(
          '<span class="word-popover" role="status"><strong></strong><span class="pop-tr"></span>' +
          '<button type="button">Eshitish</button><small class="pop-err"></small></span>'
        );
        popover.querySelector("strong").textContent = part;
        var tr = lookupWord(part, lesson);
        popover.querySelector(".pop-tr").textContent = tr || "Bu so‘z lug‘atda yo‘q — dars lug‘atidan qidiring.";
        var playBtn = popover.querySelector("button");
        var errEl = popover.querySelector(".pop-err");
        errEl.textContent = "";
        playBtn.addEventListener("click", function () {
          playBtn.disabled = true;
          playBtn.textContent = "Yuklanmoqda…";
          getAudioBlob(part, settings).then(function (blob) {
            var url = URL.createObjectURL(blob);
            var audio = new Audio(url);
            audio.playbackRate = (settings && settings.speed) || 1;
            audio.onended = function () { URL.revokeObjectURL(url); };
            return audio.play();
          }).then(function () {
            playBtn.disabled = false; playBtn.textContent = "Eshitish";
          }).catch(function (err) {
            if (speakWithBrowser(part, settings, function () {
              playBtn.disabled = false; playBtn.textContent = "Eshitish";
            })) {
              playBtn.disabled = false; playBtn.textContent = "Eshitish";
              errEl.textContent = "Brauzer ovozi ishlatildi.";
              setTimeout(function () { errEl.textContent = ""; }, 3000);
            } else {
              playBtn.disabled = false; playBtn.textContent = "Eshitish";
              errEl.textContent = err.message || "So‘z o‘qitilmadi.";
            }
          });
        });
        wrap.appendChild(popover);
      });
      wrap.appendChild(btn);
    });
    return wrap;
  }

  /* ---------- Audio tugmasi ---------- */
  function makeAudioButton(text, settings, label) {
    var btn = el('<button type="button" class="audio-btn"></button>');
    var audio = null, url = null;
    var browserPlaying = false;
    function setIdle() {
      btn.classList.remove("playing");
      btn.innerHTML = iconVolume() + "<span></span>";
      btn.querySelector("span").textContent = label || "Tinglash";
    }
    setIdle();
    btn.addEventListener("click", function () {
      TG.haptic("light");
      if (browserPlaying) {
        stopBrowserVoice();
        browserPlaying = false;
        setIdle();
        return;
      }
      if (audio) {
        if (audio.paused) { audio.play(); btn.classList.add("playing"); }
        else { audio.pause(); btn.classList.remove("playing"); }
        return;
      }
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span><span>Yuklanmoqda</span>';
      getAudioBlob(text, settings).then(function (blob) {
        url = URL.createObjectURL(blob);
        audio = new Audio(url);
        audio.playbackRate = (settings && settings.speed) || 1;
        audio.onended = function () {
          btn.classList.remove("playing");
          if (url) URL.revokeObjectURL(url);
          audio = null; url = null;
          setIdle();
        };
        audio.onerror = function () { setIdle(); showErr("Audio ijro etilmadi."); };
        btn.disabled = false;
        btn.classList.add("playing");
        btn.innerHTML = iconPause() + "<span>Pauza</span>";
        return audio.play();
      }).catch(function (err) {
        var started = speakWithBrowser(text, settings, function () {
          browserPlaying = false;
          setIdle();
        });
        if (started) {
          browserPlaying = true;
          btn.disabled = false;
          btn.classList.add("playing");
          btn.innerHTML = iconPause() + "<span>Pauza</span>";
        } else {
          btn.disabled = false;
          setIdle();
          showErr(err.message || "Audio tayyorlanmadi.");
        }
      });
    });
    function showErr(msg) {
      var old = btn.parentNode && btn.parentNode.querySelector(".audio-error");
      if (old) old.remove();
      var e = el('<span class="audio-error"></span>');
      e.textContent = msg;
      if (btn.parentNode) btn.parentNode.appendChild(e);
      setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 6000);
    }
    return btn;
  }

  /* ---------- Markdown (engil): ##, **, `, * ---------- */
  function renderInline(text) {
    var frag = document.createDocumentFragment();
    var parts = String(text || "").split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    parts.forEach(function (part) {
      if (part.indexOf("**") === 0 && part.slice(-2) === "**") {
        var s = document.createElement("strong"); s.textContent = part.slice(2, -2); frag.appendChild(s);
      } else if (part.charAt(0) === "`") {
        var c = document.createElement("code"); c.textContent = part.slice(1, -1); frag.appendChild(c);
      } else if (part.charAt(0) === "*" && part.slice(-1) === "*" && part.length > 2) {
        var em = document.createElement("em"); em.textContent = part.slice(1, -1); frag.appendChild(em);
      } else {
        frag.appendChild(document.createTextNode(part));
      }
    });
    return frag;
  }
  function renderMarkdown(container, text) {
    String(text || "").split(/\r?\n/).forEach(function (line) {
      var h = line.match(/^#{1,3}\s+(.+)$/);
      if (h) {
        var h3 = document.createElement("h3");
        h3.appendChild(renderInline(h[1]));
        container.appendChild(h3);
      } else if (line.trim()) {
        var p = document.createElement("p");
        if (/^\s*[-*]\s+/.test(line)) p.appendChild(document.createTextNode("• "));
        p.appendChild(renderInline(line.replace(/^\s*[-*]\s+/, "")));
        container.appendChild(p);
      }
    });
  }

  /* ---------- Darsni render qilish ---------- */
  function renderLesson(root, app, lesson) {
    var settings = S.state.settings || { speed: 1, voiceId: D.defaultVoiceId };
    var meta = lesson.lesson_meta || {};
    var completed = S.state.completed.indexOf(lesson.id) !== -1;

    root.textContent = "";
    var wrap = el("<div></div>");

    var hero = el(
      '<div class="lesson-hero"><div class="kicker"></div><h1></h1><p class="lesson-title-en"></p>' +
      '<div class="chip-row"><span class="chip green lvl"></span><span class="chip time"></span><span class="chip field"></span></div></div>'
    );
    hero.querySelector(".kicker").textContent = "BUGUNGI DARSLIK";
    hero.querySelector("h1").textContent = meta.title_uz || "Dars";
    hero.querySelector(".lesson-title-en").textContent = meta.title_en || "";
    hero.querySelector(".lvl").textContent = meta.level || "A1";
    hero.querySelector(".time").textContent = (meta.estimated_time_minutes || 15) + " daqiqa";
    hero.querySelector(".field").textContent = meta.field || "";
    wrap.appendChild(hero);

    if (lesson.hook_and_motivation_uz) {
      var hook = el('<section class="card accent"><div class="kicker">BUGUNGI MAQSAD</div><p class="hook-text"></p></section>');
      hook.querySelector(".hook-text").textContent = lesson.hook_and_motivation_uz;
      wrap.appendChild(hook);
    }

    if (lesson.learning_goals_uz && lesson.learning_goals_uz.length) {
      var goals = el('<section class="card"><div class="kicker">O‘RGANISH MAQSADLARI</div><h2>Bugun nimalarni bilib olasiz</h2><ul class="clean-list goal-list"></ul></section>');
      var gl = goals.querySelector(".goal-list");
      lesson.learning_goals_uz.forEach(function (g) { var li = document.createElement("li"); li.textContent = g; gl.appendChild(li); });
      wrap.appendChild(goals);
    }

    var explain = el('<section class="card"><div class="kicker">TUSHUNAMIZ</div><h2>Asosiy g‘oya</h2><div class="md-body"></div></section>');
    renderMarkdown(explain.querySelector(".md-body"), lesson.core_explanation_uz || "");
    wrap.appendChild(explain);

    var gf = lesson.grammar_focus;
    if (gf && (gf.title_uz || gf.rule_uz)) {
      var gsec = el('<section class="card grammar-card"><div class="kicker">GRAMMATIKA</div><h2 class="g-title"></h2><p class="g-rule"></p><p class="formula"></p><div class="g-examples"></div><p class="g-mistake"></p></section>');
      gsec.querySelector(".g-title").textContent = gf.title_uz || "Grammatika";
      gsec.querySelector(".g-rule").textContent = gf.rule_uz || "";
      gsec.querySelector(".formula").textContent = gf.formula_en || "";
      var gex = gsec.querySelector(".g-examples");
      (gf.examples || []).forEach(function (ex) {
        var row = el('<div class="english-line"><p class="g-ex-en"></p></div>');
        row.querySelector(".g-ex-en").appendChild(makeTappable(ex.en, lesson, settings));
        row.appendChild(makeAudioButton(ex.en, settings, "Eshitish"));
        var tr = el('<p class="translation"></p>'); tr.textContent = ex.uz || "";
        var box = el('<div></div>'); box.appendChild(row); box.appendChild(tr);
        gex.appendChild(box);
      });
      gsec.querySelector(".g-mistake").textContent = gf.common_mistake_uz ? ("⚠️ " + gf.common_mistake_uz) : "";
      wrap.appendChild(gsec);
    }

    if (lesson.uzbek_speaker_trap_uz || lesson.memory_hack_uz) {
      var insights = el('<div></div>');
      if (lesson.uzbek_speaker_trap_uz) {
        var trap = el('<section class="card"><h3>O‘zbekcha xato tuzog‘i</h3><p class="trap-text"></p></section>');
        trap.querySelector(".trap-text").textContent = lesson.uzbek_speaker_trap_uz;
        insights.appendChild(trap);
      }
      if (lesson.memory_hack_uz) {
        var mem = el('<section class="card"><h3>Yodda saqlash kaliti</h3><p class="mem-text"></p></section>');
        mem.querySelector(".mem-text").textContent = lesson.memory_hack_uz;
        insights.appendChild(mem);
      }
      wrap.appendChild(insights);
    }

    if (lesson.pronunciation_drills && lesson.pronunciation_drills.length) {
      var psec = el('<section><h2>Talaffuz mashqi</h2><div class="drill-list"></div></section>');
      var plist = psec.querySelector(".drill-list");
      lesson.pronunciation_drills.forEach(function (d) {
        var card = el('<article class="card drill-card"><div class="english-line"><p class="d-phrase"></p></div><p class="translation d-focus"></p><p class="pronunciation d-tip"></p></article>');
        card.querySelector(".d-phrase").appendChild(makeTappable(d.phrase_en, lesson, settings));
        card.querySelector(".english-line").appendChild(makeAudioButton(d.phrase_en, settings, "Eshitish"));
        card.querySelector(".d-focus").textContent = d.sound_focus_uz || "";
        card.querySelector(".d-tip").textContent = d.tip_uz || "";
        plist.appendChild(card);
      });
      wrap.appendChild(psec);
    }

    // Vaziyatli misollar
    if (lesson.real_life_examples && lesson.real_life_examples.length) {
      var exSec = el('<section><h2>Vaziyatli misollar</h2><div class="ex-list"></div></section>');
      var exList = exSec.querySelector(".ex-list");
      lesson.real_life_examples.forEach(function (ex) {
        var card = el('<article class="card example-card"><div class="situation"></div><div class="english-line"><p class="ex-en"></p></div><p class="translation"></p><p class="pronunciation"></p></article>');
        card.querySelector(".situation").textContent = ex.situation_uz || "";
        card.querySelector(".ex-en").appendChild(makeTappable(ex.en, lesson, settings));
        card.querySelector(".english-line").appendChild(makeAudioButton(ex.en, settings, "Eshitish"));
        card.querySelector(".translation").textContent = ex.uz || "";
        card.querySelector(".pronunciation").textContent = ex.native_pronunciation_tip_uz || "";
        exList.appendChild(card);
      });
      wrap.appendChild(exSec);
    }

    // Lug'at
    if (lesson.essential_vocabulary && lesson.essential_vocabulary.length) {
      var vocSec = el('<section><h2>Kerakli lug‘at</h2><div class="voc-list"></div></section>');
      var vocList = vocSec.querySelector(".voc-list");
      lesson.essential_vocabulary.forEach(function (w) {
        var card = el(
          '<article class="card vocab-card">' +
            '<div class="english-line"><p><strong class="w-en"></strong> <span class="muted w-tr"></span> <span class="chip pos-chip"></span></p></div>' +
            '<p class="translation w-uz"></p>' +
            '<div class="english-line" style="margin-top:8px"><p class="w-col"></p></div>' +
            '<p class="translation w-col-uz"></p>' +
            '<div class="english-line" style="margin-top:6px"><p class="w-ctx"></p></div>' +
            '<p class="translation w-ctx-uz"></p>' +
          "</article>"
        );
        var line1 = card.querySelector(".english-line");
        card.querySelector(".w-en").textContent = w.word_en || "";
        card.querySelector(".w-tr").textContent = w.transcription || "";
        var pos = card.querySelector(".pos-chip");
        pos.textContent = w.part_of_speech || "";
        if (!w.part_of_speech) pos.hidden = true;
        line1.appendChild(makeAudioButton(w.word_en, settings, "Eshitish"));
        card.querySelector(".w-uz").textContent = w.translation_uz || "";
        card.querySelector(".w-col").appendChild(makeTappable(w.collocation_en, lesson, settings));
        card.querySelectorAll(".english-line")[1].appendChild(makeAudioButton(w.collocation_en, settings, "Eshitish"));
        card.querySelector(".w-col-uz").textContent = w.collocation_uz || "";
        card.querySelector(".w-ctx").appendChild(makeTappable(w.context_sentence_en, lesson, settings));
        card.querySelectorAll(".english-line")[2].appendChild(makeAudioButton(w.context_sentence_en, settings, "Eshitish"));
        card.querySelector(".w-ctx-uz").textContent = w.context_sentence_uz || "";
        vocList.appendChild(card);
      });
      wrap.appendChild(vocSec);
    }

    // O'qish matni
    var rp = lesson.reading_passage;
    if (rp && rp.text_en) {
      var rsec = el('<section class="card reading-card"><div class="kicker">O‘QISH</div><h2 class="r-title"></h2><div class="english-line"><p class="r-text"></p></div><details class="reading-tr"><summary>Tarjimani ko‘rish</summary><p class="r-tr"></p></details></section>');
      rsec.querySelector(".r-title").textContent = rp.title_en || "Matn";
      rsec.querySelector(".r-text").appendChild(makeTappable(rp.text_en, lesson, settings));
      rsec.querySelector(".english-line").appendChild(makeAudioButton(rp.text_en, settings, "Matnni tinglash"));
      rsec.querySelector(".r-tr").textContent = rp.translation_uz || "";
      wrap.appendChild(rsec);
    }

    // Pop-culture iqtibos
    if (lesson.pop_culture_example && lesson.pop_culture_example.en) {
      var pop = el('<section class="card"><div class="kicker">KINO VA HAYOT</div><h2>Jonli iqtibos</h2><p class="muted pop-ref"></p><div class="english-line"><p class="pop-en"></p></div><p class="translation pop-uz"></p></section>');
      pop.querySelector(".pop-ref").textContent = lesson.pop_culture_example.reference_uz || "";
      pop.querySelector(".pop-en").appendChild(makeTappable(lesson.pop_culture_example.en, lesson, settings));
      pop.querySelector(".english-line").appendChild(makeAudioButton(lesson.pop_culture_example.en, settings, "Eshitish"));
      pop.querySelector(".pop-uz").textContent = lesson.pop_culture_example.uz || "";
      wrap.appendChild(pop);
    }

    // Mini-podkast
    if (lesson.mini_podcast_script_en) {
      var pod = el('<section class="card"><div class="kicker">YO‘L UCHUN</div><h2>Mini-podkast</h2><p class="muted">2–3 daqiqalik audio dars — yo‘lda tinglang.</p><div class="english-line"><p class="pod-en"></p></div></section>');
      pod.querySelector(".pod-en").appendChild(makeTappable(lesson.mini_podcast_script_en, lesson, settings));
      pod.querySelector(".english-line").appendChild(makeAudioButton(lesson.mini_podcast_script_en, settings, "Podkastni tinglash"));
      wrap.appendChild(pod);
    }

    // Dialog + pleyer
    var dlg = lesson.immersive_dialogue || { lines: [], full_audio_script_en: "" };
    var dlgSec = el(
      '<section><h2>Hayotiy dialog</h2><p class="muted dlg-setting"></p>' +
      '<div class="card player-card"><div class="player-row">' +
        '<button type="button" class="player-play" aria-label="Dialogni ijro etish"></button>' +
        '<div class="player-main"><div class="player-title">Butun dialogni tinglash</div>' +
        '<input class="progress-range" type="range" min="0" max="1" value="0" aria-label="Audio taraqqiyoti">' +
        '<div class="player-times"><span class="t-cur">0:00</span><span class="t-dur">--:--</span></div></div>' +
      "</div>" +
      '<div class="row-between"><div class="speed-toggle"><button type="button" data-speed="0.75">0.75× Sekin</button><button type="button" data-speed="1">1.0× Odatdagi</button></div></div>' +
      '<span class="audio-error player-err" hidden></span></div>' +
      '<div class="dlg-lines"></div></section>'
    );
    dlgSec.querySelector(".dlg-setting").textContent = dlg.setting_uz || "";
    var playBtn = dlgSec.querySelector(".player-play");
    var range = dlgSec.querySelector(".progress-range");
    var tCur = dlgSec.querySelector(".t-cur");
    var tDur = dlgSec.querySelector(".t-dur");
    var playerErr = dlgSec.querySelector(".player-err");
    var speedBtns = dlgSec.querySelectorAll(".speed-toggle button");
    var curSpeed = (settings && settings.speed) || 1;
    var playerAudio = null, playerUrl = null;
    var playerBrowserPlaying = false;

    function paintSpeed() {
      speedBtns.forEach(function (b) {
        b.classList.toggle("selected", parseFloat(b.getAttribute("data-speed")) === curSpeed);
      });
      if (playerAudio) playerAudio.playbackRate = curSpeed;
    }
    paintSpeed();
    speedBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        curSpeed = parseFloat(b.getAttribute("data-speed"));
        TG.haptic("selection");
        paintSpeed();
      });
    });

    playBtn.innerHTML = iconPlay();
    playBtn.addEventListener("click", function () {
      TG.haptic("light");
      playerErr.hidden = true;
      if (playerBrowserPlaying) {
        stopBrowserVoice();
        playerBrowserPlaying = false;
        playBtn.innerHTML = iconPlay();
        return;
      }
      if (playerAudio) {
        if (playerAudio.paused) {
          if (playerAudio.ended) playerAudio.currentTime = 0;
          playerAudio.playbackRate = curSpeed;
          playerAudio.play();
          playBtn.innerHTML = iconPause();
        } else {
          playerAudio.pause();
          playBtn.innerHTML = iconPlay();
        }
        return;
      }
      playBtn.disabled = true;
      playBtn.innerHTML = '<span class="spinner"></span>';
      var playSettings = Object.assign({}, settings, { speed: curSpeed });
      getAudioBlob(dlg.full_audio_script_en || "", playSettings).then(function (blob) {
        playerUrl = URL.createObjectURL(blob);
        playerAudio = new Audio(playerUrl);
        playerAudio.playbackRate = curSpeed;
        playerAudio.ontimeupdate = function () {
          range.value = String(playerAudio.duration || 1);
          range.max = String(playerAudio.duration || 1);
          range.value = String(playerAudio.currentTime);
          tCur.textContent = fmtTime(playerAudio.currentTime);
        };
        playerAudio.onloadedmetadata = function () { tDur.textContent = fmtTime(playerAudio.duration); };
        playerAudio.onended = function () { playBtn.innerHTML = iconPlay(); tCur.textContent = "0:00"; range.value = "0"; };
        playerAudio.onerror = function () {
          playerErr.hidden = false;
          playerErr.textContent = "Dialog audiosini ijro qilib bo‘lmadi.";
        };
        playBtn.disabled = false;
        playBtn.innerHTML = iconPause();
        return playerAudio.play();
      }).catch(function (err) {
        var started = speakWithBrowser(dlg.full_audio_script_en || "", playSettings, function () {
          playerBrowserPlaying = false;
          playBtn.innerHTML = iconPlay();
          tCur.textContent = "0:00"; range.value = "0";
        });
        if (started) {
          playerBrowserPlaying = true;
          playBtn.disabled = false;
          playBtn.innerHTML = iconPause();
          playerErr.hidden = false;
          playerErr.textContent = "Brauzer ovozi ishlatildi.";
        } else {
          playBtn.disabled = false;
          playBtn.innerHTML = iconPlay();
          playerErr.hidden = false;
          playerErr.textContent = err.message || "Audio tayyorlanmadi.";
        }
      });
    });
    range.addEventListener("input", function () {
      if (playerAudio && playerAudio.duration) {
        playerAudio.currentTime = parseFloat(range.value);
        tCur.textContent = fmtTime(playerAudio.currentTime);
      }
    });

    var linesBox = dlgSec.querySelector(".dlg-lines");
    (dlg.lines || []).forEach(function (line, idx) {
      var row = el('<article class="dialogue-line"><div class="speaker-avatar"></div><div class="dialogue-bubble"><div class="speaker-name"></div><div class="english-line"><p class="line-en"></p></div><p class="translation line-uz"></p></div></article>');
      if (idx % 2 === 1) row.classList.add("right");
      row.querySelector(".speaker-avatar").textContent = (line.speaker || "?").slice(0, 1).toUpperCase();
      row.querySelector(".speaker-name").textContent = line.speaker || "";
      row.querySelector(".line-en").appendChild(makeTappable(line.en, lesson, settings));
      row.querySelector(".english-line").appendChild(makeAudioButton(line.en, settings, "Eshitish"));
      row.querySelector(".line-uz").textContent = line.uz || "";
      linesBox.appendChild(row);
    });
    wrap.appendChild(dlgSec);

    // Test
    var practice = lesson.interactive_practice || [];
    if (practice.length) {
      var testSec = el('<section><h2>Tezkor mashq</h2><div class="test-list"></div><div class="test-summary"></div></section>');
      var testList = testSec.querySelector(".test-list");
      var summary = testSec.querySelector(".test-summary");
      var answers = {};
      function paintSummary() {
        var answered = Object.keys(answers).length;
        if (answered < practice.length) { summary.textContent = ""; return; }
        var correct = 0;
        practice.forEach(function (q, i) { if (answers[i] === q.correct_answer) correct++; });
        var box = el('<div class="feedback-box ' + (correct === practice.length ? "ok" : "bad") + '"></div>');
        box.textContent = correct + " / " + practice.length + " to‘g‘ri. " +
          (correct === practice.length ? "Zo‘r natija — mavzu sizda!" : "Javoblarni ko‘rib chiqing va yana urinib ko‘ring.");
        summary.textContent = "";
        summary.appendChild(box);
        if (correct === practice.length) {
          TG.haptic("success");
          S.markCompleted(lesson.id).then(function () { app.refreshTopbar(); });
        }
      }
      practice.forEach(function (q, qi) {
        var card = el('<article class="card"><div class="kicker"></div><h3 class="q-text"></h3><div class="q-opts"></div><div class="q-feed"></div></article>');
        card.querySelector(".kicker").textContent = "SAVOL " + (qi + 1);
        card.querySelector(".q-text").textContent = q.question_uz || "";
        var opts = card.querySelector(".q-opts");
        var feed = card.querySelector(".q-feed");
        (q.options || []).forEach(function (opt, oi) {
          var b = el('<button type="button" class="option-card quiz-option"><span class="opt-letter"></span><span class="opt-text"></span></button>');
          b.querySelector(".opt-letter").textContent = String.fromCharCode(65 + oi);
          b.querySelector(".opt-text").textContent = opt;
          b.addEventListener("click", function () {
            if (answers[qi] !== undefined) return;
            answers[qi] = opt;
            TG.haptic(opt === q.correct_answer ? "success" : "error");
            opts.querySelectorAll(".quiz-option").forEach(function (ob, obi) {
              ob.disabled = true;
              var val = (q.options || [])[obi];
              if (val === q.correct_answer) ob.classList.add("correct");
              else if (val === opt) ob.classList.add("wrong");
            });
            var fb = el('<div class="feedback-box"></div>');
            fb.className = "feedback-box " + (opt === q.correct_answer ? "ok" : "bad");
            var strong = document.createElement("strong");
            strong.textContent = opt === q.correct_answer ? "Ajoyib, to‘g‘ri! " : "Hali emas — to‘g‘ri javob yashil rangda. ";
            fb.appendChild(strong);
            fb.appendChild(document.createTextNode(q.explanation_uz || ""));
            feed.textContent = "";
            feed.appendChild(fb);
            paintSummary();
          });
          opts.appendChild(b);
        });
        testList.appendChild(card);
      });
      wrap.appendChild(testSec);
    }

    // Bo'sh joyni to'ldirish
    var fills = lesson.fill_blank_practice || [];
    if (fills.length) {
      var fsec = el('<section><h2>Bo‘sh joyni to‘ldiring</h2><div class="fill-list"></div></section>');
      var flist = fsec.querySelector(".fill-list");
      fills.forEach(function (f) {
        var card = el('<article class="card fill-card"><div class="english-line"><p class="f-sent"></p></div><div class="fill-row"><input type="text" class="field-input f-input" autocomplete="off" autocapitalize="off"><button type="button" class="btn-ghost f-check">Tekshirish</button></div><p class="f-feed muted"></p></article>');
        card.querySelector(".f-sent").appendChild(makeTappable(f.sentence_en, lesson, settings));
        card.querySelector(".english-line").appendChild(makeAudioButton(f.sentence_en, settings, "Eshitish"));
        var inp = card.querySelector(".f-input");
        var feedEl = card.querySelector(".f-feed");
        function checkFill() {
          var ok = inp.value.trim().toLowerCase() === String(f.answer_en || "").trim().toLowerCase();
          feedEl.textContent = ok ? ("✓ To‘g‘ri: " + f.answer_en) : ("Hali emas. Maslahat: " + (f.hint_uz || ""));
          feedEl.className = "f-feed " + (ok ? "ok-text" : "muted");
          if (ok) TG.haptic("success");
        }
        card.querySelector(".f-check").addEventListener("click", checkFill);
        inp.addEventListener("keydown", function (e) { if (e.key === "Enter") checkFill(); });
        flist.appendChild(card);
      });
      wrap.appendChild(fsec);
    }

    // Yozuv vazifasi
    var wt = lesson.writing_task;
    if (wt && wt.prompt_uz) {
      var wsec = el('<section class="card writing-card"><div class="kicker">YOZUV</div><h2>Yozish mashqi</h2><p class="w-prompt"></p><p class="muted">Foydali iboralar:</p><ul class="clean-list w-phrases"></ul><p class="muted">Namuna:</p><p class="w-model"></p></section>');
      wsec.querySelector(".w-prompt").textContent = wt.prompt_uz;
      var wul = wsec.querySelector(".w-phrases");
      (wt.useful_phrases_en || []).forEach(function (ph) { var li = document.createElement("li"); li.textContent = ph; wul.appendChild(li); });
      wsec.querySelector(".w-model").textContent = wt.model_sentence_en || "";
      wrap.appendChild(wsec);
    }

    if (lesson.speaking_task_uz) {
      var ssec = el('<section class="card"><div class="kicker">GAPIRISH</div><h2>Ovoz chiqarib ayting</h2><p class="s-text"></p></section>');
      ssec.querySelector(".s-text").textContent = lesson.speaking_task_uz;
      wrap.appendChild(ssec);
    }

    if (lesson.review_checklist_uz && lesson.review_checklist_uz.length) {
      var rsec2 = el('<section class="card"><div class="kicker">TAKRORLASH</div><h2>Tekshirib ko‘ring</h2><ul class="clean-list review-list"></ul></section>');
      var rul = rsec2.querySelector(".review-list");
      lesson.review_checklist_uz.forEach(function (item) { var li = document.createElement("li"); li.textContent = "☐ " + item; rul.appendChild(li); });
      wrap.appendChild(rsec2);
    }

    // Mini-vazifa + yakunlash
    var challenge = el(
      '<section class="card accent"><div class="kicker">SIZNING NAVBATINGIZ</div><h2>Mini-vazifa</h2><p class="ch-text"></p>' +
      '<button type="button" class="btn-primary done-btn"></button></section>'
    );
    challenge.querySelector(".ch-text").textContent = lesson.mini_challenge_uz || "";
    var doneBtn = challenge.querySelector(".done-btn");
    function paintDone() {
      var isDone = S.state.completed.indexOf(lesson.id) !== -1;
      doneBtn.textContent = isDone ? "Bajarildi ✓" : "Bajardim";
    }
    paintDone();
    doneBtn.addEventListener("click", function () {
      TG.haptic("success");
      S.markCompleted(lesson.id).then(function () {
        paintDone();
        app.refreshTopbar();
        TG.showAlert("Dars yakunlandi — zo‘r ish!");
      });
    });
    wrap.appendChild(challenge);

    root.appendChild(wrap);

    TG.setMainButton(completed ? "Bajarildi ✓" : "Darsni yakunlash", function () {
      S.markCompleted(lesson.id).then(function () {
        TG.haptic("success");
        app.refreshTopbar();
        TG.showAlert("Dars yakunlandi — zo‘r ish!");
      });
    });
  }

  function renderLoading(root) {
    root.textContent = "";
    var box = el('<div class="generating-bar"><span class="spinner"></span>Shaxsiy darsingiz tayyorlanmoqda…</div>');
    root.appendChild(box);
  }

  function renderError(root, message, onRetry) {
    root.textContent = "";
    var box = el('<div><div class="error-box"></div><button type="button" class="btn-primary retry-btn">Qayta urinish</button></div>');
    box.querySelector(".error-box").textContent = message || "Dars ochilmadi. Qayta urinib ko‘ring.";
    box.querySelector(".retry-btn").addEventListener("click", function () { if (onRetry) onRetry(); });
    root.appendChild(box);
  }

  return {
    renderLesson: renderLesson,
    renderLoading: renderLoading,
    renderError: renderError,
    getAudioBlob: getAudioBlob,
  };
})();
