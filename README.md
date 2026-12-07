# Zeta-AI 2

مساعد عربي بواجهة محادثة RTL، مبني بـ Next.js ومجهز للنشر على Vercel. يتصل بـ Gemini من الخادم حتى لا يظهر مفتاح API في المتصفح.

## التشغيل المحلي

1. ثبّت Node.js 22.
2. انسخ ملف .env.example إلى .env.local وأضف مفتاحك في GEMINI_API_KEY.
3. شغّل npm install ثم npm run dev.
4. افتح http://localhost:3000.

## النشر على Vercel

1. من Vercel اختر Add New ثم Project واستورد هذا المستودع.
2. أضف GEMINI_API_KEY ضمن Project Settings ثم Environment Variables. فعّله لبيئات Preview وProduction.
3. اضغط Deploy. Vercel يتعرف تلقائيًا على Next.js ولا يحتاج إعدادًا خاصًا.
4. بعد تغيير متغيرات البيئة، أنشئ نشرًا جديدًا لتطبيق التغيير.

أنشئ مفتاح Gemini من Google AI Studio. يمكن تغيير النموذج باستخدام GEMINI_MODEL؛ الافتراضي هو gemini-3.8-flash.

## الميزات

- محادثة عربية مع تنسيق الردود والقوائم والجداول.
- حفظ المحادثات والدراسة في حساب Supabase الخاص بالمستخدم مع تصدير JSON.
- طباعة المحادثة أو اختيار Save as PDF من نافذة الطباعة.
- مفتاح Gemini يبقى في بيئة الخادم ولا يستخدم متغير NEXT_PUBLIC.

## الخصوصية وحدود النسخة

تُحفظ المحادثات وبيانات الدراسة في مساحة حسابك على Supabase، وتُرسل رسائلك إلى Gemini عند الطلب لإنشاء الرد. تجنب إدخال بيانات شديدة الخصوصية.

حد الاستخدام المدمج مؤقت داخل ذاكرة وظيفة الخادم وقد لا يكون موحدًا بين نسخ Vercel. قبل مشاركة رابط عام على نطاق واسع، أضف تسجيل دخول وحدًا مشتركًا للاستخدام أو حماية مناسبة على Vercel حتى لا يستهلك الآخرون رصيد مفتاح Gemini.

## أوامر المشروع

- npm run dev — تشغيل التطوير
- npm run build — إنشاء نسخة الإنتاج
- npm run start — تشغيل نسخة الإنتاج محليًا
- npm run check — فحص TypeScript
- npm test — كل الاختبارات
- npm run format — تنسيق الكود

## تحديث مساحة العمل

- بث حقيقي للرد مع زر إيقاف، وطلب إعادة الإجابة.
- حفظ محادثات متعددة، البحث في محتواها، التثبيت، إعادة التسمية، مجلد المشروع، تصدير JSON، تعطيل الحفظ ومسح البيانات.
- أوضاع عامة ومذاكرة وكتابة وبرمجة، أسلوب الرد، تحويل الشرح إلى اختبار أو بطاقات بالمحادثة.
- قراءة PDF النصي وTXT/MD/CSV/JSON محليًا: حد الملف 5MB، أول 30 صفحة وأول 12 ألف حرف. لا يوجد OCR.
- بحث Google من أداة النموذج، يعتمد على توفر الأداة في النموذج وحصة المفتاح. تظهر المصادر داخل النص عند إرجاعها من النموذج.
- إملاء وقراءة صوتية حسب دعم المتصفح وأذوناته؛ خدمة المتصفح قد تعالج الصوت خارجيًا.
- صفحة تعريف وخصوصية، تعريف أول استخدام، manifest وخدمة عامل لتثبيت التطبيق على المتصفحات الداعمة. المحادثة تتطلب اتصالًا.
- اختصارات Ctrl K للبحث وCtrl Shift O لمحادثة جديدة، وتغيير حجم الخط.

## مفاتيح Gemini والحدود

