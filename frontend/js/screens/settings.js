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
    var profCard = el('<section class="card"><h2>Shaxsiy profilingiz</h2><p class="muted profile-loading">Profil ma’lumotlari yuklanmoqda…</p><form class="profile-edit-form" hidden><label class="field-label" for="lb-profile-name">Ismingiz</label><input id="lb-profile-name" name="displayName" type="text" maxlength="80" autocomplete="name" required style="width:100%;margin:8px 0 12px"><div class="profile-identities muted" style="font-size:13px;margin:8px 0 14px"></div><button type="submit" class="btn-primary">Profilni saqlash</button><p class="profile-feedback" role="status"></p></form><div class="profile-learning muted" style="margin-top:14px"></div></section>');
    var profileForm = profCard.querySelector('.profile-edit-form');
    var profileName = profCard.querySelector('#lb-profile-name');
    var profileFeedback = profCard.querySelector('.profile-feedback');
    var profileLoading = profCard.querySelector('.profile-loading');
    var profileIdentities = profCard.querySelector('.profile-identities');
    var profileLearning = profCard.querySelector('.profile-learning');
    var goalName = "";
    D.goals.forEach(function (g) { if (g.id === profile.goal) goalName = g.name; });
    profileLearning.textContent = "O‘quv maqsadi: " + (goalName || "tanlanmagan") + " · CEFR darajasi: " + (profile.level || "A1") +
      (profile.placementCompletedAt ? " · Boshlang‘ich test: " + (profile.placementScore != null ? profile.placementScore + "/12" : "bajarilgan") : " · Boshlang‘ich test hali bajarilmagan");
    function loadAccount() {
      fetch('/api/me/account', { credentials: 'same-origin' }).then(function (res) {
        return res.json().then(function (data) { if (!res.ok) throw new Error(data.error || 'Profil yuklanmadi.'); return data; });
      }).then(function (data) {
        profileName.value = data.user.displayName || '';
        profileIdentities.textContent = (data.user.identities || []).map(function (identity) {
          return identity.provider + (identity.email ? ': ' + identity.email : '');
        }).join(' · ') || 'Hozircha tashqi akkaunt bog‘lanmagan.';
        profileLoading.hidden = true;
        profileForm.hidden = false;
      }).catch(function (err) { profileLoading.textContent = err.message || 'Profil ma’lumotlarini yuklab bo‘lmadi.'; });
    }
    profileForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var displayName = profileName.value.trim().replace(/\\s+/g, ' ');
      if (displayName.length < 2 || displayName.length > 80) { profileFeedback.textContent = 'Ism 2–80 belgi bo‘lishi kerak.'; return; }
      var save = profileForm.querySelector('button[type="submit"]');
      save.disabled = true; profileFeedback.textContent = 'Saqlanmoqda…';
      fetch('/api/me/account', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: displayName }) })
        .then(function (res) { return res.json().then(function (data) { if (!res.ok) throw new Error(data.error || 'Saqlash amalga oshmadi.'); return data; }); })
        .then(function (data) {
          profileName.value = data.user.displayName;
          profileFeedback.textContent = 'Profil nomi saqlandi.';
          var subtitle = document.getElementById('topbar-subtitle');
          if (subtitle) subtitle.textContent = 'Xush kelibsiz, ' + data.user.displayName;
        }).catch(function (err) { profileFeedback.textContent = err.message || 'Saqlashda xatolik.'; })
        .finally(function () { save.disabled = false; });
    });
    loadAccount();
    wrap.appendChild(profCard);

    var account = el('<section class="card"><h2>Hisob va qurilmalararo progress</h2><p class="muted">Kirish sessiyasi HttpOnly cookie bilan himoyalangan. O‘quv progressi hisobingizga sinxronlanadi.</p><div class="account-actions"><button type="button" class="btn-ghost link-google">Google akkauntni shu profilga bog‘lash</button><div class="google-link-slot"></div><button type="button" class="btn-ghost link-telegram">Telegram akkauntni shu profilga bog‘lash</button><div class="telegram-link-slot"></div><button type="button" class="btn-ghost logout-btn">Hisobdan chiqish</button><p class="link-feedback" role="status"></p></div></section>');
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
