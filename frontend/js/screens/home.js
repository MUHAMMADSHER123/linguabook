"use strict";
/* "Bugun" ekrani: hero + mavzu qidiruvi, statistikalar, darajalar va boblar. */

window.LinguaHome = (function () {
  var D = window.LinguaData;
  var S = window.LinguaStore;
  var TG = window.LinguaTG;

  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function levelMeta(id) {
    return D.levels.filter(function (l) { return l.id === id; })[0] || D.levels[0];
  }

  function render(root, app) {
    var st = S.state;
    var profile = st.profile || {};
    var level = profile.level || "A1";
    var meta = levelMeta(level);
    var curriculum = st.curriculum && st.curriculum.length ? st.curriculum : D.chapters;
    var goal = profile.goal || "daily-life";
    var chapters = curriculum.filter(function (c) {
      return c.level === level && (c.field === "all" || c.field === goal || !c.field);
    });
    if (!chapters.length) chapters = curriculum.filter(function (c) { return c.level === level; });

    var doneCount = st.completed.length;
    var totalChapters = curriculum.length || 1;
    var percent = Math.min(100, Math.round((doneCount / Math.max(20, totalChapters)) * 100));

    root.textContent = "";
    var wrap = el("<div></div>");

    // Hero + qidiruv
    var hero = el(
      '<section class="hero">' +
        '<div class="kicker">SIZNING INGLIZ TILI KITOBINGIZ</div>' +
        "<h1></h1><p></p>" +
        '<form class="topic-search"><input type="text" enterkeyhint="search" aria-label="Mavzu qidirish"><button type="submit">Dars yaratish</button></form>' +
      "</section>"
    );
    hero.querySelector("h1").textContent = D.texts.heroTitle;
    hero.querySelector("p").textContent = D.texts.heroSubtitle;
    var input = hero.querySelector("input");
    input.placeholder = D.texts.topicPlaceholder;
    var submitBtn = hero.querySelector("button");
    hero.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      var value = input.value.trim();
      if (!value) return;
      TG.haptic("light");
      app.openTopic(value, level);
    });
    wrap.appendChild(hero);

    // Offline eslatmasi
    if (!navigator.onLine) {
      var banner = el('<div class="offline-banner"><span>Internet yo‘q. Saqlangan darslar tayyor.</span></div>');
      wrap.appendChild(banner);
    }

    // Statistikalar
    var stats = el(
      '<div class="stats-row">' +
        '<div class="stat-card"><b data-k="lessons">0</b><span>saqlangan dars</span></div>' +
        '<div class="stat-card"><b data-k="done">0</b><span>bajarilgan</span></div>' +
        '<div class="stat-card"><b data-k="pct">0%</b><span>yo‘l</span></div>' +
      "</div>"
    );
    stats.querySelector('[data-k="lessons"]').textContent = String(st.lessons.length);
    stats.querySelector('[data-k="done"]').textContent = String(doneCount);
    stats.querySelector('[data-k="pct"]').textContent = percent + "%";
    wrap.appendChild(stats);

    // Ko'nikmalar xaritasi: har bir darsda bor bo'limlar
    var skills = el(
      '<section><h2>Har bir darsda nima bor</h2><div class="skill-grid">' +
        '<div class="skill-card"><b>🎯</b><strong>Maqsad</strong><span>Bugun nimani o‘rganasiz</span></div>' +
        '<div class="skill-card"><b>📖</b><strong>Grammatika</strong><span>Qoida + misollar</span></div>' +
        '<div class="skill-card"><b>🔤</b><strong>Lug‘at</strong><span>So‘z, transkripsiya, gap</span></div>' +
        '<div class="skill-card"><b>👂</b><strong>Tinglash</strong><span>Audio + dialog + podkast</span></div>' +
        '<div class="skill-card"><b>📚</b><strong>O‘qish</strong><span>Inglizcha matn + tarjima</span></div>' +
        '<div class="skill-card"><b>✍️</b><strong>Yozuv</strong><span>Vazifa + namuna gaplar</span></div>' +
        '<div class="skill-card"><b>🗣️</b><strong>Gapirish</strong><span>Ovoz chiqarib takrorlash</span></div>' +
        '<div class="skill-card"><b>✅</b><strong>Test va takror</strong><span>Savollar + tekshiruv ro‘yxati</span></div>' +
      "</div></section>"
    );
    wrap.appendChild(skills);

    // Davom etish kartasi
    if (st.lessons.length) {
      var last = st.lessons[0];
      var cont = el(
        '<div class="card"><div class="kicker">OXIRGI DARSLAR</div>' +
        '<div class="row-between"><div><strong class="cont-title"></strong><div class="muted cont-sub"></div></div>' +
        '<button type="button" class="btn-ghost">Davom etish</button></div></div>'
      );
      cont.querySelector(".cont-title").textContent = (last.lesson_meta && last.lesson_meta.title_uz) || "Dars";
      cont.querySelector(".cont-sub").textContent =
        (((last.lesson_meta && last.lesson_meta.level) || "") + " · " + ((last.lesson_meta && last.lesson_meta.estimated_time_minutes) || "") + " daqiqa").trim();
      cont.querySelector("button").addEventListener("click", function () {
        TG.haptic("light");
        app.showLesson(last.id);
      });
      wrap.appendChild(cont);
    }

    // Daraja tablari
    var tabsTitle = el("<h2>Yo‘l xaritangiz</h2>");
    wrap.appendChild(tabsTitle);
    var tabs = el('<div class="level-tabs" role="tablist"></div>');
    D.levels.forEach(function (lv) {
      var b = el('<button type="button" class="level-tab" role="tab"><b></b><small></small></button>');
      b.querySelector("b").textContent = lv.id;
      b.querySelector("small").textContent = lv.name;
      b.style.setProperty("--tab-color", lv.color);
      b.style.setProperty("--tab-tint", lv.tint);
      if (lv.id === level) b.classList.add("selected");
      b.addEventListener("click", function () {
        TG.haptic("selection");
        var p = Object.assign({}, S.state.profile || {}, { level: lv.id });
        S.saveProfile(p).then(function () { app.render("home"); });
      });
      tabs.appendChild(b);
    });
    wrap.appendChild(tabs);

    var overview = el(
      '<div class="level-overview"><div class="level-emblem"></div><div><strong class="ov-title"></strong><p class="ov-desc"></p></div></div>'
    );
    overview.querySelector(".level-emblem").textContent = meta.id;
    overview.querySelector(".level-emblem").style.setProperty("--emblem-color", meta.color);
    overview.querySelector(".level-emblem").style.setProperty("--emblem-tint", meta.tint);
    overview.querySelector(".ov-title").textContent = meta.name + " · " + meta.id;
    overview.querySelector(".ov-desc").textContent = chapters.length + " ta bob sizni kutmoqda.";
    wrap.appendChild(overview);

    // Boblar
    var list = el('<div class="chapter-list"></div>');
    if (!chapters.length) {
      list.appendChild(el('<div class="empty-state"><p>Bu darajada boblar topilmadi. Yuqoridan boshqa daraja tanlang.</p></div>'));
    }
    chapters.forEach(function (ch) {
      var chMeta = levelMeta(ch.level || level);
      var done = st.completed.indexOf(ch.id) !== -1;
      var card = el(
        '<button type="button" class="chapter-card">' +
          '<span class="chapter-icon"></span>' +
          '<span class="chapter-body"><strong></strong><span class="ch-desc"></span></span>' +
          '<span class="chapter-meta"></span>' +
        "</button>"
      );
      var icon = card.querySelector(".chapter-icon");
      icon.textContent = ch.level || level;
      icon.style.setProperty("--tint", chMeta.tint);
      icon.style.setProperty("--ccolor", chMeta.color);
      card.querySelector("strong").textContent = ch.title_uz || ch.title_en || "Dars";
      card.querySelector(".ch-desc").textContent = ch.description || ch.title_en || "";
      card.querySelector(".chapter-meta").textContent = done ? "Bajarildi ✓" : ((ch.duration || 15) + " daq");
      card.addEventListener("click", function () {
        TG.haptic("light");
        app.openChapter(ch);
      });
      list.appendChild(card);
    });
    wrap.appendChild(list);

    var foot = el('<p class="footer-note">LinguaBook — o‘rganish sizning tezligingizda.</p>');
    wrap.appendChild(foot);

    root.appendChild(wrap);
    TG.setMainButton(null, null);
  }

  return { render: render };
})();
