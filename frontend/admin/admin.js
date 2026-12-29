"use strict";
(function(){
  var login=document.getElementById('login-panel'),dash=document.getElementById('dashboard'),form=document.getElementById('login-form'),password=document.getElementById('admin-password');
  function request(path,method,data){return fetch(path,{method:method||'GET',credentials:'same-origin',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined}).then(async function(r){var d=await r.json().catch(function(){return {}});if(!r.ok)throw new Error(d.error||'So‘rov bajarilmadi.');return d;});}
  function showLogin(){login.hidden=false;dash.hidden=true;}
  function stat(label,value){var box=document.createElement('div');box.className='admin-stat';var b=document.createElement('b');b.textContent=String(value);var s=document.createElement('span');s.textContent=label;box.append(b,s);return box;}
  async function load(){login.hidden=true;dash.hidden=false;var stats=document.getElementById('stats'),tbody=document.getElementById('users');stats.textContent='';tbody.textContent='';
    try{var s=await request('/api/admin/stats');[['Foydalanuvchi',s.users],['Bog‘langan hisob',s.identities],['Progress profili',s.profiles],['Saqlangan dars',s.saved_lessons],['Bajarilgan dars',s.completed]].forEach(function(x){stats.appendChild(stat(x[0],x[1]));});var result=await request('/api/admin/users');result.users.forEach(function(u){var tr=document.createElement('tr');[u.display_name||'—',(u.identities||[]).map(function(i){return i.provider+(i.email?' · '+i.email:'');}).join(', ')||'—',u.saved_lessons,u.completed,new Date(u.created_at).toLocaleDateString('uz-UZ')].forEach(function(value){var td=document.createElement('td');td.textContent=String(value);tr.appendChild(td);});tbody.appendChild(tr);});}
    catch(e){if(e.message.indexOf('Admin sifatida')>=0||e.message.indexOf('sessiyasi')>=0){showLogin();return;}document.getElementById('panel-error').textContent=e.message;}
  }
  form.addEventListener('submit',async function(e){e.preventDefault();var out=document.getElementById('login-error');out.textContent='';try{await request('/api/admin/login','POST',{password:password.value});password.value='';await load();}catch(err){out.textContent=err.message;}});
  document.getElementById('logout').addEventListener('click',async function(){try{await request('/api/admin/logout','POST',{});}finally{showLogin();}});
  request('/api/admin/session').then(load).catch(showLogin);
})();
