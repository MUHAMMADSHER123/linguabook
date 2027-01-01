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

2. `.env` ichidagi majburiy qiymatlarni to‘ldiring. Maxfiy qiymatlarni kodga yoki repozitoriyga yozmang.
3. Servislarni ishga tushiring:

```sh
docker compose up -d --build
docker compose ps
curl http://localhost:3000/api/health
```

4. Ilovani brauzerda oching: `http://localhost:3000`. Admin sahifasi: `/admin/`.

## Deploy va integratsiyalar

- [Netlify frontend va backend joylash bo‘yicha qo‘llanma](NETLIFY_DEPLOY.md)
- [YouTube va Spotify media sozlamalari](MEDIA_SETUP.md)
- [LinguaBook versiyalari va mavjud modullar](VERSIONS.md)

AI kalitlari frontend yoki brauzer xotirasida saqlanmaydi. Gemini kaliti faqat Python AI serverining `GEMINI_API_KEY` muhit sozlamasida turadi. Admin panel AI serverining holatini tekshiradi, maxfiy kalitni ko‘rsatmaydi.

Tashqi login va AI imkoniyatlari ishlashi uchun tegishli hisoblar va server muhit o‘zgaruvchilari sozlangan bo‘lishi kerak. Deploy’dan keyin `/api/health`, login, tutor, dars yaratish, lug‘at, progress va `/admin/` ni tekshiring.
