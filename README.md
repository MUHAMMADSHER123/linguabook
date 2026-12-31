# LinguaBook A1–C2 — o‘rnatish qo‘llanmasi

Loyihada uchta qism bor: `frontend/` PWA ilovasi, `gateway-node/` Node.js serveri, `ai-python/` FastAPI va Gemini xizmati. PostgreSQL foydalanuvchi profili va o‘quv jarayonini saqlaydi. Docker Compose uchala server qismini birgalikda ishga tushiradi.

Bu manba kodi va sozlama fayllari. Ilova hali internetga joylanmagan. Hosting, Google, Telegram va Gemini hisoblaridagi sozlamalarni siz kiritishingiz kerak. Arxivda haqiqiy kalitlar yo‘q.

## Sozlash

Serverda Docker Engine va Docker Compose v2 o‘rnating. So‘ng:

```sh
cp .env.example .env
openssl rand -hex 32   # JWT_SECRET qiymati
openssl rand -hex 32   # INTERNAL_SERVICE_SECRET qiymati
openssl rand -hex 24   # POSTGRES_PASSWORD qiymati
```

Har bir buyruq yangi tasodifiy qiymat chiqaradi. Qiymatlarni .env fayliga yozing. .env faylini Git'ga qo'shmang.

Admin parolini `.env` ga ochiq matnda yoki kod ichida yozmang. Saltli scrypt hash chiqarish uchun terminalda parolni maxfiy kiritiladi:

```sh
read -s -p "Admin paroli: " ADMIN_PASSWORD; echo
ADMIN_PASSWORD_HASH="$(printf '%s' "$ADMIN_PASSWORD" | node gateway-node/hash-admin-password.js)"
unset ADMIN_PASSWORD
sed -i "s|^ADMIN_PASSWORD_HASH=.*|ADMIN_PASSWORD_HASH=$ADMIN_PASSWORD_HASH|" .env
unset ADMIN_PASSWORD_HASH
```

Skript kamida 12 belgili parolni tekshiradi va faqat saltli hash chiqaradi. Admin sahifasi: `https://SIZNING-DOMENINGIZ/admin/`. Siz bergan parolni ochiq manba kodi yoki ZIP ichiga joylamadim; uni yuqoridagi buyruqda serveringizda maxfiy kiritib, `.env` ga hashini yozing.

Google Cloud Console'da OAuth Web Application yarating. Authorized JavaScript origins bo'limiga APP_ORIGIN domenini qo'shing. Client ID ni GOOGLE_CLIENT_ID ga qo'ying. Google client secret ishlatilmaydi; server ID tokenni tekshiradi.

BotFather orqali Telegram bot oching. Tokenni TELEGRAM_BOT_TOKEN ga, @ belgisiz bot nomini TELEGRAM_BOT_NAME ga yozing. BotFather sozlamalarida APP_ORIGIN domenini kiriting.

Google AI Studio'dan Gemini API kalitini olib GEMINI_API_KEY ga yozing. Maxfiy qiymatlar faqat serverda turadi. Kalitlarni frontend kodiga kiritmang.

## Ishga tushirish

Production domenini .env ichidagi APP_ORIGIN ga yozing. HTTPS uchun COOKIE_SECURE=true bo'lsin. Local sinovda APP_ORIGIN=http://localhost:3000 va COOKIE_SECURE=false ishlatish mumkin.

```sh
docker compose up -d --build
docker compose ps
curl http://localhost:3000/api/health
```

FastAPI porti hostga ochilmagan. Express gateway va AI xizmati yopiq Docker tarmog'ida ulanadi. AI xizmati Gemini ga chiqish uchun alohida egress tarmog'idan foydalanadi.

## Vercel’da backend’ni joylash

`linguabook.pages.dev` Cloudflare Pages frontend manzili bo‘lib qoladi. Uni Vercel’da custom domain sifatida kiritmang. Backend’ni GitHub’dagi shu repository’dan ikkita alohida Vercel project qilib deploy qiling; har ikkisida ham repository `MUHAMMADSHER123/linguabook` bo‘ladi.

