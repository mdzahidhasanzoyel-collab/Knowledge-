READON — PUSH NOTIFICATIONS + USER STATUS UPDATE

Included files:
1. index.js   — Main Worker backend, updated to import index2.js and trigger notifications.
2. index2.js  — Extended backend for Web Push subscription and Main Admin user status/delete APIs.

HOW TO APPLY
1. Open the existing GitHub repository.
2. Replace the root-level index.js with the index.js from this ZIP.
3. Replace the root-level index2.js with the index2.js from this ZIP.
4. Keep your existing public/sw.js, public/push.js, and the script tags already added to public/index.html and public/article.html.
5. Deploy the Cloudflare Worker after both files have been replaced.

IMPORTANT
- The SQL migration for users.is_active, notifications, and push_subscriptions is assumed to have already been run. Do not run it again.
- VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT must remain configured in Cloudflare Worker Variables/Secrets. Never paste the private key into GitHub or frontend files.
- This ZIP does not contain any VAPID private key or other secret values.
- The additional .pub, .sig, and .ctfb uploads were not included because they are not required by these two backend files.

FEATURES IN THIS UPDATE
- Browser push notifications to all stored subscriptions.
- Notifications for newly approved/manual-created accounts, first article publication, new comments, comment replies, and reviews.
- Duplicate article publication notifications are prevented by a stable event key.
- Main Admin-only user activation, deactivation, and deletion APIs.
- Inactive users cannot log in; their public writer profiles and published articles are hidden from public APIs, public stats, and sitemap.

NOTE
The ZIP contains the two backend files uploaded for this task. It does not replace other frontend files in your repository.
