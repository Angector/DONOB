# ACADEMIA AI — Research Workspace (v0.1)

یک محیط پژوهشی فارسی/انگلیسی با تمرکز بر کشف ادبیات علمی، ادغام نتایج چند پایگاه، مدیریت منابع، و اتصال اختیاری به مدل‌های هوش مصنوعی سازگار با API استاندارد OpenAI.

> این بسته یک **نسخه آغازین اجرایی** است، نه محصول نهایی یا موتور داوری علمی خودکار. خروجی جست‌وجو، چکیده و ارجاع باید با رکورد ناشر/منبع اصلی بررسی شود. این نسخه متن کامل مقالات پولی را دریافت یا محدودیت دسترسی را دور نمی‌زند.

## معماری

- **Frontend:** Next.js static export + React + TypeScript
- **Hosting:** GitHub Pages (فایل‌های استاتیک)
- **Database/Auth:** Supabase Postgres + Auth + Row Level Security
- **Backend:** Supabase Edge Functions (Deno)
- **Research sources:** OpenAlex, Crossref, PubMed E-utilities, Semantic Scholar
- **AI:** یک endpoint سازگار با OpenAI Chat Completions، فقط در صورت تنظیم کلید و مدل توسط مالک پروژه

کامپیوتر کاربر مدل زبانی اجرا نمی‌کند. درخواست‌های پایگاه‌های علمی از Edge Function انجام می‌شوند. مدل AI هم در سرویس ابری ارائه‌دهنده اجرا می‌شود؛ رایگان‌بودن سهمیه وابسته به شرایط جاری همان ارائه‌دهنده است.

## امکانات موجود در v0.1

1. ورود با لینک یک‌بارمصرف ایمیل از Supabase Auth.
2. ساخت پروژه‌های پژوهشی.
3. جست‌وجوی چندپایگاهی در OpenAlex، Crossref، PubMed و Semantic Scholar.
4. ادغام نتایج تکراری با اولویت DOI و سپس عنوان/سال.
5. نمایش وضعیت هر منبع، حتی وقتی بخشی از پایگاه‌ها خطا می‌دهند.
6. ذخیره مقاله‌ها در کتابخانه شخصی با Row Level Security.
7. کپی ارجاع اولیه و خروجی RIS.
8. پنل دستیار پژوهش متصل به API اختیاری؛ بدون کلید، هیچ درخواست AI فرستاده نمی‌شود.
9. استقرار استاتیک از طریق GitHub Actions به GitHub Pages.

## ۱) اجرای محلی رابط کاربری

پیش‌نیاز: Node.js 24 و npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

فایل `.env.local` را باز کن و این دو مقدار را از پروژه Supabase خودت وارد کن:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
NEXT_PUBLIC_BASE_PATH=
```

در Windows PowerShell اگر `cp` کار نکرد:

```powershell
Copy-Item .env.example .env.local
```

سپس `http://localhost:3000` را باز کن.

## ۲) راه‌اندازی دیتابیس Supabase

1. وارد Supabase Dashboard شو.
2. پروژه موردنظر را باز کن.
3. به **SQL Editor** برو.
4. محتوای `supabase/migrations/0001_init.sql` را اجرا کن.
5. در **Project Settings → API**، Project URL و publishable key (یا anon key قدیمی) را بردار.
6. آن‌ها را در `.env.local` قرار بده.

جدول‌ها و سیاست‌های RLS برای مالکیت کاربر تعریف شده‌اند. هیچ policy عمومی برای خواندن یا نوشتن داده‌های پژوهشی وجود ندارد.

### تنظیم ورود ایمیلی

در Supabase → Authentication → URL Configuration، آدرس محلی و آدرس GitHub Pages را به Redirect URLs اضافه کن. چون نسخه فعلی برای استفاده شخصی طراحی شده، در تنظیمات Auth ثبت‌نام عمومی کاربران جدید را غیرفعال کن و فقط حساب خودت را مجاز نگه دار؛ در غیر این صورت هر بازدیدکننده صفحه عمومی ممکن است حساب بسازد و از سهمیه توابع استفاده کند. نمونه:

- `http://localhost:3000/**`
- `https://YOUR_GITHUB_USERNAME.github.io/YOUR_REPOSITORY/**`

برای سایت کاربری با نام `YOUR_GITHUB_USERNAME.github.io`، آدرس بدون نام مخزن خواهد بود.

## ۳) استقرار Edge Functions

CLI رسمی Supabase را به‌عنوان ابزار پروژه نصب کن؛ این کار فقط ابزار مدیریت و انتشار است و مدل AI یا دیتابیس محلی نصب نمی‌کند. لازم نیست `supabase start` یا Docker را اجرا کنی؛ دیتابیس روی Supabase Cloud می‌ماند.

```bash
npm install supabase --save-dev
npx supabase login
npx supabase link YOUR_PROJECT_REF
npx supabase functions deploy academic-search
npx supabase functions deploy research-assistant
```

فایل `supabase/config.toml` اعتبارسنجی JWT را برای هر دو تابع فعال می‌کند. فرانت‌اند باید کاربر واردشده داشته باشد.

### کلیدهای اختیاری منابع علمی

اکثر منابع در حالت پایه بدون کلید قابل استفاده‌اند، اما سهمیه/محدودیت‌ها ممکن است تغییر کنند. کلیدها فقط در Supabase Function Secrets نگهداری می‌شوند:

