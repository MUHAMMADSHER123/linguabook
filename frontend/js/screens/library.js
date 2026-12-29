"use strict";
/* "Mening kitobim": saqlangan darslar (CloudStorage), o'chirish, HTML/PDF eksport. */

window.LinguaLibrary = (function () {
  var S = window.LinguaStore;
  var TG = window.LinguaTG;

  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDate(ts) {
    try { return new Date(ts || Date.now()).toLocaleDateString("uz-UZ"); }
    catch (e) { return ""; }
  }

  function downloadBook(lessons) {
    if (!lessons.length) { TG.showAlert("Eksport qilish uchun avval darslarni saqlang."); return; }
    var cards = lessons.map(function (lesson) {
      var m = lesson.lesson_meta || {};
      var ex = (lesson.real_life_examples || []).map(function (e) {
        return "<p><b>" + esc(e.situation_uz) + "</b><br>" + esc(e.en) + " — " + esc(e.uz) + "<br><i>" + esc(e.native_pronunciation_tip_uz) + "</i></p>";
      }).join("");
      var voc = (lesson.essential_vocabulary || []).map(function (w) {
        return "<p><b>" + esc(w.word_en) + "</b> " + esc(w.transcription) + " — " + esc(w.translation_uz) + "<br>" + esc(w.collocation_en) + " — " + esc(w.collocation_uz) + "<br>" + esc(w.context_sentence_en) + " — " + esc(w.context_sentence_uz) + "</p>";
      }).join("");
      var dlg = lesson.immersive_dialogue || { lines: [] };
      var lines = (dlg.lines || []).map(function (l) {
        return "<p><b>" + esc(l.speaker) + ":</b> " + esc(l.en) + "<br>" + esc(l.uz) + "</p>";
      }).join("");
      var quiz = (lesson.interactive_practice || []).map(function (q, i) {
        return "<p><b>" + (i + 1) + ". " + esc(q.question_uz) + "</b><br><i>Javob: " + esc(q.correct_answer) + ". " + esc(q.explanation_uz) + "</i></p>";
      }).join("");
      return '<article class="lesson">' +
        '<p class="level">' + esc(m.level) + " · " + esc(m.estimated_time_minutes) + " daqiqa</p>" +
        "<h2>" + esc(m.title_uz) + "</h2><p class=\"sub\">" + esc(m.title_en) + "</p>" +
        "<h3>Darsga kirish</h3><p>" + esc(lesson.hook_and_motivation_uz) + "</p>" +
        "<h3>Asosiy tushuntirish</h3><p>" + esc(lesson.core_explanation_uz).replace(/\n/g, "<br>") + "</p>" +
        "<h3>O‘zbekcha xato tuzog‘i</h3><p>" + esc(lesson.uzbek_speaker_trap_uz) + "</p>" +
        "<h3>Yodda saqlash usuli</h3><p>" + esc(lesson.memory_hack_uz) + "</p>" +
        "<h3>Hayotiy misollar</h3>" + ex +
        "<h3>Lug‘at</h3>" + voc +
        "<h3>Dialog</h3>" + lines +
        "<h3>Mashq</h3>" + quiz +
        "<h3>Mini-vazifa</h3><p>" + esc(lesson.mini_challenge_uz) + "</p>" +
        "</article>";
    }).join("\n");

    var html = '<!doctype html><html lang="uz"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>LinguaBook — Mening kitobim</title>' +
      "<style>body{max-width:850px;margin:40px auto;padding:0 24px;font:16px/1.7 system-ui,sans-serif;color:#24342d;background:#f7f7f2}h1{color:#245b4d;font-size:36px}.lesson{background:white;padding:32px;margin:28px 0;border:1px solid #e7e8de;border-radius:18px}.sub{color:#65736b}.level{font-weight:bold;color:#245b4d}h3{margin:26px 0 8px;color:#245b4d}button{position:fixed;right:24px;top:20px;padding:12px 18px;background:#245b4d;color:white;border:0;border-radius:10px;font-weight:bold}@media print{button{display:none}}</style>" +
      '<button onclick="window.print()">PDF / Chop etish</button><h1>LinguaBook — Mening kitobim</h1><p>O‘zbek tilida ingliz tilini o‘rganish uchun saqlangan darslaringiz.</p>' + cards + "</html>";

    var blob = new Blob([html], { type: "text/html;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "linguabook-mening-kitobim.html";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    TG.showAlert("Kitob HTML ko‘rinishida yuklandi. Uni brauzerda ochib PDF qilib saqlashingiz mumkin.");
  }

  function render(root, app) {
    var st = S.state;
    root.textContent = "";
    var wrap = el("<div></div>");

    var head = el(
      '<div><div class="kicker">SIZNING SHAXSIY TO‘PLAMINGIZ</div><h1>Mening kitobim</h1>' +
      '<p class="muted">Saqlangan darslaringiz — internet bo‘lmasa ham yoningizda.</p></div>'
    );
    wrap.appendChild(head);

    var actions = el(
      '<div class="row-between" style="margin:12px 0"><button type="button" class="btn-ghost export-btn">HTML / PDF yuklab olish</button>' +
      '<button type="button" class="btn-ghost new-btn">+ Yangi dars</button></div>'
    );
    actions.querySelector(".export-btn").addEventListener("click", function () {
      TG.haptic("light");
      downloadBook(S.state.lessons);
    });
    actions.querySelector(".new-btn").addEventListener("click", function () {
      TG.haptic("light");
      app.show("home");
    });
    wrap.appendChild(actions);

    var summary = el(
      '<div class="stats-row"><div class="stat-card"><b class="s-lessons">0</b><span>dars</span></div>' +
      '<div class="stat-card"><b class="s-done">0</b><span>bajarilgan</span></div>' +
      '<div class="stat-card"><b class="s-level">A1</b><span>daraja</span></div></div>'
    );
    summary.querySelector(".s-lessons").textContent = String(st.lessons.length);
    summary.querySelector(".s-done").textContent = String(st.completed.length);
    summary.querySelector(".s-level").textContent = (st.profile && st.profile.level) || "A1";
    wrap.appendChild(summary);

    if (!st.lessons.length) {
      var empty = el(
        '<div class="empty-state">' +
          '<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/></svg>' +
          "<h2>Kitobingiz hali bo‘sh</h2><p></p>" +
          '<button type="button" class="btn-primary">Birinchi darsni topish</button></div>'
      );
      empty.querySelector("p").textContent = window.LinguaData.texts.emptyLibrary;
      empty.querySelector("button").addEventListener("click", function () { app.show("home"); });
      wrap.appendChild(empty);
    } else {
      st.lessons.forEach(function (lesson) {
        var m = lesson.lesson_meta || {};
        var row = el(
          '<div class="row-between" style="align-items:stretch;margin:10px 0">' +
            '<button type="button" class="saved-card" style="flex:1;margin:0">' +
              '<span class="chapter-icon"></span>' +
              '<span class="chapter-body"><strong class="sc-title"></strong><span class="sc-sub"></span></span>' +
            "</button>" +
            '<button type="button" class="delete-btn" aria-label="Darsni o‘chirish">' +
              '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>' +
            "</button></div>"
        );
        row.querySelector(".chapter-icon").textContent = m.level || "A1";
        row.querySelector(".sc-title").textContent = m.title_uz || "Dars";
        var isDone = st.completed.indexOf(lesson.id) !== -1;
        row.querySelector(".sc-sub").textContent =
          (m.level || "") + " · " + (m.estimated_time_minutes || "") + " daq · " + fmtDate(lesson.createdAt) + (isDone ? " · Bajarildi ✓" : "");
        row.querySelector(".saved-card").addEventListener("click", function () {
          TG.haptic("light");
          app.showLesson(lesson.id);
        });
        row.querySelector(".delete-btn").addEventListener("click", function () {
          if (!window.confirm("“" + (m.title_uz || "Dars") + "” darsini kitobdan o‘chirilsinmi?")) return;
          TG.haptic("error");
          S.removeLesson(lesson.id).then(function () {
            TG.showAlert("Dars kitobdan o‘chirildi.");
            app.render("library");
          });
        });
        wrap.appendChild(row);
      });
    }

    var note = el('<div class="note-box"></div>');
    note.textContent = window.LinguaData.texts.offlineNote;
    wrap.appendChild(note);

    root.appendChild(wrap);
    TG.setMainButton(null, null);
  }

  return { render: render, downloadBook: downloadBook };
})();
