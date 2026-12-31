"use strict";
/* Lug‘at: server orqali inglizcha ta’rif, talaffuz, sinonim va antonimlar. */
window.LinguaVocabulary = (function () {
  var S = window.LinguaStore;
  function el(tag, cls, value) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (value !== undefined) n.textContent = value;
    return n;
  }
  function render(root) {
    root.textContent = "";
    var wrap = el("section", "vocab-wrap");
    wrap.appendChild(el("div", "kicker", "INGLIZCHA LUG‘AT"));
    wrap.appendChild(el("h1", "", "So‘zni toping"));
    wrap.appendChild(el("p", "muted", "So‘zning ma’nosi, talaffuzi, so‘z turkumi va misollarini ko‘ring."));
    var form = el("form", "vocab-search");
    var input = el("input", "field-input");
    input.type = "search";
    input.name = "word";
    input.maxLength = 60;
    input.autocomplete = "off";
    input.placeholder = "Masalan: improve, opportunity, reliable";
    input.setAttribute("aria-label", "Inglizcha so‘z");
    var submit = el("button", "btn-primary", "Qidirish");
    submit.type = "submit";
    form.append(input, submit);
    wrap.appendChild(form);
    var status = el("p", "muted vocab-status", "Qidiruv uchun inglizcha bitta so‘z kiriting.");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    wrap.appendChild(status);
    var result = el("div", "vocab-result");
    wrap.appendChild(result);
    var savedSection = el("section", "vocab-saved");
    savedSection.appendChild(el("h2", "", "Saqlangan so‘zlar"));
    var reviewButton = el("button", "btn-ghost vocab-review", "⟳ So‘zlarni takrorlash");
    reviewButton.type = "button";
    reviewButton.addEventListener("click", function () { window.LinguaReview.open(root); });
    savedSection.appendChild(reviewButton);
    var savedList = el("div", "vocab-saved-list");
    savedSection.appendChild(savedList);
    wrap.appendChild(savedSection);
    root.appendChild(wrap);

    function loadSaved() {
      S.getJSON("vocabulary", []).then(function (words) {
        savedList.textContent = "";
        (Array.isArray(words) ? words : []).slice(0, 80).forEach(function (item) {
          var b = el("button", "vocab-saved-word", item.word);
          b.type = "button";
          b.addEventListener("click", function () { input.value = item.word; lookup(item.word); });
          savedList.appendChild(b);
        });
        if (!savedList.children.length) savedList.appendChild(el("p", "muted", "Hozircha saqlangan so‘z yo‘q."));
      });
    }
    function saveWord(word, translation) {
      S.getJSON("vocabulary", []).then(function (words) {
        var list = Array.isArray(words) ? words : [];
        var normalized = word.toLowerCase();
        var existing = list.filter(function (x) { return String(x.word || "").toLowerCase() === normalized; })[0];
        if (existing) {
          if (translation) existing.translation = translation;
          existing.savedAt = Date.now();
        } else {
          list.unshift({ word: word, translation: translation || "", savedAt: Date.now() });
        }
        return S.setJSON("vocabulary", list.slice(0, 80));
      }).then(loadSaved);
    }
    function lookup(word) {
      var clean = String(word || "").trim().toLowerCase();
      if (!/^[a-z][a-z'-]{0,58}[a-z]$/.test(clean) && !/^[a-z]$/.test(clean)) {
        status.textContent = "Faqat bitta inglizcha so‘z kiriting (harf, apostrof yoki chiziqcha).";
        return;
      }
      submit.disabled = true;
      status.textContent = "Lug‘at qidirilmoqda…";
      result.textContent = "";
      fetch("/api/dictionary/" + encodeURIComponent(clean), { credentials: "same-origin" })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) throw new Error(data.error || "Lug‘at xizmati hozir ishlamayapti.");
            return data;
          });
        })
        .then(function (data) {
          status.textContent = "Manba: Free Dictionary API";
          var card = el("article", "card vocab-card");
          var heading = el("div", "vocab-heading");
          var title = el("h2", "", data.word || clean);
          heading.appendChild(title);
          if (data.phonetic) heading.appendChild(el("span", "vocab-phonetic", data.phonetic));
          card.appendChild(heading);
          var audio = (data.phonetics || []).filter(function (p) { return p.audio && /^https:\/\//i.test(p.audio); })[0];
          if (audio) {
            var play = el("button", "btn-ghost vocab-audio", "🔊 Talaffuzni eshitish");
            play.type = "button";
            play.addEventListener("click", function () {
              var player = new Audio(audio.audio);
              player.play().catch(function () { status.textContent = "Audio ijro qilinmadi. Qayta urinib ko‘ring."; });
            });
            card.appendChild(play);
          }
          (data.meanings || []).forEach(function (meaning) {
            var group = el("section", "vocab-meaning");
            group.appendChild(el("h3", "", meaning.partOfSpeech || "Ma’no"));
            (meaning.definitions || []).forEach(function (def, i) {
              var item = el("div", "vocab-definition");
              item.appendChild(el("p", "", (i + 1) + ". " + def.definition));
              if (def.example) item.appendChild(el("p", "muted vocab-example", "Misol: " + def.example));
              if (def.synonyms && def.synonyms.length) item.appendChild(el("p", "muted", "Sinonimlar: " + def.synonyms.join(", ")));
              if (def.antonyms && def.antonyms.length) item.appendChild(el("p", "muted", "Antonimlar: " + def.antonyms.join(", ")));
              group.appendChild(item);
            });
            card.appendChild(group);
          });
          var save = el("button", "btn-primary vocab-save", "★ So‘zni saqlash");
          save.type = "button";
          save.addEventListener("click", function () {
            save.disabled = true;
            save.textContent = "Saqlandi ✓";
            saveWord(data.word || clean, data.meanings && data.meanings[0] && data.meanings[0].definitions && data.meanings[0].definitions[0] ? data.meanings[0].definitions[0].definition : "");
          });
          card.appendChild(save);
          var aiButton = el("button", "btn-ghost vocab-ai", "O‘zbekcha tarjima va kasbiy misollar");
          aiButton.type = "button";
          var aiResult = el("div", "vocab-ai-result");
          aiButton.addEventListener("click", async function () {
            aiButton.disabled = true;
            aiButton.textContent = "AI izoh tayyorlamoqda…";
            aiResult.textContent = "";
            var profile = S.state.profile || {};
            var definitions = (data.meanings || []).map(function (m) {
              return (m.partOfSpeech || "") + ": " + (m.definitions || []).slice(0, 2).map(function (d) { return d.definition; }).join("; ");
            }).join("\\n");
            var message = "Inglizcha so‘z: " + (data.word || clean) + "\\nLug‘at ta’riflari: " + definitions.slice(0, 1800) +
              "\\nO‘quvchining kasbiy yo‘nalishi: " + String(profile.goal || "umumiy ingliz tili") +
              "\\nO‘zbek tilida aniq tarjimasini, so‘z turkumini, CEFR darajasini (taxmin bo‘lsa taxmin deb belgila), 3 ta tabiiy misol va tarjimasini, kasbiy yo‘nalishga mos 2 ta collocation va ularning misolini, keng tarqalgan xatoni tushuntir. Ma’no kontekstga qarab farqlansa, alohida ko‘rsat. Javobni tartibli va ixcham yoz.";
            try {
              var response = await fetch("/api/tutor", {
                method: "POST", credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: message, level: profile.level || "A1", history: [] })
              });
              var payload = await response.json().catch(function () { return {}; });
              if (!response.ok) throw new Error(payload.error || "AI tarjima tayyorlanmadi.");
              var reply = String(payload.reply || "").slice(0, 5000);
              aiResult.textContent = reply;
              saveWord(data.word || clean, reply);
              aiButton.textContent = "Tarjima saqlandi ✓";
            } catch (err) {
              aiResult.textContent = err.message || "AI xizmati vaqtincha ishlamayapti.";
              aiButton.textContent = "Qayta urinish";
            } finally { aiButton.disabled = false; }
          });
          card.appendChild(aiButton);
          card.appendChild(aiResult);
          result.appendChild(card);
        })
        .catch(function (err) {
          status.textContent = err.message || "So‘z topilmadi. Imlo tekshirib ko‘ring.";
        })
        .finally(function () { submit.disabled = false; });
    }
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      lookup(input.value);
    });
    loadSaved();
  }
  return { render: render };
})();
