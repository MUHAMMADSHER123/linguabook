'use strict';
require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const { OAuth2Client } = require('google-auth-library');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const crypto = require('node:crypto');
const path = require('node:path');

const required = ['DATABASE_URL','JWT_SECRET','INTERNAL_SERVICE_SECRET','TELEGRAM_BOT_TOKEN','GOOGLE_CLIENT_ID','APP_ORIGIN'];
for (const key of required) if (!process.env[key]) throw new Error(`Missing required environment setting: ${key}`);
if (process.env.JWT_SECRET.length < 32 || process.env.INTERNAL_SERVICE_SECRET.length < 32) throw new Error('JWT_SECRET and INTERNAL_SERVICE_SECRET must each be at least 32 characters.');
const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: true } : undefined, max: 10 });
const google = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const ORIGIN = new URL(process.env.APP_ORIGIN).origin;
const COOKIE = 'lb_session';
const ADMIN_COOKIE = 'lb_admin';
const MAX_AGE = 86400;
app.disable('x-powered-by'); app.set('trust proxy', Number(process.env.TRUST_PROXY || 1));
app.use(helmet({ crossOriginEmbedderPolicy: false, contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://accounts.google.com', 'https://telegram.org'], frameSrc: ['https://accounts.google.com','https://oauth.telegram.org'], connectSrc: ["'self'",'https://accounts.google.com'], mediaSrc: ["'self'",'https:'], imgSrc: ["'self'",'data:','https:'], styleSrc: ["'self'","'unsafe-inline'",'https://accounts.google.com'] } } }));
app.use(cors({ origin: ORIGIN, credentials: true, methods: ['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'], allowedHeaders: ['Content-Type'] }));
app.use(express.json({ limit: '2mb', type: 'application/json' })); app.use(cookieParser());
const authLimiter=rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Kirish urinishlari ko‘payib ketdi. Biroz kutib qayta urinib ko‘ring.'}});
app.use('/api/auth',authLimiter);
const adminLimiter=rateLimit({windowMs:15*60*1000,limit:6,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Admin kirish urinishlari ko‘paydi. Biroz kutib qayta urinib ko‘ring.'}});
app.use((req,res,next) => { if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.get('origin') !== ORIGIN) return res.status(403).json({error:'So‘rov manzili ruxsat etilmagan.'}); next(); });

async function initDb() {
  await pool.query(`CREATE TABLE IF NOT EXISTS users(id UUID PRIMARY KEY DEFAULT gen_random_uuid(), display_name TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS identities(provider TEXT NOT NULL, subject TEXT NOT NULL, user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, email TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(provider,subject));
    CREATE UNIQUE INDEX IF NOT EXISTS identities_verified_google_email ON identities(lower(email)) WHERE provider='google' AND email IS NOT NULL;
    CREATE TABLE IF NOT EXISTS progress(user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, profile JSONB NOT NULL DEFAULT '{}'::jsonb, lessons JSONB NOT NULL DEFAULT '[]'::jsonb, completed JSONB NOT NULL DEFAULT '[]'::jsonb, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS consumed_auth(digest TEXT PRIMARY KEY, expires_at TIMESTAMPTZ NOT NULL);
    CREATE TABLE IF NOT EXISTS ai_usage(user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, bucket TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,bucket));
    CREATE INDEX IF NOT EXISTS consumed_auth_expiry ON consumed_auth(expires_at);`);
}
function signCookie(res,user) { const token=jwt.sign({sub:user.id, name:user.display_name},process.env.JWT_SECRET,{algorithm:'HS256',issuer:'linguabook',audience:'linguabook-web',expiresIn:'7d'}); res.cookie(COOKIE,token,{httpOnly:true,secure:process.env.COOKIE_SECURE !== 'false',sameSite:'strict',path:'/',maxAge:7*86400000}); }
function clearCookie(res){res.clearCookie(COOKIE,{httpOnly:true,secure:process.env.COOKIE_SECURE !== 'false',sameSite:'strict',path:'/'});}
async function auth(req,res,next){try{const token=req.cookies[COOKIE]; if(!token) return res.status(401).json({error:'Tizimga kiring.'}); const p=jwt.verify(token,process.env.JWT_SECRET,{algorithms:['HS256'],issuer:'linguabook',audience:'linguabook-web'}); const r=await pool.query('SELECT id,display_name FROM users WHERE id=$1',[p.sub]); if(!r.rowCount)return res.status(401).json({error:'Sessiya topilmadi. Qayta kiring.'});req.user=r.rows[0];next();}catch{return res.status(401).json({error:'Sessiya muddati tugagan. Qayta kiring.'});}}
function adminAuth(req,res,next){try{const token=req.cookies[ADMIN_COOKIE];if(!token)return res.status(401).json({error:'Admin sifatida kiring.'});const p=jwt.verify(token,process.env.JWT_SECRET,{algorithms:['HS256'],issuer:'linguabook-admin',audience:'linguabook-admin'});if(p.role!=='admin')return res.status(403).json({error:'Ruxsat berilmadi.'});req.admin=true;next();}catch{return res.status(401).json({error:'Admin sessiyasi tugagan. Qayta kiring.'});}}
function verifyAdminPassword(password){const encoded=process.env.ADMIN_PASSWORD_HASH||'';const [saltHex,hashHex]=encoded.split(':');if(!/^[a-f0-9]{32,}$/i.test(saltHex||'')||!/^[a-f0-9]{128}$/i.test(hashHex||''))return false;try{const expected=Buffer.from(hashHex,'hex');const actual=crypto.scryptSync(password,Buffer.from(saltHex,'hex'),64);return crypto.timingSafeEqual(actual,expected);}catch{return false;}}
function setAdminCookie(res){const token=jwt.sign({role:'admin'},process.env.JWT_SECRET,{algorithm:'HS256',issuer:'linguabook-admin',audience:'linguabook-admin',expiresIn:'4h'});res.cookie(ADMIN_COOKIE,token,{httpOnly:true,secure:process.env.COOKIE_SECURE!=='false',sameSite:'strict',path:'/api/admin',maxAge:4*60*60*1000});}
function clearAdminCookie(res){res.clearCookie(ADMIN_COOKIE,{httpOnly:true,secure:process.env.COOKIE_SECURE!=='false',sameSite:'strict',path:'/api/admin'});}
async function consumeOnce(value){const digest=crypto.createHash('sha256').update(value).digest('hex');await pool.query('DELETE FROM consumed_auth WHERE expires_at < now()');try{await pool.query('INSERT INTO consumed_auth(digest,expires_at) VALUES($1,now()+interval \'24 hours\')',[digest]);return true;}catch(e){if(e.code==='23505')return false;throw e;}}
function freshAuthDate(value){const t=Number(value);const now=Date.now()/1000;return Number.isInteger(t)&&t<=now+30&&now-t<=MAX_AGE;}
async function telegramWidget(payload){const {hash,...data}=payload||{}; if(typeof hash!=='string'||!/^[a-f0-9]{64}$/i.test(hash))throw Error('Telegram imzosi yaroqsiz.');const secret=crypto.createHash('sha256').update(process.env.TELEGRAM_BOT_TOKEN).digest();if(!data.id||!/^[0-9]+$/.test(String(data.id)))throw Error('Telegram foydalanuvchisi noto‘g‘ri.');const check=Object.keys(data).sort().map(k=>`${k}=${String(data[k])}`).join('\n');const expected=crypto.createHmac('sha256',secret).update(check).digest('hex');if(!crypto.timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(hash,'hex')))throw Error('Telegram imzosi tekshirilmadi.');if(!freshAuthDate(data.auth_date))throw Error('Telegram tasdiqlash muddati o‘tgan.');return data;}
async function telegramMini(initData){if(typeof initData!=='string'||initData.length>8192)throw Error('Telegram ma’lumoti noto‘g‘ri.');const p=new URLSearchParams(initData),hash=p.get('hash');if(!hash||!/^[a-f0-9]{64}$/i.test(hash))throw Error('Telegram imzosi yo‘q.');const pairs=[...p.entries()].filter(([k])=>k!=='hash').sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join('\n');const secret=crypto.createHmac('sha256','WebAppData').update(process.env.TELEGRAM_BOT_TOKEN).digest();const expected=crypto.createHmac('sha256',secret).update(pairs).digest('hex');if(!crypto.timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(hash,'hex')))throw Error('Telegram Mini App imzosi noto‘g‘ri.');const userText=p.get('user');if(!userText||!freshAuthDate(p.get('auth_date')))throw Error('Telegram tasdiqlash muddati o‘tgan yoki profil topilmadi.');const user=JSON.parse(userText);if(!user.id||!/^[0-9]+$/.test(String(user.id)))throw Error('Telegram foydalanuvchisi noto‘g‘ri.');return {...user,auth_date:p.get('auth_date'),hash};}
async function googleClaims(idToken){const ticket=await google.verifyIdToken({idToken,audience:process.env.GOOGLE_CLIENT_ID});const p=ticket.getPayload();if(!p||p.email_verified!==true||!p.sub||!p.email)throw Error('Google hisobi tasdiqlanmadi.');return {subject:String(p.sub),email:String(p.email).toLowerCase(),name:String(p.name||p.given_name||'Google foydalanuvchisi').slice(0,120)};}
async function resolveUser(provider,subject,email,name,linkUserId){const c=await pool.connect();try{await c.query('BEGIN');const found=await c.query('SELECT u.id,u.display_name FROM identities i JOIN users u ON u.id=i.user_id WHERE i.provider=$1 AND i.subject=$2 FOR UPDATE',[provider,subject]);let user;if(found.rowCount){user=found.rows[0];if(linkUserId&&user.id!==linkUserId)throw Error('Bu login boshqa profilga bog‘langan.');}
 else if(linkUserId){const exists=await c.query('SELECT id,display_name FROM users WHERE id=$1 FOR UPDATE',[linkUserId]);if(!exists.rowCount)throw Error('Profil topilmadi.');user=exists.rows[0];await c.query('INSERT INTO identities(provider,subject,user_id,email) VALUES($1,$2,$3,$4)',[provider,subject,user.id,email]);}
 else {let existing=null;if(provider==='google'&&email){const r=await c.query("SELECT u.id,u.display_name FROM identities i JOIN users u ON u.id=i.user_id WHERE i.provider='google' AND lower(i.email)=lower($1) FOR UPDATE",[email]);if(r.rowCount)existing=r.rows[0];}
 user=existing;if(!user){const r=await c.query('INSERT INTO users(display_name) VALUES($1) RETURNING id,display_name',[name]);user=r.rows[0];}await c.query('INSERT INTO identities(provider,subject,user_id,email) VALUES($1,$2,$3,$4)',[provider,subject,user.id,email]);}
 if(!user.display_name&&name){await c.query('UPDATE users SET display_name=$1 WHERE id=$2',[name,user.id]);user.display_name=name;}await c.query('INSERT INTO progress(user_id) VALUES($1) ON CONFLICT DO NOTHING',[user.id]);await c.query('COMMIT');return user;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
function who(name,username){return String(name||username||'LinguaBook o‘quvchisi').replace(/[<>\u0000-\u001f]/g,'').slice(0,120);}
const dictionaryCache = new Map();
const dictionaryLimiter = rateLimit({windowMs:60*1000,limit:30,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Lug‘at qidiruvi limiti tugadi. Bir daqiqadan keyin qayta urinib ko‘ring.'}});
app.get('/api/dictionary/:word',dictionaryLimiter,auth,async(req,res)=>{
  const word=String(req.params.word||'').trim().toLowerCase();
  if(!/^[a-z][a-z'-]{0,58}[a-z]$/.test(word)&&!/^[a-z]$/.test(word))return res.status(400).json({error:'Bitta inglizcha so‘z kiriting.'});
  const cached=dictionaryCache.get(word);
  if(cached&&cached.expiresAt>Date.now())return res.json(cached.data);
  try{
    const upstream=await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(word),{headers:{accept:'application/json'},signal:AbortSignal.timeout(8000)});
    if(upstream.status===404)return res.status(404).json({error:'Bu so‘z lug‘atdan topilmadi. Imlo tekshirib ko‘ring.'});
    if(!upstream.ok)return res.status(502).json({error:'Lug‘at manbasi vaqtincha javob bermayapti.'});
    const entries=await upstream.json();
    const entry=Array.isArray(entries)?entries[0]:null;
    if(!entry)return res.status(404).json({error:'Bu so‘z uchun ma’no topilmadi.'});
    const data={
      word:String(entry.word||word).slice(0,60),
      phonetic:String(entry.phonetic||'').slice(0,80),
      phonetics:(Array.isArray(entry.phonetics)?entry.phonetics:[]).slice(0,8).map(p=>({text:String(p.text||'').slice(0,80),audio:String(p.audio||'')})).filter(p=>p.audio.startsWith('https://')),
      meanings:(Array.isArray(entry.meanings)?entry.meanings:[]).slice(0,8).map(m=>({
        partOfSpeech:String(m.partOfSpeech||'').slice(0,40),
        definitions:(Array.isArray(m.definitions)?m.definitions:[]).slice(0,4).map(d=>({
          definition:String(d.definition||'').slice(0,500),
          example:String(d.example||'').slice(0,300),
          synonyms:(Array.isArray(d.synonyms)?d.synonyms:[]).slice(0,8).map(x=>String(x).slice(0,60)),
          antonyms:(Array.isArray(d.antonyms)?d.antonyms:[]).slice(0,8).map(x=>String(x).slice(0,60))
        }))
      })).filter(m=>m.definitions.length)
    };
    dictionaryCache.set(word,{data,expiresAt:Date.now()+6*60*60*1000});
    if(dictionaryCache.size>300)dictionaryCache.delete(dictionaryCache.keys().next().value);
    res.set('Cache-Control','private, max-age=300').json(data);
  }catch(e){
    if(e.name==='TimeoutError')return res.status(504).json({error:'Lug‘at qidiruvi vaqti tugadi. Qayta urinib ko‘ring.'});
    res.status(502).json({error:'Lug‘at xizmatiga ulanib bo‘lmadi.'});
  }
});
const mediaLimiter=rateLimit({windowMs:60*1000,limit:20,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Media qidiruvi limiti tugadi. Birozdan keyin qayta urinib ko‘ring.'}});
function mediaQuery(value){const q=String(value||'').trim().replace(/\s+/g,' ');return q.length>=2&&q.length<=100?q:null;}
app.get('/api/media/youtube',mediaLimiter,auth,async(req,res)=>{
  const q=mediaQuery(req.query.q);
  if(!q)return res.status(400).json({error:'Kamida 2 ta belgi bilan mavzu kiriting.'});
  if(!process.env.YOUTUBE_API_KEY)return res.status(503).json({error:'YouTube qidiruvi hali yoqilmagan. Vercel’da YOUTUBE_API_KEY sozlang.'});
  try{
    const url=new URL('https://www.googleapis.com/youtube/v3/search');
    url.search=new URLSearchParams({part:'snippet',q:q+' English lesson',type:'video',maxResults:'8',relevanceLanguage:'en',safeSearch:'strict',videoEmbeddable:'true'}).toString();
    const upstream=await fetch(url,{headers:{'x-goog-api-key':process.env.YOUTUBE_API_KEY},signal:AbortSignal.timeout(9000)});
    const data=await upstream.json().catch(()=>null);
    if(!upstream.ok)return res.status(502).json({error:'YouTube qidiruvi hozir javob bermayapti.'});
    const items=(data?.items||[]).map(x=>({id:String(x.id?.videoId||''),title:String(x.snippet?.title||'').slice(0,180),description:String(x.snippet?.description||'').slice(0,400),channel:String(x.snippet?.channelTitle||'').slice(0,100),thumbnail:String(x.snippet?.thumbnails?.medium?.url||x.snippet?.thumbnails?.default?.url||''),url:'https://www.youtube.com/watch?v='+encodeURIComponent(String(x.id?.videoId||''))})).filter(x=>x.id);
    res.set('Cache-Control','private, max-age=300').json({items});
  }catch(e){res.status(e.name==='TimeoutError'?504:502).json({error:'YouTube qidiruvi vaqtincha ishlamayapti.'});}
});
let spotifyTokenCache={value:'',expiresAt:0};
async function spotifyToken(){
  if(spotifyTokenCache.value&&spotifyTokenCache.expiresAt>Date.now()+30000)return spotifyTokenCache.value;
  const id=process.env.SPOTIFY_CLIENT_ID,secret=process.env.SPOTIFY_CLIENT_SECRET;
  if(!id||!secret)return null;
  const basic=Buffer.from(id+':'+secret).toString('base64');
  const response=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{authorization:'Basic '+basic,'content-type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials',signal:AbortSignal.timeout(8000)});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data?.access_token)throw Error('Spotify token unavailable');
  spotifyTokenCache={value:data.access_token,expiresAt:Date.now()+Number(data.expires_in||3600)*1000};
  return spotifyTokenCache.value;
}
app.get('/api/media/music',mediaLimiter,auth,async(req,res)=>{
  const q=mediaQuery(req.query.q);
  if(!q)return res.status(400).json({error:'Kamida 2 ta belgi bilan qo‘shiq mavzusi kiriting.'});
  if(!process.env.SPOTIFY_CLIENT_ID||!process.env.SPOTIFY_CLIENT_SECRET)return res.status(503).json({error:'Musiqa qidiruvi hali yoqilmagan. Vercel’da Spotify Client ID va Secret sozlang.'});
  try{
    const token=await spotifyToken();
    const url=new URL('https://api.spotify.com/v1/search');
    url.search=new URLSearchParams({q:q,type:'track',limit:'8',market:'US'}).toString();
    const upstream=await fetch(url,{headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(9000)});
    const data=await upstream.json().catch(()=>null);
    if(!upstream.ok)return res.status(502).json({error:'Spotify qidiruvi hozir javob bermayapti.'});
    const items=(data?.tracks?.items||[]).map(x=>({id:String(x.id||''),title:String(x.name||'').slice(0,180),artists:(x.artists||[]).map(a=>String(a.name||'').slice(0,80)).join(', '),album:String(x.album?.name||'').slice(0,120),image:String(x.album?.images?.[1]?.url||x.album?.images?.[0]?.url||''),url:String(x.external_urls?.spotify||'')})).filter(x=>x.url);
    res.set('Cache-Control','private, max-age=300').json({items});
  }catch(e){res.status(e.name==='TimeoutError'?504:502).json({error:'Spotify qidiruvi vaqtincha ishlamayapti.'});}
});
app.get('/api/curriculum',(req,res)=>res.json({chapters:require('./curriculum.json')}));
app.get('/api/config',(req,res)=>res.json({googleClientId:process.env.GOOGLE_CLIENT_ID,telegramBotName:process.env.TELEGRAM_BOT_NAME||''}));
app.get('/api/health',async(req,res)=>{try{await pool.query('SELECT 1');res.json({ok:true});}catch{res.status(503).json({ok:false,error:'Xizmat vaqtincha ishlamayapti.'});}});
app.post('/api/auth/google',async(req,res,next)=>{try{const claims=await googleClaims(req.body?.credential);if(!await consumeOnce('google:'+claims.subject+':'+crypto.createHash('sha256').update(req.body.credential).digest('hex')))return res.status(401).json({error:'Google tasdiqlash qayta ishlatilgan.'});const u=await resolveUser('google',claims.subject,claims.email,claims.name,req.user?.id);signCookie(res,u);res.json({ok:true,user:u});}catch(e){res.status(401).json({error:'Google orqali kirish amalga oshmadi. Qayta urinib ko‘ring.'});}});
app.post('/api/auth/telegram/widget',async(req,res,next)=>{try{const p=await telegramWidget(req.body);if(!await consumeOnce('telegram:'+p.id+':'+p.auth_date+':'+p.hash))return res.status(401).json({error:'Telegram tasdiqlash qayta ishlatilgan.'});const u=await resolveUser('telegram',String(p.id),null,who([p.first_name,p.last_name].filter(Boolean).join(' '),p.username),req.user?.id);signCookie(res,u);res.json({ok:true,user:u});}catch(e){res.status(401).json({error:'Telegram orqali kirish amalga oshmadi. Qayta urinib ko‘ring.'});}});
app.post('/api/auth/telegram/miniapp',async(req,res,next)=>{try{const p=await telegramMini(req.body.initData);if(!await consumeOnce('telegram-mini:'+p.id+':'+p.auth_date+':'+p.hash))return res.status(401).json({error:'Telegram tasdiqlash qayta ishlatilgan.'});const u=await resolveUser('telegram',String(p.id),null,who([p.first_name,p.last_name].filter(Boolean).join(' '),p.username),req.user?.id);signCookie(res,u);res.json({ok:true,user:u});}catch(e){res.status(401).json({error:'Telegram orqali kirish amalga oshmadi. Qayta urinib ko‘ring.'});}});
app.post('/api/auth/link/google',auth,async(req,res)=>{try{const p=await googleClaims(req.body?.credential);if(!await consumeOnce('google-link:'+p.subject+':'+crypto.createHash('sha256').update(req.body.credential).digest('hex')))return res.status(401).json({error:'Google tasdiqlash ma’lumotidan qayta foydalanib bo‘lmaydi.'});await resolveUser('google',p.subject,p.email,p.name,req.user.id);res.json({ok:true});}catch(e){res.status(400).json({error:'Google akkauntni bog‘lab bo‘lmadi.'});}});
app.post('/api/auth/link/telegram/widget',auth,async(req,res)=>{try{const p=await telegramWidget(req.body);if(!await consumeOnce('telegram-link:'+p.id+':'+p.auth_date+':'+p.hash))return res.status(401).json({error:'Telegram tasdiqlash ma’lumotidan qayta foydalanib bo‘lmaydi.'});await resolveUser('telegram',String(p.id),null,who([p.first_name,p.last_name].filter(Boolean).join(' '),p.username),req.user.id);res.json({ok:true});}catch(e){res.status(400).json({error:'Telegram akkauntni bog‘lab bo‘lmadi.'});}});
app.post('/api/auth/link/telegram/miniapp',auth,async(req,res)=>{try{const p=await telegramMini(req.body?.initData);if(!await consumeOnce('telegram-mini-link:'+p.id+':'+p.auth_date+':'+p.hash))return res.status(401).json({error:'Telegram tasdiqlash ma’lumotidan qayta foydalanib bo‘lmaydi.'});await resolveUser('telegram',String(p.id),null,who([p.first_name,p.last_name].filter(Boolean).join(' '),p.username),req.user.id);res.json({ok:true});}catch(e){res.status(400).json({error:'Telegram akkauntni bog‘lab bo‘lmadi.'});}});
app.get('/api/auth/me',auth,(req,res)=>res.json({user:req.user}));
app.post('/api/auth/logout',(req,res)=>{clearCookie(res);res.json({ok:true});});
app.get('/api/me/account',auth,async(req,res,next)=>{try{const r=await pool.query("SELECT u.id,u.display_name,COALESCE((SELECT jsonb_agg(jsonb_build_object('provider',i.provider,'email',i.email) ORDER BY i.provider) FROM identities i WHERE i.user_id=u.id),'[]'::jsonb) AS identities FROM users u WHERE u.id=$1",[req.user.id]);if(!r.rowCount)return res.status(404).json({error:'Profil topilmadi.'});const u=r.rows[0];res.json({user:{id:u.id,displayName:u.display_name,identities:u.identities}});}catch(e){next(e);}});
app.patch('/api/me/account',auth,async(req,res,next)=>{try{const name=typeof req.body?.displayName==='string'?req.body.displayName.trim().replace(/\s+/g,' '):'';if(name.length<2||name.length>80||/[<>\u0000-\u001f]/.test(name))return res.status(400).json({error:'Ism 2–80 belgi bo‘lishi kerak.'});const r=await pool.query('UPDATE users SET display_name=$1 WHERE id=$2 RETURNING id,display_name',[name,req.user.id]);if(!r.rowCount)return res.status(404).json({error:'Profil topilmadi.'});res.json({ok:true,user:{id:r.rows[0].id,displayName:r.rows[0].display_name}});}catch(e){next(e);}});
app.get('/api/me/progress',auth,async(req,res,next)=>{try{const r=await pool.query('SELECT profile,lessons,completed,updated_at FROM progress WHERE user_id=$1',[req.user.id]);res.json(r.rows[0]||{profile:{},lessons:[],completed:[]});}catch(e){next(e);}});
app.put('/api/me/progress',auth,async(req,res,next)=>{try{const b=req.body||{};if(!b.profile||typeof b.profile!=='object'||!Array.isArray(b.lessons)||b.lessons.length>2000||!Array.isArray(b.completed)||b.completed.length>2000)return res.status(400).json({error:'O‘quv progressi noto‘g‘ri formatda.'});const level=String(b.profile.level||'A1');if(!['A1','A2','B1','B2','C1','C2'].includes(level))return res.status(400).json({error:'Daraja noto‘g‘ri.'});const profile={...b.profile,level};await pool.query('INSERT INTO progress(user_id,profile,lessons,completed,updated_at) VALUES($1,$2,$3,$4,now()) ON CONFLICT(user_id) DO UPDATE SET profile=EXCLUDED.profile,lessons=EXCLUDED.lessons,completed=EXCLUDED.completed,updated_at=now()',[req.user.id,JSON.stringify(profile),JSON.stringify(b.lessons),JSON.stringify(b.completed)]);res.json({ok:true});}catch(e){next(e);}});
app.post('/api/tutor',auth,async(req,res,next)=>{try{const message=typeof req.body?.message==='string'?req.body.message.trim():'';const level=String(req.body?.level||'A1');const history=Array.isArray(req.body?.history)?req.body.history.slice(-12):[];if(!message||message.length>4000||!['A1','A2','B1','B2','C1','C2'].includes(level))return res.status(400).json({error:'Xabar yoki daraja noto‘g‘ri.'});const safeHistory=history.filter(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string').map(x=>({role:x.role,content:x.content.slice(0,2000)}));if(!await enforceQuota(req.user.id))return res.status(429).json({error:'AI limiti tugadi: soatiga 10 ta, kuniga 30 ta so‘rov mumkin.'});const r=await fetch(`${process.env.AI_SERVICE_URL||'http://ai-python:8000'}/chat`,{method:'POST',headers:{'content-type':'application/json','x-internal-secret':process.env.INTERNAL_SERVICE_SECRET},body:JSON.stringify({message,level,history:safeHistory}),signal:AbortSignal.timeout(65000)});const data=await r.json().catch(()=>null);if(!r.ok||!data?.reply)return res.status(502).json({error:'AI javob bera olmadi. Qayta urinib ko‘ring.'});res.json({reply:String(data.reply).slice(0,12000)});}catch(e){if(e.name==='TimeoutError')return res.status(504).json({error:'AI javobi ko‘p vaqt oldi. Qayta urinib ko‘ring.'});next(e);}});
app.post('/api/voice',auth,async(req,res,next)=>{try{const text=typeof req.body?.text==='string'?req.body.text.trim():'';if(!text||text.length>3000)return res.status(400).json({error:'Ovoz uchun matn 3000 belgidan oshmasligi kerak.'});if(!await enforceQuota(req.user.id))return res.status(429).json({error:'AI limiti tugadi. Birozdan keyin qayta urinib ko‘ring.'});const r=await fetch(`${process.env.AI_SERVICE_URL||'http://ai-python:8000'}/speech`,{method:'POST',headers:{'content-type':'application/json','x-internal-secret':process.env.INTERNAL_SERVICE_SECRET},body:JSON.stringify({text}),signal:AbortSignal.timeout(65000)});const data=await r.json().catch(()=>null);if(!r.ok||!data?.audioBase64)return res.status(502).json({error:data?.detail||'Muhammad ovozi hozir ishlamayapti.'});res.json(data);}catch(e){if(e.name==='TimeoutError')return res.status(504).json({error:'Ovoz yaratish ko‘p vaqt oldi. Qayta urinib ko‘ring.'});next(e);}});
app.post('/api/admin/login',adminLimiter,(req,res)=>{const password=req.body?.password;if(!process.env.ADMIN_PASSWORD_HASH)return res.status(503).json({error:'Admin paroli serverda sozlanmagan.'});if(typeof password!=='string'||password.length>256||!verifyAdminPassword(password))return res.status(401).json({error:'Admin paroli noto‘g‘ri.'});setAdminCookie(res);res.json({ok:true});});
app.get('/api/admin/session',adminAuth,(req,res)=>res.json({ok:true}));
app.get('/api/admin/ai-status',adminAuth,async(req,res)=>{try{const base=process.env.AI_SERVICE_URL||'http://ai-python:8000';const upstream=await fetch(new URL('/health',base),{signal:AbortSignal.timeout(5000)});const status=await upstream.json().catch(()=>({}));if(!upstream.ok)return res.status(503).json({available:false,configured:false,error:'AI server holati olinmadi.'});res.set('Cache-Control','no-store').json({available:true,configured:status.configured===true,provider:'Gemini'});}catch{res.status(503).json({available:false,configured:false,error:'AI serveriga ulanib bo‘lmadi.'});}});
app.post('/api/admin/logout',adminAuth,(req,res)=>{clearAdminCookie(res);res.json({ok:true});});
app.get('/api/admin/stats',adminAuth,async(req,res,next)=>{try{const r=await pool.query(`SELECT (SELECT count(*)::int FROM users) AS users,(SELECT count(*)::int FROM identities) AS identities,(SELECT count(*)::int FROM progress) AS profiles,(SELECT COALESCE(sum(jsonb_array_length(completed)),0)::int FROM progress) AS completed,(SELECT COALESCE(sum(jsonb_array_length(lessons)),0)::int FROM progress) AS saved_lessons`);res.json(r.rows[0]);}catch(e){next(e);}});
app.get('/api/admin/users',adminAuth,async(req,res,next)=>{try{const r=await pool.query(`SELECT u.id,u.display_name,u.created_at,COALESCE((SELECT jsonb_agg(jsonb_build_object('provider',i.provider,'email',i.email)) FROM identities i WHERE i.user_id=u.id),'[]'::jsonb) AS identities,COALESCE(jsonb_array_length(p.lessons),0)::int AS saved_lessons,COALESCE(jsonb_array_length(p.completed),0)::int AS completed FROM users u LEFT JOIN progress p ON p.user_id=u.id ORDER BY u.created_at DESC LIMIT 100`);res.json({users:r.rows});}catch(e){next(e);}});
async function enforceQuota(userId){const c=await pool.connect();try{await c.query('BEGIN');const hour=new Date();hour.setUTCMinutes(0,0,0);const day=new Date();day.setUTCHours(0,0,0,0);const h='h:'+hour.toISOString(),d='d:'+day.toISOString();const hr=await c.query('INSERT INTO ai_usage(user_id,bucket,amount) VALUES($1,$2,1) ON CONFLICT(user_id,bucket) DO UPDATE SET amount=ai_usage.amount+1 RETURNING amount',[userId,h]);if(hr.rows[0].amount>10){await c.query('ROLLBACK');return false;}const dr=await c.query('INSERT INTO ai_usage(user_id,bucket,amount) VALUES($1,$2,1) ON CONFLICT(user_id,bucket) DO UPDATE SET amount=ai_usage.amount+1 RETURNING amount',[userId,d]);if(dr.rows[0].amount>30){await c.query('ROLLBACK');return false;}await c.query('COMMIT');return true;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}
app.post('/api/lesson',auth,async(req,res,next)=>{try{const title=String(req.body?.title||'').trim();const level=String(req.body?.level||'A1');if(!title||title.length>200)return res.status(400).json({error:'Mavzuni kiriting (200 belgigacha).'});if(!['A1','A2','B1','B2','C1','C2'].includes(level))return res.status(400).json({error:'CEFR darajasi noto‘g‘ri.'});if(!await enforceQuota(req.user.id))return res.status(429).json({error:'AI dars limiti tugadi: soatiga 10 ta, kuniga 30 ta dars mumkin.'});const r=await fetch(`${process.env.AI_SERVICE_URL||'http://ai-python:8000'}/generate`,{method:'POST',headers:{'content-type':'application/json','x-internal-secret':process.env.INTERNAL_SERVICE_SECRET},body:JSON.stringify({title,level,field:String(req.body?.field||'daily-life').slice(0,60),weaknesses:Array.isArray(req.body?.weaknesses)?req.body.weaknesses.slice(0,5):[]}),signal:AbortSignal.timeout(90000)});const data=await r.json().catch(()=>null);if(!r.ok||!data)return res.status(502).json({error:'Darsni hozir yaratib bo‘lmadi. Qayta urinib ko‘ring.'});res.json(data);}catch(e){if(e.name==='TimeoutError')return res.status(504).json({error:'Dars yaratish ko‘p vaqt oldi. Qayta urinib ko‘ring.'});next(e);}});
app.use(express.static(path.join(__dirname,'..','frontend'),{index:'index.html',fallthrough:true,maxAge:process.env.NODE_ENV==='production'?'1h':0}));
app.use((req,res)=>res.status(404).json({error:'Sahifa topilmadi.'}));
app.use((err,req,res,next)=>{console.error('request failed',req.method,req.path,err?.code||err?.name||'unknown');if(res.headersSent)return next(err);res.status(500).json({error:'Serverda vaqtinchalik xatolik yuz berdi.'});});
const port=Number(process.env.PORT||3000);
initDb().then(()=>app.listen(port,'0.0.0.0',()=>console.log(`LinguaBook gateway listening on ${port}`))).catch(e=>{console.error('Database startup failed:',e.message);process.exit(1);});
