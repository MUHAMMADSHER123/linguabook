"use strict";
/* Barcha Telegram kodi shu yerda: init, BackButton, HapticFeedback, MainButton, tema.
   Oddiy brauzerda hech qanday xato chiqarmaydi (localStorage fallback store.js da). */

(function () {
  var tg = (window.Telegram && window.Telegram.WebApp) || null;
  var inTelegram = !!(tg && tg.initData);

  function ready() {
    if (!tg) return;
    try { tg.ready(); } catch (e) { /* ignore */ }
    try { if (tg.expand) tg.expand(); } catch (e) { /* ignore */ }
  }

  function versionAtLeast(v) {
    try { return !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(v)); }
    catch (e) { return false; }
  }

  function haptic(type) {
    try {
      if (!tg || !tg.HapticFeedback) return;
      if (type === "success" || type === "error" || type === "warning") tg.HapticFeedback.notificationOccurred(type);
      else if (type === "selection") tg.HapticFeedback.selectionChanged();
      else tg.HapticFeedback.impactOccurred(type || "light");
    } catch (e) { /* ignore */ }
  }

  /* BackButton: onBack berilsa ko'rsatadi, aks holda yashiradi */
  var backHandler = null;
  function setBackButton(handler) {
    if (!tg || !tg.BackButton) return;
    try {
      if (backHandler) tg.BackButton.offClick(backHandler);
      if (handler) {
        backHandler = handler;
        tg.BackButton.onClick(handler);
        tg.BackButton.show();
      } else {
        backHandler = null;
        tg.BackButton.hide();
      }
    } catch (e) { /* ignore */ }
  }

  /* MainButton: bitta asosiy tugma (ekran pastida). text=null bo'lsa yashiradi. */
  var mainHandler = null;
  function setMainButton(text, handler) {
    if (!tg || !tg.MainButton) return;
    try {
      if (mainHandler) tg.MainButton.offClick(mainHandler);
      if (text) {
        mainHandler = handler || null;
        tg.MainButton.setText(text);
        if (mainHandler) tg.MainButton.onClick(mainHandler);
        tg.MainButton.show();
      } else {
        mainHandler = null;
        tg.MainButton.hide();
      }
    } catch (e) { /* ignore */ }
  }

  function showAlert(message) {
    try {
      if (tg && tg.showAlert) { tg.showAlert(message); return; }
    } catch (e) { /* ignore */ }
    window.alert(message);
  }

  function userName() {
    try {
      var u = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
      if (!u) return "";
      return [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || "";
    } catch (e) { return ""; }
  }

  window.LinguaTG = {
    tg: tg,
    inTelegram: inTelegram,
    ready: ready,
    versionAtLeast: versionAtLeast,
    haptic: haptic,
    setBackButton: setBackButton,
    setMainButton: setMainButton,
    showAlert: showAlert,
    userName: userName,
  };
})();