1. Avval `ai-python` root directory bilan Vercel project yarating. Framework’ni FastAPI/Python deb tanlang. Production environment’da `GEMINI_API_KEY` va gateway bilan bir xil tasodifiy `INTERNAL_SERVICE_SECRET` qiymatini kiriting; `GEMINI_MODEL` ixtiyoriy.
2. Keyin `gateway-node` root directory bilan ikkinchi Vercel project yarating. Express/Node project bo‘lib aniqlanishi kerak. Environment variables: Neon’dan olingan `DATABASE_URL`, kuchli tasodifiy `JWT_SECRET`, AI project’dagi aynan o‘sha `INTERNAL_SERVICE_SECRET`, AI project’ning HTTPS bazaviy URL’i `AI_SERVICE_URL`, `APP_ORIGIN=https://linguabook.pages.dev`, `COOKIE_SECURE=true`, `PGSSL=true`, `GOOGLE_CLIENT_ID`, `TELEGRAM_BOT_TOKEN`, va alohida admin parolining saltli scrypt `ADMIN_PASSWORD_HASH` qiymati.
3. Vercel’dagi AI project deploy URL’i tayyor bo‘lgach, uni gateway project’ning `AI_SERVICE_URL` qiymatiga qo‘ying. Gateway deploy bo‘lgach, uning HTTPS origin’ini Cloudflare Pages project’ning `API_ORIGIN` environment variable’iga kiriting. Masalan: `https://linguabook-api.vercel.app` — Vercel loyiha nomi boshqacha bo‘lsa, o‘z URL’ingizdan foydalaning.
4. Har bir environment variable’ni Vercel dashboard’dagi **Settings → Environment Variables** bo‘limida Production uchun saqlang va project’ni qayta deploy qiling. Maxfiy kalitlarni GitHub, frontend, README yoki URL query’ga yozmang.

Vercel’ni repository’ning root papkasidan emas, har bir project uchun ko‘rsatilgan `ai-python` yoki `gateway-node` papkasidan deploy qiling. `gateway-node/curriculum.json` Vercel root-directory build uchun kurs ma’lumotining nusxasidir; uni frontend’dagi curriculum bilan bir xil saqlang. Vercel Hobby bepul tarifida xizmat cheklovlari bor; bu sozlama sinov va kichik loyiha uchun mo‘ljallangan.

## Cloudflare Pages’da frontend va API’ni ulash

Cloudflare Pages statik PWA va Functions proxy’ni ishga tushiradi. Docker Compose, PostgreSQL yoki FastAPI’ni Pages’ning o‘zi ishga tushirmaydi. Yuqoridagi usulda FastAPI va Node gateway alohida Vercel project’lariga, PostgreSQL esa Neon’ga joylanadi.

Pages loyihasida Git repository’ni ulang va quyidagicha sozlang:

- Root directory: `frontend`
- Build command: bo‘sh (statik fayllar uchun build talab qilinmaydi)
- Build output directory: `.`
- `API_ORIGIN` production environment variable: Vercel gateway’ning faqat origin’i, masalan `https://linguabook-api.vercel.app` (yo‘l yoki `/api` qo‘shmang)

`frontend/functions/api/[[path]].js` Pages Function’i `/api/*` so‘rovlarini shu backend origin’iga uzatadi; shuning uchun brauzer API bilan Pages domenining o‘zida gaplashadi, auth cookie’lari esa frontend origin’ida qoladi. `API_ORIGIN` o‘zgartirilgach Pages’ni qayta deploy qiling.

Vercel gateway project’da `APP_ORIGIN` ni foydalanuvchilar ochadigan Pages manziliga (masalan, `https://linguabook.pages.dev`) teng qiling. Google OAuth JavaScript origin’i va Telegram bot domeni sozlamalarida ham aynan shu frontend origin ishlatiladi. `API_ORIGIN` ko‘rsatilmaguncha Pages Function API uchun 503 javob beradi.

Pages deploy’i backend’ni o‘zi yaratmaydi. Database, Gemini kaliti, Google Client ID, Telegram bot tokeni va admin hash’i Vercel project’larda alohida sozlanadi. Deploy’dan keyin `/api/health`, login, tutor va `/admin/` ni sinang.

## Qo'shilgan xavfsizlik va imkoniyatlar

