"use strict";
/* Saqlangan so‘zlarni interval bilan takrorlash: 1, 3, 7, 14, 30 kun. */
window.LinguaReview = (function () {
  var S = window.LinguaStore;
  var intervals = [1, 3, 7, 14, 30];
  function el(tag, cls, value) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (value !== undefined) n.textContent = value;
    return n;
  }
  function open(root) {
    root.textContent = "";
    var wrap = el("section", "review-wrap");
    wrap.appendChild(el("div", "kicker", "SMART REVIEW"));
    wrap.appendChild(el("h1", "", "So‘zlarni takrorlash"));
    wrap.appendChild(el("p", "muted", "Eslab qolgan so‘zlaringizni vaqt oralig‘i bilan qayta ko‘rib chiqing."));
    var progress = el("p", "muted", "");
    wrap.appendChild(progress);
    var card = el("article", "card review-card");
    var word = el("h2", "review-word", "");
    var answer = el("div", "review-answer");
    var reveal = el("button", "btn-primary", "Ma’nosini ko‘rsatish");
    reveal.type = "button";
    var actions = el("div", "review-actions");
    var again = el("button", "btn-ghost", "Yana ko‘rish");
    var known = el("button", "btn-primary", "Yodladim ✓");
    again.type = known.type = "button";
    actions.append(again, known);
    card.append(word, reveal, answer, actions);
    wrap.appendChild(card);
    var back = el("button", "btn-ghost", "← Lug‘atga qaytish");
    back.type = "button";
    back.addEventListener("click", function () { window.LinguaVocabulary.render(root); });
    wrap.appendChild(back);
    root.appendChild(wrap);
    var words = [];
    var current = null;
    var done = 0;
    function dueList() {
      var now = Date.now();
      return words.filter(function (x) { return !x.nextReviewAt || Number(x.nextReviewAt) <= now; });
    }
    function next() {
      var due = dueList();
      if (!due.length) {
        card.textContent = "";
        card.appendChild(el("h2", "", "Bugungi takrorlash tugadi!"));
        card.appendChild(el("p", "muted", "Yangi so‘z qo‘shing yoki keyingi takrorlash kuni kelganda qayting."));
        progress.textContent = done + " ta so‘z ko‘rib chiqildi.";
        return;
      }
      current = due[0];
      word.textContent = current.word;
      answer.textContent = "";
      answer.hidden = true;
      reveal.hidden = false;
      actions.hidden = true;
      progress.textContent = "Bugun qolgan: " + due.length + " · Ko‘rib chiqildi: " + done;
    }
    function persist() {
      return S.setJSON("vocabulary", words.slice(0, 80));
    }
    reveal.addEventListener("click", function () {
      answer.textContent = current.translation || "Tarjima hali saqlanmagan. Lug‘at sahifasida AI tarjima tugmasidan foydalaning.";
      answer.hidden = false;
      reveal.hidden = true;
      actions.hidden = false;
    });
    again.addEventListener("click", function () {
      current.nextReviewAt = Date.now() + 10 * 60 * 1000;
      current.reviewCount = Number(current.reviewCount || 0);
      persist().then(next);
    });
    known.addEventListener("click", function () {
      var count = Number(current.reviewCount || 0);
      var days = intervals[Math.min(count, intervals.length - 1)];
      current.reviewCount = count + 1;
      current.nextReviewAt = Date.now() + days * 86400000;
      current.lastReviewedAt = Date.now();
      done++;
      persist().then(next);
    });
    S.getJSON("vocabulary", []).then(function (data) {
      words = Array.isArray(data) ? data : [];
      words.forEach(function (x) { if (!x.nextReviewAt) x.nextReviewAt = 0; });
      if (!words.length) {
        card.textContent = "";
        card.appendChild(el("h2", "", "Hali saqlangan so‘z yo‘q"));
        card.appendChild(el("p", "muted", "Avval Lug‘at bo‘limidan yangi so‘z qidiring va saqlang."));
        reveal.hidden = true;
        actions.hidden = true;
        progress.textContent = "Takrorlash uchun lug‘atga so‘z qo‘shing.";
      } else next();
    });
  }
  return { open: open };
})();
