"use strict";
/* "Sozlama" ekrani (foydalanuvchi): faqat shaxsiy tajriba — ijro tezligi va profil.
   API kalitlar bu yerda YO'Q. Ular faqat admin serverida turadi (admin paneli). */

window.LinguaSettings = (function () {
  var D = window.LinguaData;
  var S = window.LinguaStore;
  var TG = window.LinguaTG;

  function el(html) {
    var t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function defaults() {
    return { speed: 1 };
  }

  function render(root, app) {
    var current = Object.assign(defaults(), S.state.settings || {});
    root.textContent = "";
    var wrap = el("<div></div>");

    var head = el('<div><div class="kicker">SHAXSIY TAJRIBA</div><h1>Sozlamalar</h1><p class="muted">Bu yerdagi sozlamalar faqat sizning qurilmangizda saqlanadi. AI darslar va ovozlar admin tomonidan ta’minlanadi — sizdan hech qanday kalit talab qilinmaydi.</p></div>');
    wrap.appendChild(head);

    var form = el("<form></form>");

    var speedTitle = el("<h2>Tinglash tezligi</h2>");
    form.appendChild(speedTitle);
    var speedLabel = el('<div class="field-label">Standart ijro tezligi</div>');
    form.appendChild(speedLabel);
    var speedRow = el('<div class="speed-toggle"><button type="button" data-speed="0.75">0.75× · Sekin</button><button type="button" data-speed="1">1.0× · Odatdagi</button></div>');
    var chosenSpeed = current.speed === 0.75 ? 0.75 : 1;
    function paintSpeed() {
      speedRow.querySelectorAll("button").forEach(function (b) {
        b.classList.toggle("selected", parseFloat(b.getAttribute("data-speed")) === chosenSpeed);
      });
    }
    paintSpeed();
    speedRow.querySelectorAll("button").forEach(function (b) {
      b.addEventListener("click", function () {
        chosenSpeed = parseFloat(b.getAttribute("data-speed"));
        TG.haptic("selection");
        paintSpeed();
      });
    });
    form.appendChild(speedRow);

    var note = el('<div class="note-box"><strong>Xavfsizlik.</strong> Bu ilovada sizdan hech qanday API kalit so‘ralmaydi va kalitlar brauzeringizda saqlanmaydi. Dars yaratish va ovoz xizmatlari platformaning admin serveri orqali ishlaydi.</div>');
    form.appendChild(note);

    var saveBtn = el('<button type="submit" class="btn-primary">Saqlash</button>');
    form.appendChild(saveBtn);
    var savedBox = el('<div class="success-box" hidden>Sozlamalar shu qurilmada saqlandi.</div>');
    form.appendChild(savedBox);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      TG.haptic("success");
      S.saveSettings({ speed: chosenSpeed }).then(function () {
        savedBox.hidden = false;
        TG.showAlert("Sozlamalar saqlandi.");
      });
    });
    wrap.appendChild(form);

    // Profil / maqsad / daraja
    var profile = S.state.profile || {};
    var profCard = el('<section class="card"><h2>Profilingiz</h2><p class="prof-line"></p><button type="button" class="btn-ghost prof-btn" style="margin-top:10px">Maqsad va darajani o‘zgartirish</button></section>');
    var goalName = "";
    D.goals.forEach(function (g) { if (g.id === profile.goal) goalName = g.name; });
    profCard.querySelector(".prof-line").textContent =
      "Maqsad: " + (goalName || "tanlanmagan") + " · Daraja: " + (profile.level || "A1") +
      (profile.placementCompletedAt ? " · Test: " + (profile.placementScore != null ? profile.placementScore + "/12" : "bajarilgan") : " · Test hali bajarilmagan");
    profCard.querySelector(".prof-btn").addEventListener("click", function () {
      if (window.confirm("Profilni qayta sozlash uchun maqsad va test ekraniga qaytasizmi? Saqlangan darslaringiz qoladi.")) {
        S.saveProfile({}).then(function () { app.render("onboarding"); });
      }
    });
    wrap.appendChild(profCard);

    var account = el('<section class="card"><h2>Hisob va qurilmalararo progress</h2><p class="muted">Kirish sessiyasi: HttpOnly cookie. O‘rganish natijalari hisobingizga sinxronlanadi.</p><div class="account-actions"><button type="button" class="btn-ghost link-google">Google akkauntni shu profilga bog‘lash</button><div class="google-link-slot"></div><button type="button" class="btn-ghost link-telegram">Telegram akkauntni shu profilga bog‘lash</button><div class="telegram-link-slot"></div><button type="button" class="btn-ghost logout-btn">Hisobdan chiqish</button><p class="link-feedback" role="status"></p></div></section>');
    var feedback = account.querySelector('.link-feedback');
    account.querySelector('.link-google').addEventListener('click', function () {
      if (!window.LinguaAuth || !window.LinguaAuth.linkGoogle) { feedback.textContent = 'Kirish xizmati tayyor emas.'; return; }
      window.LinguaAuth.linkGoogle(account.querySelector('.google-link-slot'), function (message) { feedback.textContent = message; });
    });
    account.querySelector('.link-telegram').addEventListener('click', function () {
      if (!window.LinguaAuth || !window.LinguaAuth.linkTelegram) { feedback.textContent = 'Kirish xizmati tayyor emas.'; return; }
      window.LinguaAuth.linkTelegram(account.querySelector('.telegram-link-slot'), function (message) { feedback.textContent = message; });
    });
    account.querySelector('.logout-btn').addEventListener('click', function () { if (window.LinguaAuth && window.LinguaAuth.logout) window.LinguaAuth.logout(); });
    wrap.appendChild(account);

    root.appendChild(wrap);
    TG.setMainButton(null, null);
  }

  return { render: render };
})();
