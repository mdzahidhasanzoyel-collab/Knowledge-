# Mistry Lagbe — ReadOn Our Services Add-on

Mistry Lagbe is a separate marketplace module that lives under the ReadOn domain. It has its own Worker, D1 database, authentication/session cookies, migrations, and Cloudinary configuration. It does not modify ReadOn's existing Worker or `knowledge-db`.

## URL plan
- Public app: `https://readon.zoyelogy.net/mistry-lagbe/`
- API: `https://readon.zoyelogy.net/mistry-api/*`
- Admin: `https://readon.zoyelogy.net/mistry-lagbe/admin.html`

## Important deployment architecture
The existing ReadOn Worker serves the `public/` directory. Copy this package's `public/mistry-lagbe/` directory into the existing repository's `public/mistry-lagbe/`. The Mistry Worker is deployed separately and handles only `/mistry-api/*`. Configure that route in Cloudflare for `readon.zoyelogy.net` and point it to the new `mistry-lagbe-api` Worker. Do not edit ReadOn's `wrangler.jsonc`, `index.js`, or `knowledge-db` for this API separation.

## Deploy the API Worker
1. Create a new Cloudflare D1 database named `mistry-lagbe-db`.
2. Run `migrations/0001_init.sql` against that database.
3. In `worker/wrangler.jsonc`, replace `REPLACE_WITH_MISTRY_D1_ID` with the new D1 ID.
4. From this package folder, run `cd worker && npm install && npx wrangler deploy`.
5. Set secrets on the new Worker: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Never put the Cloudinary API secret in browser code. If OTP is enabled, also set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER`.
6. Add the Cloudflare route `readon.zoyelogy.net/mistry-api/*` to the new `mistry-lagbe-api` Worker.
7. Copy `public/mistry-lagbe/` into ReadOn's existing `public/` directory and deploy the existing ReadOn Worker normally.

## First admin
The first admin account is bootstrapped from Worker secrets. Set a unique strong `ADMIN_PASSWORD` before deploying. Sign in at `/mistry-lagbe/admin.html`.

## Verification switches
Admin settings control OTP, identity/NID, skill evidence, and work-photo evidence independently. A disabled check is not required. A user is marked verified only after all currently enabled checks have been approved. OTP delivery is integrated through Twilio when configured; until all three Twilio secrets are set, do not enable OTP in production. The API exposes the verification state and secure upload-signature endpoint, but production SMS delivery and private-document review storage require provider configuration.

## Cloudinary
Create a separate Cloudinary environment for Mistry Lagbe. Suggested folders: `mistry-lagbe/profiles`, `mistry-lagbe/work-photos`, `mistry-lagbe/work-videos`, `mistry-lagbe/verification`, `mistry-lagbe/banners`. Verification assets must be uploaded as authenticated/private assets and must never be exposed through public profile URLs.

## Scope
This is the initial deployable foundation: registration/login for customer and Mistry, public Mistry directory/profile, service-area and category fields, booking requests, review records, admin verification queue/settings, and Cloudinary signed upload parameters. Payment collection, maps/geocoding, automated SMS, and push notifications require external provider credentials and are not represented as working until those integrations are configured.

## ReadOn-এর Our Services-এ কার্ড যোগ
1. বর্তমান ReadOn Admin (`https://readon.zoyelogy.net/admin.html`) খুলুন।
2. **Our Services** পেজে নতুন Service যোগ করুন।
3. Title: `মিস্ত্রি লাগবে — Mistry Lagbe` দিন। Description-এ সার্ভিসের সংক্ষিপ্ত বিবরণ লিখুন।
4. Button URL হিসেবে `https://readon.zoyelogy.net/mistry-lagbe/` দিন এবং Button Text `মিস্ত্রি খুঁজুন` দিন।
5. Publish/Save করুন। ReadOn-এর বর্তমান homepage dynamic Our Services API থেকে কার্ডটি দেখাবে।

## যাচাই ও পরীক্ষার সীমা
এই প্যাকেজে SQL migration স্থানীয় SQLite দিয়ে syntax/DDL হিসেবে পরীক্ষা করা হয়েছে এবং Worker/Frontend JavaScript syntax check করা হয়েছে। Cloudflare D1/Worker, Twilio SMS এবং Cloudinary credentials-সহ live end-to-end deployment এখানে চালানো হয়নি। Deploy করার পর test account দিয়ে registration, OTP, private document preview, booking state transitions ও admin permissions যাচাই করা আবশ্যক।
