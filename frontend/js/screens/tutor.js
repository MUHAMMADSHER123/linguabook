"use strict";
window.LinguaTutor = (function () {
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function render(root) {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    root.textContent = "";
    var wrap = el("section", "tutor-wrap");
    wrap.appendChild(el("div", "kicker", "AI INGLIZ TILI REPETITORI"));
    wrap.appendChild(el("h1", "", "Nimani o‘rganmoqchisiz?"));
    wrap.appendChild(el("p", "muted", "Grammatikani tushuntirish, mavzuga dars tuzish, tarjima, yozuvingizni tuzatish, test yoki suhbat mashqini so‘rashingiz mumkin."));

    var chat = el("div", "tutor-chat");
    chat.setAttribute("aria-live", "polite");
    chat.appendChild(el("div", "tutor-msg assistant", "Salom! Ingliz tilida nimani o‘rganmoqchisiz? Masalan: “Present Perfect’ni sodda tushuntir”, “Mening xatimni tekshir” yoki “Aeroport mavzusida dialog mashq qilaylik”."));

    var form = el("form", "tutor-form");
    var input = document.createElement("textarea");
    input.className = "field-input";
    input.rows = 2;
    input.maxLength = 4000;
    input.placeholder = "Topshirig‘ingizni yozing yoki mikrofon orqali ayting…";
    input.setAttribute("aria-label", "AI repetitorga xabar");

    var controls = el("div", "tutor-controls");
    var send = el("button", "btn-primary", "Yuborish");
    send.type = "submit";
    var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    var mic = el("button", "btn-ghost tutor-mic", SpeechRecognition ? "Mikrofon orqali aytish" : "Ovozli kiritish qo‘llanmaydi");
    mic.type = "button";
    mic.disabled = !SpeechRecognition;
    mic.setAttribute("aria-label", "Ingliz tilidagi xabarni mikrofon bilan kiritish");
    controls.append(mic, send);
    form.append(input, controls);

    var status = el("p", "muted tutor-status", SpeechRecognition
      ? "Mikrofon inglizcha nutqni matnga aylantiradi. Yuborishdan oldin tanilgan matnni tekshiring."
      : "Bu brauzerda ovozni matnga aylantirish qo‘llanmaydi. Matn yozib foydalanishingiz mumkin.");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    wrap.append(chat, form, status);
    root.appendChild(wrap);

    var history = [];
    var recognition = null;
    function bubble(role, text) {
      var n = el("div", "tutor-msg " + role, text);
      chat.appendChild(n);
      chat.scrollTop = chat.scrollHeight;
      return n;
    }

    function addSpeakButton(messageNode, text) {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
      var button = el("button", "voice-read-btn", "Javobni eshitish");
      button.type = "button";
      button.setAttribute("aria-label", "AI javobini ovoz chiqarib o‘qish");
      button.addEventListener("click", function () {
        if (window.speechSynthesis.speaking) {
          window.speechSynthesis.cancel();
          button.textContent = "Javobni eshitish";
          return;
        }
        var utterance = new window.SpeechSynthesisUtterance(text);
        utterance.lang = "uz-UZ";
        utterance.rate = 0.92;
        utterance.onend = utterance.onerror = function () {
          button.textContent = "Javobni eshitish";
        };
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
        button.textContent = "To‘xtatish";
      });
      messageNode.appendChild(button);
    }

    if (SpeechRecognition) {
      mic.addEventListener("click", function () {
        if (recognition) {
          recognition.stop();
          return;
        }
        recognition = new SpeechRecognition();
        recognition.lang = "en-US";
        recognition.interimResults = false;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;
        recognition.onstart = function () {
          mic.textContent = "Tinglayapman… to‘xtatish uchun bosing";
          status.textContent = "Ingliz tilida gapiring. Tugagach, tanilgan matnni tekshirib Yuborish tugmasini bosing.";
        };
        recognition.onresult = function (event) {
          var transcript = event.results && event.results[0] && event.results[0][0]
            ? event.results[0][0].transcript
            : "";
          if (transcript) {
            input.value = (input.value ? input.value.trim() + " " : "") + transcript;
            input.focus();
            status.textContent = "Nutq matnga aylantirildi. Matnni tekshirib, Yuborish tugmasini bosing.";
          }
        };
        recognition.onerror = function (event) {
          var messages = {
            "not-allowed": "Mikrofonga ruxsat berilmadi. Brauzer sozlamalaridan mikrofon ruxsatini yoqing.",
            "service-not-allowed": "Brauzer ovoz tanish xizmatiga ruxsat bermadi.",
            "no-speech": "Nutq aniqlanmadi. Mikrofonni yaqin tutib, yana urinib ko‘ring.",
            "network": "Ovoz tanish xizmati uchun internet aloqasini tekshiring."
          };
          status.textContent = messages[event.error] || "Ovozni aniqlab bo‘lmadi. Matn yozib yuborishingiz mumkin.";
        };
        recognition.onend = function () {
          recognition = null;
          mic.textContent = "Mikrofon orqali aytish";
        };
        try {
          recognition.start();
        } catch (err) {
          recognition = null;
          status.textContent = "Mikrofon ishga tushmadi. Sahifa HTTPS orqali ochilganini va ruxsat berilganini tekshiring.";
        }
      });
    }

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var message = input.value.trim();
      if (!message || send.disabled) return;
      input.value = "";
      bubble("user", message);
      var pending = bubble("assistant", "Javob tayyorlanmoqda…");
      send.disabled = true;
      mic.disabled = true;
      input.disabled = true;
      try {
        var r = await fetch("/api/tutor", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: message,
            level: (window.LinguaStore.state.profile || {}).level || "A1",
            history: history
          })
        });
        var data = await r.json().catch(function () { return {}; });
        if (!r.ok) throw new Error(data.error || "So‘rov bajarilmadi.");
        var reply = typeof data.reply === "string" ? data.reply : "Javob matni kelmadi.";
        pending.textContent = reply;
        addSpeakButton(pending, reply);
        history.push({ role: "user", content: message }, { role: "assistant", content: reply });
        history = history.slice(-12);
        status.textContent = "";
      } catch (err) {
        pending.textContent = err.message || "Ulanishda xatolik. Qayta urinib ko‘ring.";
        pending.classList.add("error-box");
        status.textContent = "So‘rovingiz tarixga qo‘shilmadi; qayta yuborishingiz mumkin.";
      } finally {
        send.disabled = false;
        mic.disabled = !SpeechRecognition;
        input.disabled = false;
        input.focus();
        chat.scrollTop = chat.scrollHeight;
      }
    });
    if (window.LinguaTG) window.LinguaTG.setMainButton(null, null);
  }

  return { render: render };
})();
