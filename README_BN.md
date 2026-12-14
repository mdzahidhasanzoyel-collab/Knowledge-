# Knowledge — Professional Blog (Cloudflare Worker + D1)

এই প্রজেক্টে আছে বাংলা ডিফল্ট UI, English toggle, responsive blog, secure admin login, post editor, draft/publish, user roles, post views এবং visitor/page-view analytics।

## গুরুত্বপূর্ণ নিরাপত্তা
Admin password source code-এ রাখা হয়নি। Cloudflare Worker-এর encrypted Secret হিসেবে সেট করতে হবে। প্রথমবারের Admin setup-এ এই project-এর জন্য আপনার নির্ধারিত credentials ব্যবহার করুন:
- Email: `admin@knowlage.com`
- Password: `knowledge26`

এগুলো Cloudflare Worker secrets হিসেবে সেট করুন। অন্য কাউকে দেবেন না এবং পরে শক্তিশালী পাসওয়ার্ডে পরিবর্তন করুন।

## Deploy করার ধাপ

### 1) GitHub
1. ZIP extract করুন।
2. সব ফাইল GitHub-এর একটি নতুন repository-তে upload করুন (folder structure ঠিক রাখবেন)।
3. GitHub repository-টি Cloudflare-এ connect করুন।

### 2) Cloudflare D1 Database
1. Cloudflare Dashboard → Workers & Pages → D1 SQL Database → Create database.
2. Database name দিন `knowledge-db`.
3. তৈরি হলে Database ID copy করুন।
4. GitHub project-এর `wrangler.jsonc` ফাইলে `REPLACE_WITH_YOUR_D1_DATABASE_ID`-এর জায়গায় আসল ID বসান।
5. `Settings` / `Bindings` থেকে Worker-এর D1 binding name `DB` এবং database `knowledge-db` যুক্ত আছে কি না নিশ্চিত করুন।

### 3) Worker secrets
Cloudflare Worker → Settings → Variables and Secrets → Add secret:
- `ADMIN_EMAIL` = `admin@knowlage.com`
- `ADMIN_PASSWORD` = `knowledge26`

Secret হিসেবে সংরক্ষণ করুন, সাধারণ variable নয়।

### 4) Database table তৈরি
Cloudflare Dashboard → D1 → `knowledge-db` → Console-এ `migrations/0001_init.sql` ফাইলের সম্পূর্ণ SQL paste করে Execute করুন। একবারই চালাতে হবে।

### 5) Deploy
Cloudflare Worker deploy করুন। Build command দরকার নেই; `wrangler.jsonc` ও `src/index.js` project-এর deploy configuration।
প্রথম deploy-এর পর `https://YOUR-WORKER.workers.dev/admin.html` খুলুন।
- Email ও Password লিখুন।
- **First-time setup** একবার চাপুন।
- তারপর **Sign in** চাপুন।

Setup সফল হলে আর নতুন করে Admin setup করা যাবে না। এরপর website-এর `/` address খুলুন।

## Features
- Home page, article cards, search, category display
- বাংলা/English UI switch
- বাংলা ও English title, excerpt ও body
- Admin dashboard: total page views, unique browser visitor IDs, article count
- Post create/edit/delete, draft/publish
- Admin/Editor account creation
- Each published article view count

## সীমাবদ্ধতা / নোট
- Visitor analytics cookie-ভিত্তিক unique browser ID ব্যবহার করে; এটি ব্যক্তিকে নিশ্চিতভাবে শনাক্ত করে না। একই ব্যক্তি ভিন্ন browser/device ব্যবহার করলে আলাদা visitor হিসেবে গণনা হতে পারে।
- Article body plain text হিসেবে দেখানো হয়; HTML execute করা হয় না।
- User role সংরক্ষিত হয়, তবে এই starter version-এ Admin ও Editor-এর permission আলাদা করে সীমাবদ্ধ করা হয়নি। Editor-কে trusted user হিসেবে দিন।
- Image URL ব্যবহার করতে হবে; সরাসরি image upload/storage এখনো যুক্ত নয়।
- Google Fonts ও Lucide icons-এর জন্য internet connection প্রয়োজন।
- প্রথমবার deploy-এর আগে D1 binding, database ID, secrets এবং SQL migration অবশ্যই ঠিকভাবে configure করতে হবে।
