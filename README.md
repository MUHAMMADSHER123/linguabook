# LinguaBook

Ingliz tilini Pre-A1 dan C2 gacha o‘rganish uchun PWA.

## Tuzilishi

- `frontend/` — foydalanuvchi ilovasi va admin panel
- `gateway-node/` — API, autentifikatsiya va ma’lumotlar bazasi bilan aloqa
- `ai-python/` — AI xizmatlari
- `docker-compose.yml` — lokal servislarni birgalikda ishga tushirish

## Ishga tushirish

Talablar: Docker Engine va Docker Compose v2.

1. Muhit faylini yarating:

```sh
cp .env.example .env
```

2. `.env` ichidagi majburiy qiymatlarni to‘ldiring: `DATABASE_URL`, `JWT_SECRET`, `INTERNAL_SERVICE_SECRET`, `GEMINI_API_KEY`, `APP_ORIGIN`, Google va Telegram sozlamalari, hamda `ADMIN_PASSWORD_HASH`. Maxfiy qiymatlarni kodga yoki repozitoriyga yozmang.

3. Servislarni ishga tushiring:

```sh
docker compose up -d --build
docker compose ps
curl http://localhost:3000/api/health
```

4. Ilovani brauzerda oching: `http://localhost:3000`. Admin sahifasi: `/admin/`.

## Tekshirish

```sh
node --check gateway-node/server.js
python -m compileall -q ai-python
``

Tashqi login va AI imkoniyatlari ishlashi uchun tegishli hisoblar va server muhit o‘zgaruvchilari sozlangan bo‘lishi kerak.
