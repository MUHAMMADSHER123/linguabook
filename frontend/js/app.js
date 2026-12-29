/* LinguaBook login/bootstrap: backend auth keeps credentials in a Strict HttpOnly cookie. */
(function(){
  'use strict';
  var readyResolve;
  window.LinguaAuthReady=new Promise(function(resolve){readyResolve=resolve;});
  var api=function(path,body){return fetch(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});};
  function text(node,value){node.textContent=value;}
  function makeOverlay(){
    var css=document.createElement('style');css.textContent='.auth-shade{position:fixed;inset:0;z-index:9999;background:#f5f7f4;display:grid;place-items:center;padding:20px;font:16px system-ui,sans-serif;color:#172520}.auth-panel{width:min(440px,100%);background:white;border:1px solid #dce7e0;border-radius:24px;padding:28px;box-shadow:0 18px 55px #12261b18}.auth-panel h1{margin:0 0 8px;font-size:27px}.auth-panel p{line-height:1.55;color:#53645b}.auth-actions{display:grid;gap:12px;margin:22px 0}.auth-action{border:1px solid #d8e2dc;border-radius:12px;padding:13px;background:white;font:600 15px system-ui;cursor:pointer}.auth-action.primary{background:#245b4d;color:white;border-color:#245b4d}.auth-error{color:#a12626!important;min-height:1.4em}.auth-note{font-size:12px!important}.auth-google{min-height:42px}.auth-shade[hidden]{display:none}';document.head.appendChild(css);
    var shade=document.createElement('div');shade.className='auth-shade';shade.id='lingua-auth-shade';shade.innerHTML='<section class="auth-panel"><div class="kicker">LINGUABOOK</div><h1>Hisobingizga kiring</h1><p>Kirish orqali darslar va A1–C2 darajadagi o‘quv progressi hisobingizga saqlanadi.</p><div class="auth-actions"><div id="google-login" class="auth-google"></div><div id="telegram-widget"></div><button id="tg-mini-login" class="auth-action primary" type="button" hidden>Telegram orqali davom etish</button></div><p id="auth-error" class="auth-error" role="alert"></p><p class="auth-note">Kirish ma’lumotlari serverda tekshiriladi. Parol yoki maxfiy API kaliti bu sahifada saqlanmaydi.</p></section>';
    document.body.appendChild(shade);return shade;
  }
  var shade=makeOverlay(), errorBox=document.getElementById('auth-error'),started=false,googleClient='',googleInitialized=false,googleIntent='login';
  function error(e){text(errorBox,(e&&e.message)||'Kirishda xatolik. Qayta urinib ko‘ring.');}
  async function response(res){var data=await res.json().catch(function(){return {}});if(!res.ok)throw new Error(data.error||'So‘rov bajarilmadi.');return data;}
  async function saveLogin(path,body){try{await response(await api(path,body));await bootSession(true);}catch(e){error(e);}}
  function telegramCallback(user){saveLogin('/api/auth/telegram/widget',user);}
  window.onTelegramAuth=telegramCallback;
  function renderTelegramWidget(){
    var cfg=window.LinguaAuthConfig||{};var bot=cfg.telegramBotName;if(!bot)return;
    var box=document.getElementById('telegram-widget');box.replaceChildren();
    var script=document.createElement('script');script.async=true;script.src='https://telegram.org/js/telegram-widget.js?22';script.setAttribute('data-telegram-login',bot);script.setAttribute('data-size','large');script.setAttribute('data-userpic','false');script.setAttribute('data-request-access','write');script.setAttribute('data-onauth','onTelegramAuth(user)');box.appendChild(script);
  }
  function ensureGoogle(){
    if(!googleClient||!window.google||!window.google.accounts||!window.google.accounts.id)return false;
    if(!googleInitialized){window.google.accounts.id.initialize({client_id:googleClient,callback:async function(result){if(!result||!result.credential)return;if(googleIntent==='link'){try{await response(await api('/api/auth/link/google',{credential:result.credential}));window.dispatchEvent(new CustomEvent('lingua:account-linked',{detail:{provider:'Google'}}));}catch(e){window.dispatchEvent(new CustomEvent('lingua:account-link-error',{detail:{message:e.message}}));}}else{saveLogin('/api/auth/google',{credential:result.credential});}}});googleInitialized=true;}
    return true;
  }
  function renderGoogle(){
    if(!ensureGoogle())return;
    var slot=document.getElementById('google-login');slot.replaceChildren();googleIntent='login';
    window.google.accounts.id.renderButton(slot,{theme:'outline',size:'large',shape:'rectangular',text:'signin_with',width:320});
  }
  async function hydrate(){
    var r=await response(await api('/api/me/progress'));
    var s=window.LinguaStore;if(!s)return;
    var localProfile=s.state.profile,remoteProfile=r.profile;
    if(remoteProfile&&Object.keys(remoteProfile).length){await s.saveProfile(remoteProfile);await s.saveLessons(Array.isArray(r.lessons)?r.lessons:[]);await s.saveCompleted(Array.isArray(r.completed)?r.completed:[]);}
    else if(localProfile||s.state.lessons.length){await syncNow();}
  }
  var syncing=false,syncAgain=false;
  async function syncNow(){if(!window.LinguaStore)return;if(syncing){syncAgain=true;return;}syncing=true;try{do{syncAgain=false;var s=window.LinguaStore;await fetch('/api/me/progress',{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({profile:s.state.profile||{},lessons:s.state.lessons||[],completed:s.state.completed||[]})});}while(syncAgain);}catch(e){/* Offline work stays local and can sync on next authenticated load. */}finally{syncing=false;}}
  function attachSync(){var s=window.LinguaStore;if(!s||s.__remoteSync)return;s.__remoteSync=true;['saveProfile','saveLessons','saveCompleted'].forEach(function(name){var original=s[name];s[name]=function(){var p=original.apply(s,arguments);if(window.LinguaAuth&&window.LinguaAuth.authenticated)p.then(function(){return syncNow();});return p;};});}
  async function bootSession(fromLogin){if(started)return;started=true;try{await hydrate();window.LinguaAuth={authenticated:true,sync:syncNow,logout:logout,linkGoogle:linkGoogle,linkTelegram:linkTelegram};attachSync();shade.hidden=true;readyResolve(true);window.dispatchEvent(new CustomEvent('lingua:authenticated'));window.addEventListener('online',syncNow);}catch(e){started=false;if(fromLogin)error(e);}}
  async function logout(){try{await api('/api/auth/logout',{});}finally{window.LinguaAuth={authenticated:false};shade.hidden=false;window.location.reload();}}
  function linkGoogle(container,callback){
    if(!ensureGoogle()){callback('Google Sign-In yuklanmadi. Sahifani qayta oching.');return;}
    container.replaceChildren();googleIntent='link';
    window.addEventListener('lingua:account-linked',function done(e){if(e.detail.provider!=='Google')return;window.removeEventListener('lingua:account-linked',done);callback('Google akkaunt joriy profilingizga bog‘landi.');});
    window.addEventListener('lingua:account-link-error',function fail(e){window.removeEventListener('lingua:account-link-error',fail);callback(e.detail.message);});
    window.google.accounts.id.renderButton(container,{theme:'outline',size:'large',shape:'rectangular',text:'continue_with',width:320});
  }
  function linkTelegram(container,callback){
    container.replaceChildren();
    var tg=window.Telegram&&window.Telegram.WebApp;
    if(tg&&tg.initData){var b=document.createElement('button');b.type='button';b.className='btn-ghost';b.textContent='Telegram akkauntni tasdiqlab bog‘lash';b.onclick=async function(){try{await response(await api('/api/auth/link/telegram/miniapp',{initData:tg.initData}));callback('Telegram akkaunt profilingizga bog‘landi.');}catch(e){callback(e.message);}};container.appendChild(b);return;}
    if(!window.LinguaAuthConfig||!window.LinguaAuthConfig.telegramBotName){callback('Telegram bot sozlanmagan.');return;}
    window.onTelegramLink=async function(user){try{await response(await api('/api/auth/link/telegram/widget',user));callback('Telegram akkaunt profilingizga bog‘landi.');}catch(e){callback(e.message);}};
    var script=document.createElement('script');script.async=true;script.src='https://telegram.org/js/telegram-widget.js?22';script.setAttribute('data-telegram-login',window.LinguaAuthConfig.telegramBotName);script.setAttribute('data-size','large');script.setAttribute('data-userpic','false');script.setAttribute('data-onauth','onTelegramLink(user)');container.appendChild(script);
  }
  window.LinguaAuth={authenticated:false,logout:logout,sync:syncNow,linkGoogle:linkGoogle,linkTelegram:linkTelegram};
  document.getElementById('tg-mini-login').addEventListener('click',function(){var tg=window.Telegram&&window.Telegram.WebApp;if(!tg||!tg.initData){error(new Error('Telegram Mini App ma’lumoti topilmadi.'));return;}saveLogin('/api/auth/telegram/miniapp',{initData:tg.initData});});
  (async function init(){
    try{var cfg=await response(await api('/api/config'));window.LinguaAuthConfig=cfg;googleClient=cfg.googleClientId||'';renderTelegramWidget();
      if(window.Telegram&&window.Telegram.WebApp&&window.Telegram.WebApp.initData){var btn=document.getElementById('tg-mini-login');btn.hidden=false;saveLogin('/api/auth/telegram/miniapp',{initData:window.Telegram.WebApp.initData});}
      try{var me=await response(await api('/api/auth/me'));if(me.user)await bootSession(false);}catch(e){/* sign-in required */}
      if(window.google&&window.google.accounts)renderGoogle();
    }catch(e){error(new Error('Server bilan bog‘lanib bo‘lmadi. Internet va serverni tekshiring.'));}
  })();
  window.addEventListener('load',function(){if(window.google&&window.google.accounts)renderGoogle();});
})();