- **عدة مفاتيح:** أضف `GEMINI_API_KEY` ومعه حتى 9 مفاتيح إضافية `GEMINI_API_KEY1` … `GEMINI_API_KEY9`. يبدأ كل طلب بمفتاح عشوائي، وإذا رجع 429 أو 5xx أو رُفض المفتاح ينتقل للمفتاح التالي.
- **نموذج احتياطي:** إذا فشل النموذج الأساسي على كل المفاتيح يُجرَّب `GEMINI_FALLBACK_MODEL` (الافتراضي `gemini-3.5-flash-lite`). في المحادثة لا تُعاد المحاولة بعد بدء ظهور الرد.
- **احتياطي OpenRouter:** إذا فشلت كل مفاتيح Gemini تتحول المحادثة إلى OpenRouter عند ضبط `OPENROUTER_API_KEY`. النموذج الافتراضي `openrouter/free` (يمكن تغييره بـ `OPENROUTER_MODEL`). النماذج المجانية لها حد يومي صغير على مستوى الحساب، ولا يُستخدم الاحتياطي في البحث أو تشغيل الكود أو مهام التعلّم.
- **حد يومي لكل حساب:** `DAILY_AI_LIMIT` (الافتراضي 150 طلب ذكاء اصطناعي خلال 24 ساعة)، محسوب من جدول `zeta_usage`.
- **حد الدقيقة:** 12 رسالة في الدقيقة لكل حساب (وليس لكل عنوان شبكة).

## الفحص قبل الدمج

يشغّل GitHub Actions مع كل PR: فحص التنسيق (`npm run format:check`) وTypeScript والاختبارات (`npm test`) والبناء.

## الحماية المشتركة

أضف UPSTASH_REDIS_REST_URL وUPSTASH_REDIS_REST_TOKEN لتطبيق حد مشترك (12 طلبًا في الدقيقة لكل حساب). عند إعداد Redis وفشل الاتصال به تُرفض الطلبات لحماية الرصيد. بدون الإعداد يعود إلى حد الذاكرة المؤقت.
هذا الحد لا يغني عن مصادقة المستخدمين وحدود إنفاق حساب Gemini.

## حدود النسخة

تقييم الرد مؤقت خلال الجلسة، والإبلاغ ينسخ الرد لإرساله يدويًا. لا توجد قناة تقارير خارجية أو مكتبة ملفات مشتركة أو لوحة مراقبة مستقلة. المزامنة ليست فورية بين الأجهزة؛ أعد التحميل لاستقبال النسخة الأحدث. الحد الإجمالي لبيانات الحساب 2MB.

## إصلاحات الدردشة — 4 ديسمبر 2026

إبقاء الكتابة متاحة عند غياب المفتاح أو فشل فحص الاتصال، والاحتفاظ بالمسودة مع خطأ إعدادات واضح. دعم آخر سطر من البث دون newline، ومنع الإرسال المكرر، وإزالة الرد الفارغ بعد الانقطاع. حفظ المحادثة النشطة تلقائيًا، إصلاح الحذف والتصدير، حفظ تفضيلات المشروع والأسلوب، وإنهاء حالة الميكروفون عند انتهاء التسجيل. رسائل واضحة لمفتاح غير صالح أو نموذج غير متاح. هذه الإصلاحات لا تضيف مفتاح API إلى Vercel تلقائيًا.
التحقق: بناء الإنتاج، واختبارات تفاعل React في DOM محاكى للمسودة والحفظ والحذف والبث. تم تأكيد عطل خانة الكتابة على الموقع المنشور؛ لم يُختبر توليد حقيقي دون مفتاح.

## الحسابات والمزامنة عبر Supabase