- Google va Telegram orqali kirish. Telegram Mini App'da initData bilan avtomatik kirish; oddiy brauzerda Telegram Login Widget.
- Google ID token tasdiqlanadi. Telegram HMAC imzosi, auth_date va takroriy login tekshiriladi.
- JWT HttpOnly, Secure, SameSite=Strict cookie'da saqlanadi, localStorage'da saqlanmaydi.
- A1-C2 kurs, 12 savolli placement testi, profil va o'quv progressi PostgreSQL'da saqlanadi.
- Lug‘at ekrani: autentifikatsiyalangan `/api/dictionary/:word` endpointi Free Dictionary API’dan inglizcha ta’rif, so‘z turkumi, talaffuz audiosi, sinonim va antonimlarni olib keladi; natijalar serverda 6 soat keshlanadi, qidiruv tezligi cheklanadi, saqlangan so‘zlar foydalanuvchi qurilmasi/Telegram CloudStorage’da saqlanadi. Tugma orqali mavjud AI tutor API o‘zbekcha tarjima, CEFR taxmini va tanlangan kasbiy yo‘nalishga mos misol/collocation beradi (umumiy AI limitiga kiradi).
- Foydalanuvchi AI tutor chatida ingliz tili bo‘yicha turli topshiriq beradi: qoida so‘rash, dars yaratish, tarjima, test, matn tuzatish yoki dialog mashqi. Javob A1–C2 darajasiga moslanadi.
- Placement testi darajani aniqlaydi; bu AI dars yaratishdan alohida imkoniyat.
- AI darsi va tutor chat faqat tizimga kirgan o‘quvchiga ochiq. Umumiy limit: bir soatda 10 ta, bir kunda 30 ta AI so‘rovi.
- Admin paneli `/admin/` da: saltli hash bilan himoyalangan login, umumiy statistika va oxirgi 100 foydalanuvchi. Admin sessiyasi HttpOnly cookie’da 4 soat saqlanadi; login urinishlari cheklangan.
- FastAPI faqat Node gateway'dan maxsus ichki kalitli so'rov qabul qiladi. Pydantic mavzu, tutor xabari, tarix va darajani tekshiradi.
- CORS faqat APP_ORIGIN uchun. Helmet himoya sarlavhalarini qo'yadi. Service worker API so'rovlarini keshlamaydi.

Google va Telegram hisoblari avtomatik email bo'yicha qo'shilmaydi. Kirgandan keyin Sozlamalar oynasidagi bog'lash tugmasi bilan ikkinchi hisobni tasdiqlang; shunda ikkisi bir profil va progressdan foydalanadi.

## Kodni tekshirish

```sh
cd gateway-node
npm ci
npm run check
cd ../
python -m pip install -r ai-python/requirements.txt
python -m py_compile ai-python/main.py
```

Bu muhitda Docker yo‘q, shu sabab Compose servislarini ishga tushirib tekshira olmayman. Node.js sintaksisi va FastAPI health/auth/CEFR tekshiruvlarini bajaring; Google, Telegram va Gemini’ni o‘z kalitlaringiz bilan serverda sinang.

## Vercel frontend (V3)

Vercel frontend preview uchun Git repository root directory `frontend` bo‘lishi kerak. Build command talab qilinmaydi; statik fayllar to‘g‘ridan-to‘g‘ri chiqariladi. `frontend/api/[...path].js` Vercel serverless proxy bo‘lib, `/api/*` so‘rovlarini `API_ORIGIN` HTTPS gateway origin’iga uzatadi.

Vercel frontend project Environment Variables:
- `API_ORIGIN`: Node gateway’ning HTTPS origin’i (masalan, `https://linguabook-api.example.com`, oxirida `/api` bo‘lmasin).
- `APP_ORIGIN`: foydalanuvchi ochadigan frontend origin’i; gateway’dagi `APP_ORIGIN` bilan mos bo‘lishi kerak.

Bu frontend deploy’i o‘z-o‘zidan Node gateway, PostgreSQL yoki Python AI xizmatini yaratmaydi. Login, admin, AI tutor, dars yaratish, ovoz va progress ishlashi uchun backend xizmatlari va ularning server secrets alohida sozlangan bo‘lishi shart. Preview’da API_ORIGIN sozlanmagan bo‘lsa, API 503 qaytaradi; maxfiy kalitlarni frontend yoki GitHub’ga joylamang.

## Admin panel AI kalitlari (Gemini + Groq)

`/admin/` sahifasida admin tizimiga kirgach **AI API sozlamalari** bo‘limidan Gemini va Groq API kalitlarini kiritish mumkin. Asosiy provayder ishlamasa, ikkinchi sozlangan provayder avtomatik sinab ko‘riladi. Ushbu rejimda kalitlar serverga yuborilmaydi: ular faqat shu brauzer qurilmasidagi `localStorage` da saqlanadi va AI so‘rovlari to‘g‘ridan-to‘g‘ri provayder API’lariga yuboriladi. Bu qulay, ammo brauzerda saqlangan kalitlar shu qurilmadagi zararli kengaytma yoki XSS’dan to‘liq himoyalanmaydi. Ommaviy foydalanish uchun server tomondan maxfiy saqlash tavsiya etiladi. Kalitlarni hech qachon GitHub’ga commit qilmang.
