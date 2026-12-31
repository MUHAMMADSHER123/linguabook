# Media qidiruvini yoqish (V2/V3)

Media sahifasi backend orqali rasmiy YouTube Data API v3 va Spotify Web API’ga murojaat qiladi. Maxfiy kalitlar faqat Node gateway serverida turadi; frontend yoki GitHub’ga yozilmaydi.

## YouTube
1. Google Cloud Console’da loyiha yarating.
2. YouTube Data API v3 xizmatini yoqing.
3. API key yarating va YouTube Data API v3 bilan cheklang.
4. Vercel gateway project → Settings → Environment Variables bo‘limiga YOUTUBE_API_KEY nomi bilan qo‘shing.
5. Production va kerak bo‘lsa Preview muhitini tanlab, qayta deploy qiling.

Endpoint: GET /api/media/youtube?q=A2%20restaurant%20English

## Spotify
1. Spotify Developer Dashboard’da Developer app yarating.
2. Client ID va Client Secret oling.
3. Vercel gateway project’ga SPOTIFY_CLIENT_ID va SPOTIFY_CLIENT_SECRET nomlari bilan qo‘shing.
4. Production/Preview muhitini tanlab, qayta deploy qiling.

Endpoint: GET /api/media/music?q=easy%20English%20songs

Server Client Credentials flow orqali token oladi va tokenni xotirada keshlaydi. Foydalanuvchi trekni Spotify’da ochadi; ilova audio faylni yuklab olmaydi yoki mualliflik huquqi bilan himoyalangan matnlarni ko‘rsatmaydi.

## Xavfsizlik va cheklovlar
- Ikkala endpoint ham foydalanuvchi sessiyasini talab qiladi.
- Qidiruv 20 so‘rov/minut bilan cheklangan.
- Qidiruv matni 2–100 belgidan iborat bo‘lishi kerak.
- Kalitlarni frontend/, .env.example, README yoki GitHub commit’lariga joylamang.
- API kaliti sozlanmagan bo‘lsa endpoint sozlash xabarini qaytaradi; tashqi xizmat hali ulanmagan bo‘ladi.