المشروع مرتبط بقاعدة ANZ2008 الخاصة بـZeta. أضيفت واجهة بريد وكلمة مرور، إنشاء حساب وتأكيد البريد، استعادة كلمة المرور، وتسجيل الخروج. المساحة الخاصة محفوظة في zeta_workspaces مع RLS لكل user_id. تُزامن المحادثات والمشاريع والتفضيلات بعد انتهاء الرد، مع رقم مراجعة يمنع جهازًا من الكتابة فوق نسخة أحدث. لا توجد مزامنة فورية للشاشة؛ أعد التحميل لاستقبال تغييرات جهاز آخر.

المفاتيح الموجودة بالكود publishable فقط؛ لا يوجد service_role أو كلمة مرور. يمكن تغيير المشروع من NEXT_PUBLIC_SUPABASE_URL وNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. واجهة /api/chat تتحقق من جلسة Supabase على الخادم وترفض الطلبات غير المسجلة.

يجب أن تكون Site URL هي https://zeta-ai2.vercel.app وأن يسمح Supabase بإعادة التوجيه إلى https://zeta-ai2.vercel.app/ لتعمل روابط التأكيد والاستعادة. إرسال البريد للمستخدمين خارج فريق Supabase قد يتطلب إعداد SMTP مخصص حسب قيود البريد الافتراضي. لا تُعطّل تأكيد البريد لتجاوز هذه القيود.

المحادثات المحلية القديمة لا تُرفع تلقائيًا: استخدم زر استيرادها من الإعدادات. إيقاف الحفظ يمسح المحادثات المحفوظة في الحساب مع إبقاء الجلسة الحالية مؤقتة. البيانات المخزنة لها حد 2MB لكل حساب في هذه النسخة، مع حتى 100 محادثة بالواجهة. الملف الأصلي لا يُخزّن؛ النص المقتبس منه يدخل سجل المحادثة. بيانات الاعتماد يديرها Supabase Auth ولا تخزن كلمات المرور في جدول مساحة العمل.

فحوص منفذة: TypeScript وبناء الإنتاج؛ ستة فحوص تفاعل بتسجيل دخول وهمي للتحقق من الحفظ والخروج وفشل التحميل؛ اختبار SQL بمعاملة يتم التراجع عنها يثبت أن المستخدم يرى صفه فقط ولا يعدّل صف مستخدم آخر. فحص الأمان لم يرجع تنبيهات. لم يُرسل بريد حقيقي من الاختبارات.

## دمج مساري — 4 ديسمبر 2026

نُقلت أدوات الدراسة من مشروع «مساري | Masari» الأصلي، اعتمادًا على المصدر 8b2bf016b45eddd91cad4a5376c4cad6b8d7f547، مع تكييف الحفظ مع Supabase بدل خدمات المشروع الأصلي. الموقع الأصلي لم يُعدّل.

- المواد والمهام والأهداف وجدول الحصص والدرجات وجلسات التركيز والتقرير الأسبوعي.
- مختبر الدراسة: الاختبارات وخطة مراجعة حسب موعد الاختبار، الفصول الدراسية، تتبع إتقان المنهج، بطاقات المراجعة المتباعدة، دفتر الأخطاء، العادات والمصادر.
- توليد اختبارات اختيار من متعدد وبطاقات من نص الدرس، تلميح قبل الحل، تصحيح وشرح وحفظ النتيجة وإعادة الأسئلة الخاطئة.
- تحويل محتوى رد المحادثة إلى مهمة أو إلى نص مصدر لإنشاء اختبار/بطاقات.
- استيراد JSON من مساري القديم أو هذه النسخة وتصدير الدراسة؛ الاستيراد يستبدل الدراسة بعد التأكيد ولا يستورد كلمات المرور. لا تُنقل بيانات الموقع القديم تلقائيًا.
- مؤقت التركيز يسجل الوقت المنقضي فعلًا، والتقرير يعتمد على السجلات الفعلية. النسبة المعروضة للدرجات تجميع للنقاط وليست معدلًا دراسيًا رسميًا.

