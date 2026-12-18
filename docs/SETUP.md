# chad-move: Setup

One-time setup to connect this app to your own backend. This copy ships unconnected: it stores nothing anywhere until you complete these steps.

## 1. Create a Supabase project
Create a project at supabase.com (or a self-hosted Supabase). Note its **Project URL** and **publishable (anon) key**: Project Settings → API Keys.

## 2. Create the database
SQL Editor → **New query** → paste [`supabase/migrations/20261218000000_init.sql`](../supabase/migrations/20261218000000_init.sql) → **Run**.

Creates `orgs`, `profiles`, `entries`, the private `photos` and `branding` buckets, and row-level security:

| Who | Can do |
|---|---|
| Anonymous | Nothing |
| Worker | Create own profile and entries; read only their own; cannot edit or delete synced entries |
| Admin | Read and delete all entries and photos |

## 3. Authentication
- **Sign In / Providers:** Email on; **Allow new users to sign up: off** (invite-only).
- **URL Configuration:** Site URL and Redirect URL = the URL where you host the app.
- **Email delivery:** the built-in sender only reaches project team members and is rate-limited. Before a pilot, add a custom SMTP provider (Authentication → Emails → SMTP Settings); this also unlocks template edits, e.g. adding `{{ .Token }}` for 6-digit codes on home-screen installs.

## 4. Invite users
Authentication → Users → **Invite user** → enter the worker's email. They open the app, request a code, and complete a one-time profile.

## 5. Make yourself admin
After your first sign-in, run in SQL Editor (replace the email):
```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'YOUR_EMAIL');
```

## 6. Organization branding (optional)
1. `insert into public.orgs (name) values ('Org name') returning id;`
2. Storage → `branding` → upload the logo to folder `<org id>/logo.png`.
3. `update public.orgs set logo_path = '<org id>/logo.png' where id = '<org id>';`
4. `update public.profiles set org_id = '<org id>' where id in (...);`

Members of that org see its logo in the header; nobody else does. Use a client's logo only with their written permission.

## 7. Connect the app
In `config.js`, set `url` to the Project URL and `key` to the publishable key, then host the files on any HTTPS static host. The publishable key is designed to be public; access is enforced by the row-level security from step 2. Never put a secret or service-role key in the app.

## 8. Optional: AI summaries
Summary mode calls the Gemini API with a key entered in the app's Settings. Review the provider's data-use terms with your IT/security team before enabling it for real work data; word-for-word mode works without it.

## 9. Backups
Automatic database backups depend on your Supabase plan. In addition, weekly: open the app as admin → Entries → **Backup** (JSON of all entries). Photos stay in the private `photos` bucket.

---
Author: Syeda M.
