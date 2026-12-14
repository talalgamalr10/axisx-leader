# تشغيل مساعد القيادة AXIS-X

كل الخدمات مجانية. هتاخد حوالي 20 دقيقة.

## 1) قاعدة البيانات (Supabase)
1. اعمل مشروع جديد على supabase.com.
2. SQL Editor ← الصق `supabase/schema.sql` ← Run.
3. بعده الصق `supabase/seed.sql` ← Run (ده بيانات أوبسيدين: 4 أقسام و11 عضو).
4. Project Settings ← API: انسخ `Project URL` و `service_role key`.

## 2) Groq (العقل)
1. console.groq.com ← API Keys ← Create.
2. انسخ المفتاح.

## 3) بوت تليجرام
1. في تليجرام كلّم @BotFather ← `/newbot` ← اختار اسم.
2. انسخ التوكن.

## 4) الرفع (Vercel)
1. ارفع الفولدر ده على GitHub (ريبو خاص).
2. vercel.com ← Add New Project ← اختار الريبو.
3. Environment Variables (من `.env.example`):

| المتغير | قيمته |
|---|---|
| APP_PASSWORD | كلمة سر الموقع |
| VAULT_CODE | رمز الخزنة (غير كلمة السر) |
| SESSION_SECRET | أي 40 حرف عشوائي |
| SUPABASE_URL | من خطوة 1 |
| SUPABASE_SERVICE_ROLE_KEY | من خطوة 1 |
| GROQ_API_KEY | من خطوة 2 |
| GROQ_MODEL | `openai/gpt-oss-120b` (تقدر تغيره) |
| TELEGRAM_BOT_TOKEN | من خطوة 3 |
| TELEGRAM_WEBHOOK_SECRET | أي كلمة عشوائية (حروف وأرقام بس) |
| TELEGRAM_OWNER_ID | سيبه فاضي دلوقتي |
| CRON_SECRET | أي كلمة عشوائية |

4. Deploy.

## 5) ربط البوت بالموقع
افتح الرابط ده في المتصفح بعد ما تبدل القيم:
```
https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<موقعك>.vercel.app/api/telegram&secret_token=<TELEGRAM_WEBHOOK_SECRET>
```
بعدها ابعت `/start` للبوت. هيرد برقمك. حطه في `TELEGRAM_OWNER_ID` في Vercel واعمل Redeploy.
من اللحظة دي البوت بيرد عليك إنت بس.

## إزاي بيشتغل التسجيل
1. تبعت أي حاجة (كتابة أو فويس) للبوت أو من زرار + في الموقع.
2. بيقرا صفحة **الإرشاد**، يفهم، ويرجع للإرشاد يراجع نفسه.
3. يقولك: فهمت كذا · هسجلها كده · مش متأكد من كذا.
4. إنت: ✓ سجّل · ✎ صحّح · ✕ إلغاء. مفيش حاجة بتتسجل من غير موافقتك.
5. التصحيح بيتحفظ في الإرشاد وبيتقري مع كل رسالة بعد كده.

## ملاحظات
- كل رسالة بتاخد طلبين من Groq (فهم + مراجعة). الحد المجاني يكفي استخدامك اليومي بزيادة. لو الحد خلص، بيكمل بالفهم الأول ويقولك إن المراجعة متعملتش.
- ملخص الصبح بيوصلك 7 الصبح بتوقيت مصر.
- شاشة العرض: افتح `/present` على جهاز البروجكتر، وتحكم من تاب "العرض" في غرفة الاجتماع. دبل كليك = شاشة كاملة.
