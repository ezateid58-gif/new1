# رفوف

مكتبة عربية لعرض الكتب وقراءتها أونلاين، مع البحث والتصنيفات والمفضلة وتقدم القراءة والحسابات ونموذج تواصل.

## تشغيل نسخة Flask المحلية

يتطلب Python 3.10 أو أحدث:

```powershell
python -m pip install -r requirements.txt
python server.py
```

افتح `http://127.0.0.1:4173`. هذا الخادم المحلي يستخدم SQLite في `rafoof.db`، ولا يعتمد عليه النشر العام.

## استضافة مجانية على Cloudflare

يستخدم النشر Cloudflare Pages للواجهة، Pages Functions للـAPI، وD1 لقاعدة البيانات. حدود الخطة المجانية الحالية تشمل 100,000 طلب Workers يوميًا، وحتى 10 قواعد D1، مع حدود يومية لعمليات القراءة والكتابة؛ تجاوز الحدود قد يوقف بعض الطلبات حتى إعادة الضبط أو يتطلب تغيير الخطة. راجعي [حدود Workers والأسعار](https://developers.cloudflare.com/workers/platform/pricing/) و[أسعار D1](https://developers.cloudflare.com/d1/platform/pricing/) قبل الإطلاق.

1. ثبّتي Node.js، ثم من مجلد المشروع سجّلي الدخول وأنشئي مشروع Pages وقاعدة D1:

   ```powershell
   npx wrangler@latest login
   npx wrangler@latest pages project create rafoof
   npx wrangler@latest d1 create rafoof-db
   ```

2. انسخي `database_id` الذي يظهر من أمر D1 إلى `database_id` في `wrangler.toml` بدل `REPLACE_WITH_D1_DATABASE_ID`.
3. طبّقي مخطط القاعدة ثم انشري الواجهة والوظائف:

   ```powershell
   npx wrangler@latest d1 migrations apply rafoof-db --remote
   npx wrangler@latest pages deploy public --project-name=rafoof
   ```

   نشر Pages يحتاج ربط المشروع بحساب Cloudflare، ويمكن ربط مستودع Git لاحقًا للنشر التلقائي.

### تأكيد البريد

تأكيد البريد يستخدم Resend عبر API، وليس اتصال SMTP مباشرًا من Worker. أنشئي مفتاح API ومرسِلًا موثّقًا لدى مزوّد البريد، ثم أضيفي `RESEND_API_KEY` كـSecret و`EMAIL_FROM` كمتغير بيئة في إعدادات Pages الخاصة بمشروع `rafoof`. لا تضعي المفتاح في الملفات أو Git. قبل إعداد هذين المتغيرين، التسجيل يعرض رسالة واضحة بأن خدمة البريد غير مهيأة.

### رسائل التواصل

تُخزَّن الرسائل في جدول `contact_messages` داخل D1. لعرضها استخدمي لوحة Cloudflare أو أمر D1 بعد تسجيل الدخول:

```powershell
npx wrangler@latest d1 execute rafoof-db --remote --command "SELECT id, name, email, topic, message, submitted_at FROM contact_messages ORDER BY id DESC"
```

قاعدة D1 المنشأة بهذه الخطوات جديدة؛ حسابات المستخدمين والمفضلة وتقدم القراءة القديمة في Netlify لا تنتقل تلقائيًا. يلزم تصدير البيانات من القاعدة القديمة واستيرادها إذا كان فيها بيانات تريدين الاحتفاظ بها.

بعد إنشاء المشروع وتحديد عنوانه النهائي، أضيفي رابط `canonical` وخريطة الموقع بالعنوان الفعلي قبل إرسال الموقع لمحركات البحث.

## الأمان

كلمات المرور تُخزَّن بتجزئة PBKDF2، والجلسات برموز عشوائية محفوظة كتجزئة، وطلبات التعديل تتحقق من المصدر. ملفات `public/_headers` تضيف ترويسات أمان وسياسة محتوى. خزّني أسرار البريد في إعدادات Cloudflare فقط.