أُصلح قارئ البث العربي، بما فيه السطر النهائي دون newline والخطأ بعد رد جزئي. أصبح الطلب يرسل حالة الاتصال فورًا، مع مهلة صحيحة لـ SDK وإغلاق صريح للطلب المتأخر بدل الانتظار المفتوح. النموذج الافتراضي gemini-3.8-flash؛ متغير GEMINI_MODEL في Vercel له الأولوية ويجب التأكد من توفر النموذج وحصة المفتاح.

التحقق المحلي: TypeScript وبناء الإنتاج، 8 اختبارات لمحرك الدراسة والبث والمصادقة وأخطاء المزود، و4 سيناريوهات واجهة للمواد والمهام وخطة الاختبار والتصحيح، واختبار حفظ متزامن يثبت الاحتفاظ بالدراسة والمحادثات وترتيب مراجعات الحفظ. توليد Gemini الحقيقي يحتاج مفتاحًا صالحًا وحصة متاحة وجلسة دخول فعلية، ولا تثبته اختبارات المزود المحاكى.

### إعداد المستودع المضغوط الحالي

في هذا المستودع الذي يحتوي على أرشيف المصدر، اجعل Install Command في Vercel هو `unzip -o zeta-ai2-upgraded.zip && npm install`، ثم Build Command هو `npm run build`. عند فك المصدر ورفعه مباشرة يكفي `npm install` المعتاد.

### متابعة اختبار Gemini على الإنتاج

نجح نشر دمج مساري وتسجيل الدخول والمزامنة. كشف اختبار سؤال فعلي أن مسار Interactions السابق ينتهي بمهلة انتظار دون إجابة؛ لذلك أصبح الاتصال يستخدم `models.generateContentStream` مع قراءة `chunk.text` وإلغاء إعادة المحاولة التلقائية الطويلة (`attempts: 1`) حتى تظهر أخطاء الحصة أو الصلاحيات سريعًا. يظل التحقق النهائي مرهونًا بإعادة الاختبار على النشر الجديد.

## Learning Studio — 6 December 2026

- New private source library (PDF/TXT/MD/JPG/PNG/WebP), page-preserving text extraction, editable OCR review, keyword retrieval scoped to the authenticated owner. PDFs: 100 pages / 120k extracted characters; scanned PDF OCR: 10 pages per batch. Mixed PDFs show sparse pages for manual review. OCR is approximate and never silently treated as authoritative.
- Structured source-grounded study packs with summaries, quizzes, flashcards and validated page references. Pack generation covers up to the first 60k characters; chat retrieval selects up to 8 pages / 20k characters. Displayed references are provenance markers, not independent fact checking.
- Actual downloadable PDF/DOCX/PPTX/XLSX artifacts, separate PDF answer key and Excel answer sheet with formulas. Cairo embedded in PDF; Office files use Cairo if installed. PDF export handles common math notation as text; complex LaTeX is rendered in the web app and is not guaranteed in Office/PDF exports.
- Persisted job states with optimistic claims, three attempts, bounded processing via Next `after` (300s route limit), recovery on returning to the library after a stale claim. This is resumable work, not an always-on worker; provider outages can fail a job. No automatic unlimited retries or paid external services added.
- Wrong quiz answers create deduplicated mistake entries and next-day review tasks. Tutor mode asks for an attempt before revealing solutions; optional progress personalization uses only a bounded summary of the user's study records. Deep mode uses GEMINI_REASONING_MODEL when set, otherwise the main model with higher reasoning.
- KaTeX web math, source context selection, private artifact links lasting 120s, structured usage/latency logs without prompt text or credentials. Explicit file requests in chat can start artifact jobs; an export button is always available as a fallback.
- Workspace writes skip unchanged payloads, keep a local recovery snapshot on failed saves, retain pending changes for retry, and continue rejecting stale-device overwrites. Local backups are scoped to the account and must not be treated as shared-device encryption.

Apply `supabase/learning.sql` once for new tables and storage policies. In the linked production project this migration was applied during implementation. No service-role key is required; server jobs run with the user's authenticated permissions. Existing signup email delivery restrictions remain until an SMTP provider is configured.

