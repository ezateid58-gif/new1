# بسملة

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
3. طبّقي مخططات القاعدة ثم انشري الواجهة والوظائف:

   ```powershell
   npx wrangler@latest d1 migrations apply rafoof-db --remote
   npx wrangler@latest pages deploy public --project-name=rafoof
   ```

   بعد كل تحديث يضيف ملفًا جديدًا إلى `migrations/`، طبّقيه على D1 مرة واحدة قبل استخدام الميزة. نشر Pages يحتاج ربط المشروع بحساب Cloudflare، ويمكن ربط مستودع Git للنشر التلقائي.

### استعادة كلمة المرور والبريد

التسجيل يعمل دون تأكيد البريد افتراضيًا. بعد إعداد Resend ونطاق إرسال موثّق، يمكنك تفعيل التأكيد بإضافة `REQUIRE_EMAIL_VERIFICATION=true` كمتغير نصي في Cloudflare Pages. استعادة كلمة المرور تحتاج Resend:

1. أضيفي نطاقًا تملكينه إلى Resend، وانسخي سجلات DNS التي يعرضها إلى مزوّد DNS، ثم انتظري حالة `Verified`.
2. أنشئي مفتاح إرسال في Resend.
3. من Cloudflare Pages → `rafoof` → Settings → Variables and Secrets، أضيفي `RESEND_API_KEY` كـSecret، و`EMAIL_FROM` كعنوان من النطاق الموثّق، مثل `noreply@example.com`.
4. أضيفي `PUBLIC_SITE_URL` كعنوان الموقع الذي يجب أن يظهر في رابط الاستعادة، مثل `https://rafoof.example.com` بعد ربط النطاق، أو `https://rafoof-1zj.pages.dev` حاليًا.
5. أعيدي نشر Pages. روابط الاستعادة أحادية الاستخدام، تنتهي بعد 30 دقيقة، وتسجيل الخروج من الجلسات يحدث بعد تغيير كلمة المرور.

لا تضعي المفتاح في الملفات أو Git. بدون إعداد البريد، طلب الاستعادة يعرض رسالة إعداد واضحة؛ لا يمكن إرسال رابط الاستعادة فعليًا.

### لوحة الإدارة والكتب ورسائل التواصل

تحتاج لوحة `/admin` إلى سر `ADMIN_TOKEN`. أضيفيه في Cloudflare Pages → Settings → Variables and Secrets كـSecret، ثم أعيدي النشر. استخدمي كلمة مرور عشوائية طويلة من مدير كلمات المرور، ولا تكتبيها في Git أو تشاركيها. اللوحة لا تحفظ السر في المتصفح؛ تطلبه عند كل زيارة.

من اللوحة يمكنك إضافة الكتب وتعديلها بصيغة JSON وإظهارها أو إخفاؤها، وكذلك استعراض آخر 100 رسالة تواصل وتمييزها مقروءة. بنية الكتاب:

```json
{
  "id": "sample-book",
  "title": "عنوان الكتاب",
  "author": "اسم الكاتب",
  "category": "قصص قصيرة",
  "tone": "sage",
  "description": "وصف قصير",
  "chapters": [
    { "title": "الفصل الأول", "paragraphs": ["نص الفقرة."] }
  ]
}
```

القيم المسموحة لـ`tone` هي `rose`, `sage`, `blue`, `green`, `plum`, `night`. أضيفي فقط محتوى تملكين حق نشره.

تتضمن المكتبة ثلاث مقامات للحريري من ويكي مصدر. العمل الأصلي في الملك العام، والنص الرقمي منقول مع إسناد المصدر ورابطه ورخصة CC BY-SA 4.0 الظاهرة في صفحة الكتاب والقارئ.

تُخزَّن الرسائل في جدول `contact_messages` داخل D1، وتظهر في لوحة الإدارة بعد إضافة سرها وتطبيق migration `0002_account_admin.sql`. ويمكن عرضها يدويًا عبر Wrangler:

```powershell
npx wrangler@latest d1 execute rafoof-db --remote --command "SELECT id, name, email, topic, message, submitted_at FROM contact_messages ORDER BY id DESC"
```

### ربط نطاق خاص

لا يلزم شراء نطاق كي يعمل الموقع. إذا توفر لديك نطاق، أضيفيه من Cloudflare Pages → `rafoof` → Custom domains، ثم اتبعي تعليمات DNS التي يعرضها Cloudflare. بعد تفعيله، حدّثي `PUBLIC_SITE_URL` إلى العنوان الجديد وأعيدي النشر.

### الخصوصية والشروط

صفحتا `/privacy` و`/terms` متاحتان من تذييل الموقع. النصوص الحالية مسودة معلوماتية وتحتاج مراجعة قانونية مناسبة قبل اعتمادها رسميًا.

قاعدة D1 المنشأة بهذه الخطوات جديدة؛ حسابات المستخدمين والمفضلة وتقدم القراءة القديمة في Netlify لا تنتقل تلقائيًا. يلزم تصدير البيانات من القاعدة القديمة واستيرادها إذا كان فيها بيانات تريدين الاحتفاظ بها.

الصفحة الرئيسية وخريطة الموقع جاهزتان بعنوان `pages.dev`. عند ربط نطاق مخصص، حدّثي `canonical` و`og:url` في `public/index.html`، ورابط `Sitemap` في `public/robots.txt` وعناوين `public/sitemap.xml`.

## الأمان

كلمات المرور تُخزَّن بتجزئة PBKDF2، والجلسات برموز عشوائية محفوظة كتجزئة، وطلبات التعديل تتحقق من المصدر. ملفات `public/_headers` تضيف ترويسات أمان وسياسة محتوى. خزّني أسرار البريد في إعدادات Cloudflare فقط.
