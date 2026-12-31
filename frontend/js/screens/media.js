"use strict";
/* Dars mavzusiga mos YouTube darslari va Spotify musiqalarini qidirish. */
window.LinguaMedia = (function () {
  function el(tag, cls, value) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (value !== undefined) n.textContent = value;
    return n;
  }
  function render(root) {
    root.textContent = "";
    var wrap = el("section", "media-wrap");
    wrap.appendChild(el("div", "kicker", "VIDEO VA MUSIQA"));
    wrap.appendChild(el("h1", "", "Ingliz tilini tomosha va tinglab o‘rganing"));
    wrap.appendChild(el("p", "muted", "Dars mavzusi yoki CEFR darajasini yozing. Natijalar rasmiy YouTube va Spotify sahifalaridan olinadi."));
    var tabs = el("div", "media-tabs");
    var videoTab = el("button", "btn-primary", "▶ Videolar");
    var musicTab = el("button", "btn-ghost", "♫ Musiqa");
    videoTab.type = musicTab.type = "button";
    tabs.append(videoTab, musicTab);
    wrap.appendChild(tabs);
    var form = el("form", "media-search");
    var input = el("input", "field-input");
    input.type = "search";
    input.maxLength = 100;
    input.placeholder = "Masalan: A2 restaurant English";
    input.setAttribute("aria-label", "Dars mavzusi yoki qo‘shiq qidiruvi");
    var submit = el("button", "btn-primary", "Qidirish");
    submit.type = "submit";
    form.append(input, submit);
    wrap.appendChild(form);
    var hint = el("p", "muted", "Tavsiya: A1 daily routine, B1 job interview, B2 conditionals.");
    wrap.appendChild(hint);
    var status = el("p", "muted", "Boshlash uchun mavzu kiriting.");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    wrap.appendChild(status);
    var results = el("div", "media-results");
    wrap.appendChild(results);
    var mode = "youtube";
    function setMode(next) {
      mode = next;
      videoTab.className = mode === "youtube" ? "btn-primary" : "btn-ghost";
      musicTab.className = mode === "music" ? "btn-primary" : "btn-ghost";
      input.placeholder = mode === "youtube" ? "Masalan: A2 restaurant English" : "Masalan: easy English songs";
      hint.textContent = mode === "youtube"
        ? "Tavsiya: A1 daily routine, B1 job interview, B2 conditionals."
        : "Tinglashdan oldin mavzu so‘zlarini yozib oling, keyin eshitgan iboralaringizni takrorlang.";
      results.textContent = "";
      status.textContent = "Qidiruv uchun mavzu kiriting.";
    }
    videoTab.addEventListener("click", function () { setMode("youtube"); });
    musicTab.addEventListener("click", function () { setMode("music"); });
    function renderItems(items) {
      results.textContent = "";
      if (!items.length) {
        results.appendChild(el("div", "media-empty", "Bu mavzu bo‘yicha hozircha natija topilmadi."));
        return;
      }
      items.forEach(function (item) {
        var card = el("article", "card media-item");
        if (item.thumbnail || item.image) {
          var img = el("img");
          img.src = item.thumbnail || item.image;
          img.alt = "";
          img.loading = "lazy";
          card.appendChild(img);
        }
        var body = el("div", "media-item-body");
        body.appendChild(el("h3", "", item.title));
        if (item.channel) body.appendChild(el("p", "muted", item.channel));
        if (item.artists) body.appendChild(el("p", "muted", item.artists));
        if (item.album) body.appendChild(el("p", "muted", item.album));
        if (item.description) body.appendChild(el("p", "muted", item.description));
        var link = el("a", "", mode === "youtube" ? "YouTube’da ko‘rish ↗" : "Spotify’da tinglash ↗");
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        body.appendChild(link);
        card.appendChild(body);
        results.appendChild(card);
      });
    }
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var q = input.value.trim();
      if (q.length < 2) { status.textContent = "Kamida 2 ta belgi kiriting."; return; }
      submit.disabled = true;
      status.textContent = "Qidirilmoqda…";
      results.textContent = "";
      var endpoint = mode === "youtube" ? "/api/media/youtube" : "/api/media/music";
      fetch(endpoint + "?q=" + encodeURIComponent(q), { credentials: "same-origin" })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) throw new Error(data.error || "Qidiruv bajarilmadi.");
            return data;
          });
        })
        .then(function (data) {
          renderItems(Array.isArray(data.items) ? data.items : []);
          status.textContent = (data.items || []).length + " ta natija topildi.";
        })
        .catch(function (err) {
          status.textContent = err.message || "Qidiruv xizmati vaqtincha ishlamayapti.";
          results.appendChild(el("div", "media-empty", "API kalitlari sozlanmagan bo‘lsa, Vercel Environment Variables bo‘limida YOUTUBE_API_KEY yoki SPOTIFY_CLIENT_ID va SPOTIFY_CLIENT_SECRET qo‘shilishi kerak."));
        })
        .finally(function () { submit.disabled = false; });
    });
    root.appendChild(wrap);
  }
  return { render: render };
})();
