"use strict";
window.LinguaTutor = (function () {
  function el(tag, cls, text) { var n=document.createElement(tag); if(cls)n.className=cls; if(text!==undefined)n.textContent=text; return n; }
  function render(root) {
    root.textContent="";
    var wrap=el('section','tutor-wrap');
    wrap.appendChild(el('div','kicker','AI INGLIZ TILI REPETITORI'));
    wrap.appendChild(el('h1','','Nimani o‘rganmoqchisiz?'));
    wrap.appendChild(el('p','muted','Grammatikani tushuntirish, mavzuga dars tuzish, tarjima, yozuvingizni tuzatish, test yoki suhbat mashqini so‘rashingiz mumkin.'));
    var chat=el('div','tutor-chat'); chat.setAttribute('aria-live','polite');
    chat.appendChild(el('div','tutor-msg assistant','Salom! Ingliz tilida nimani o‘rganmoqchisiz? Masalan: “Present Perfect’ni sodda tushuntir”, “Mening xatimni tekshir” yoki “Aeroport mavzusida dialog mashq qilaylik”.'));
    var form=el('form','tutor-form'), input=document.createElement('textarea'); input.className='field-input'; input.rows=2; input.maxLength=4000; input.placeholder='Topshirig‘ingizni yozing…'; input.setAttribute('aria-label','AI repetitorga xabar');
    var send=el('button','btn-primary','Yuborish'); send.type='submit'; form.append(input,send);
    var status=el('p','muted tutor-status','AI so‘rovlari limit bilan himoyalangan. Yozishmalarni maxfiy ma’lumot yubormasdan ishlating.');
    wrap.append(chat,form,status); root.appendChild(wrap);
    var history=[];
    function bubble(role,text){var n=el('div','tutor-msg '+role,text);chat.appendChild(n);chat.scrollTop=chat.scrollHeight;return n;}
    form.addEventListener('submit',async function(e){e.preventDefault();var message=input.value.trim();if(!message||send.disabled)return;input.value='';bubble('user',message);var pending=bubble('assistant','Javob tayyorlanmoqda…');send.disabled=true;input.disabled=true;
      try{var r=await fetch('/api/tutor',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:message,level:(window.LinguaStore.state.profile||{}).level||'A1',history:history})});var data=await r.json().catch(function(){return {};});if(!r.ok)throw new Error(data.error||'So‘rov bajarilmadi.');pending.textContent=data.reply;history.push({role:'user',content:message},{role:'assistant',content:data.reply});history=history.slice(-12);status.textContent='';}
      catch(err){pending.textContent=err.message||'Ulanishda xatolik. Qayta urinib ko‘ring.';pending.classList.add('error-box');status.textContent='So‘rovingiz tarixga qo‘shilmadi; qayta yuborishingiz mumkin.';}
      finally{send.disabled=false;input.disabled=false;input.focus();chat.scrollTop=chat.scrollHeight;}
    });
    if(window.LinguaTG)window.LinguaTG.setMainButton(null,null);
  }
  return {render:render};
})();
