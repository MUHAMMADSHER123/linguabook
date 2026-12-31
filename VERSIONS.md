# LinguaBook — GitHub versiyalari

Har bir versiya alohida branch’da saqlanadi. Hozircha hech biri main branch’ga birlashtirilmagan; production sayt o‘zgarmaydi.

| Versiya | Branch | Tarkib |
|---|---|---|
| V1 — Dictionary | [v1-dictionary](https://github.com/MUHAMMADSHER123/linguabook/tree/v1-dictionary) | Inglizcha lug‘at, talaffuz audiosi, sinonim/antonim, AI o‘zbekcha izoh va saqlangan so‘zlar. |
| V2 — Media Learning | [v2-media-learning](https://github.com/MUHAMMADSHER123/linguabook/tree/v2-media-learning) | V1 + mavzuga mos YouTube video va Spotify musiqa qidiruvi. |
| V3 — Smart Review | [v3-smart-review](https://github.com/MUHAMMADSHER123/linguabook/tree/v3-smart-review) | V2 + so‘zlarni 1/3/7/14/30 kunlik interval bilan takrorlash. |

## Avvaldan mavjud funksiyalar
- Bosh sahifa, A1–C2 darslar va kurs dasturi.
- Darslar kutubxonasi, tutor/AI suhbat, ovozli funksiya va progress.
- Google va Telegram orqali kirish, profil, admin panel.
- PWA o‘rnatish va mobil interfeys.
- V1–V3 shu mavjud qismlarni o‘chirib tashlamaydi; ular ustiga yangi bo‘limlar qo‘shadi.

## Muhim
- main — mavjud asosiy kod, o‘zgartirilmagan.
- feature/vocabulary-dictionary — V1 uchun ishlab chiqish branch’i.
- v1-dictionary, v2-media-learning, v3-smart-review — versiyalarni ko‘rish va solishtirish branch’lari.
- V2/V3 media qidiruvi uchun Vercel gateway project’da YOUTUBE_API_KEY, SPOTIFY_CLIENT_ID va SPOTIFY_CLIENT_SECRET server environment variables sifatida kiritilishi kerak. Yo‘riqnoma: [MEDIA_SETUP.md](https://github.com/MUHAMMADSHER123/linguabook/blob/v3-smart-review/MEDIA_SETUP.md).
- Branch’larni production’ga chiqarishdan oldin Preview deploy va login bilan sinovdan o‘tkazish kerak.