```bash
npx supabase secrets set OPENALEX_API_KEY="YOUR_FREE_OPENALEX_KEY"
npx supabase secrets set SEMANTIC_SCHOLAR_API_KEY="YOUR_SEMANTIC_SCHOLAR_KEY"
npx supabase secrets set NCBI_EMAIL="YOUR_CONTACT_EMAIL"
npx supabase secrets set CROSSREF_MAILTO="YOUR_CONTACT_EMAIL"
```

این مقادیر اختیاری‌اند. کلیدهای سرویس را در کد مرورگر، `.env.local` با پیشوند `NEXT_PUBLIC_` یا مخزن GitHub قرار نده.

## ۴) اتصال مدل هوش مصنوعی (اختیاری)

دستیار پژوهش با endpoint سازگار با OpenAI Chat Completions کار می‌کند. برای فعال‌کردن آن، ابتدا از پنل ارائه‌دهنده مطمئن شو که مدل و سهمیه انتخابی واقعاً رایگان‌اند و مصرف خارج از سهمیه هزینه ایجاد نمی‌کند. سپس در Supabase Function Secrets تنظیم کن:

```bash
npx supabase secrets set AI_BASE_URL="https://YOUR_PROVIDER/v1/chat/completions"
npx supabase secrets set AI_API_KEY="YOUR_PROVIDER_API_KEY"
npx supabase secrets set AI_MODEL="YOUR_PROVIDER_MODEL_ID"
```

اگر این سه secret تنظیم نشده باشند، تابع با کد `AI_PROVIDER_NOT_CONFIGURED` برمی‌گردد و هیچ فراخوانی مدل انجام نمی‌شود. حساب چت یک وب‌سایت لزوماً دسترسی API یا سهمیه رایگان API نمی‌دهد. کلید DeepSeek مربوط به محیط چت/کدنویسی را هم نباید بدون داشتن API key و اعتبار رایگان، به‌عنوان API رایگان فرض کرد.

## ۵) انتشار روی GitHub Pages

1. این پروژه را در مخزن GitHub خودت قرار بده و branch را `main` بگذار.
2. در مخزن برو به **Settings → Secrets and variables → Actions → Variables**.
3. دو Repository Variable بساز:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. در **Settings → Pages → Build and deployment**، گزینه **GitHub Actions** را انتخاب کن.
5. فایل workflow از مسیر `.github/workflows/deploy.yml` با push به `main` اجرا می‌شود.

Workflow به‌طور خودکار `basePath` مخزن را برای GitHub Pages project site تنظیم می‌کند. آدرس صفحه را در بخش Pages ببین.

## ۶) کنترل کیفیت و دستورهای مفید

```bash
npm run check
npm run typecheck
npm run build
```

خروجی استاتیک Next.js در پوشه `out/` ساخته می‌شود.

## منابع علمی و محدودیت‌ها

- **OpenAlex:** فراداده و رکوردهای آثار علمی؛ کلید API رایگان می‌تواند بودجه روزانه را افزایش دهد. محدودیت‌ها بر اساس سیاست روز سرویس‌اند.
- **Crossref:** فراداده DOI و رکوردهای نشر؛ چکیده‌ها ممکن است تحت حق نشر باشند.
- **PubMed:** رکوردهای زیست‌پزشکی؛ این نسخه از E-utilities جست‌وجو و خلاصه رکورد را می‌گیرد و تضمین نمی‌کند متن کامل/چکیده برای همه رکوردها حاضر باشد.
- **Semantic Scholar:** اطلاعات مقاله، نویسنده، استناد و در صورت ارائه، پیوند دسترسی آزاد؛ نرخ درخواست ممکن است تغییر کند.

نتایج چندپایگاهی کامل یا بی‌نقص نیستند. «تعداد استناد» میان پایگاه‌ها قابل مقایسه مستقیم نیست. وجود پیوند PDF نیز به معنای مجوز بازنشر نیست؛ شرایط ناشر و مجوز متن را رعایت کن.

## محدودیت‌های نسخه آغازین

- استخراج متن کامل PDF و DOCX، تحلیل جدول‌ها، ماتریس شواهد و پروتکل مرور نظام‌مند در مرحله بعد ساخته می‌شوند.
- مرتب‌سازی نتایج هنوز یک رتبه‌بند علمی اختصاصی و ارزیابی کیفیت روش‌شناختی نیست.
- APA در این نسخه خروجی اولیه بر اساس فراداده ناقص است؛ پیش از تحویل دانشگاهی باید بازبینی شود.
- دستیار AI یک مدل زبانی خطاپذیر است؛ ارجاعات و ادعاها باید با متن منبع تطبیق داده شوند.
- برای محصول عمومی/تجاری SaaS، شرایط میزبانی GitHub Pages را دوباره بررسی و در صورت لزوم میزبان مناسب‌تری انتخاب کن.

## مجوز و مسئولیت

کد این مخزن برای شروع توسعه پروژه شخصی ارائه شده است. پیش از بازاستفاده از کتابخانه‌های ثالث، مجوز هر وابستگی را بررسی کن. داده‌های علمی و متن مقاله‌ها تابع شرایط استفاده و حق نشر منبع اصلی‌اند.