Limits: 30 documents/account, 150 saved jobs/account, 8 new jobs/15min, 10MB source/artifact, 5MB individual image. File creation from chat is limited to 16k text characters; edit content in the library before exporting a longer document in parts. No guaranteed perfect handwriting transcription or automatic correctness guarantee. For complex research, verify sources and calculations before submission.

Validation commands: `npm run check`, `npm run test:study`, `npm run test:learning`, `npm run build`. Learning tests create sample artifacts only under ignored `qa-output/`. Database isolation was checked in rolled-back transactions using two test users; owner-only documents/jobs and blocked cross-user updates passed. Security advisor reports existing leaked-password protection disabled; no RLS warnings for these additions.

Production checks: all four export jobs completed and the private PDF download succeeded. Initial pack generation hit an upstream deadline; pack/OCR generation now streams with LOW reasoning and a bounded output budget.

Default routing now uses gemini-3.5-flash-lite for fast chat/source parsing and gemini-3.8-flash for deep mode, matching their documented roles. GEMINI_MODEL/GEMINI_REASONING_MODEL override these defaults. Upstream deadlines on the main Flash path motivated this separation; generation quality still requires reviewing source-grounded answers.

Live verification: image OCR and a source-grounded chat response succeeded; chat server metrics showed ~0.56s to first text / ~1.03s generation on the sampled Flash-Lite request, while browser UI measured ~4s end-to-end. A natural-language PDF request created a completed private PDF job. Pack provider requests now use a portable schema subset, with full local validation retained.

## Coaching update — 6 December 2026

Source reader opens extracted pages and private originals, remembers reading position per account/device, and highlights the closest linguistic passage (not proof of correctness). New chat citations are linked only to the source used for that reply.

Learning Studio offers practice, five-question adaptive diagnostics, and timed exam simulations. Choice/boolean/numeric answers are scored locally; written answers require manual comparison and are excluded from the automatic denominator. Arabic numerals, decimals and simple fractions are supported; numeric units are displayed separately. Exam expiry uses an absolute deadline retained on the current device. The diagnostic is a small-sample suggestion, with a user-selectable generation level. First reports are saved privately to the account; attempts on the current device can be resumed. Reports are personal learning records, not tamper-proof school assessments. Wrong objective answers create deduplicated revision tasks in Masari.

The solution coach reviews numbered student steps, laws, units and the first supported error, requesting clarification when necessary. This is model-based review, not independent calculator verification. Images must be extracted through the existing OCR flow and manually reviewed/copied into the solution form.

A section editor previews content before creating a fresh PDF/Word/PowerPoint/Excel artifact; AI rewrites are explicit proposals requiring an Apply action. The preview does not guarantee identical pagination. Active flashcards request a written recall attempt or an explicit forgot action before revealing the answer; forgot uses the lowest review grade.

Identical source study packs can reuse completed results using a content/model/version fingerprint. Private usage history records successful generation metadata, not currency estimates or a provider billing statement. Metrics begin with this update, are limited to 500 records over 30 days, and may omit unavailable provider counts.

Database additions: `supabase/coaching.sql` and `supabase/assessment-results.sql`; both applied to the linked production project. Owner RLS is enabled on usage and reports. Tests: 8 study/stream/auth, 4 source/artifact tests, 8 coaching tests (`node --import tsx --test tests/coaching.test.ts`), TypeScript and production build.

Production checks for this update: source-page reader/highlight, solution review identifying the third wrong arithmetic step, completed 12-question diagnostic bank, a five-question Arabic-numeral attempt saved to the account, timed exam resumed after reload and auto-submitted at expiry, manual exclusion of one written question, AI rewrite explicitly applied and exported to a downloadable PDF, and identical pack reuse with no new generation. All study activity used the existing demonstration physics lesson. Final hardening rejects duplicate options and nonfinite numbers, and uses relative tolerance for small numeric answers.
