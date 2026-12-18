# chad-move: Admin Setup (Supabase)

One-time setup for the cloud backend. All steps are in the Supabase dashboard; no terminal needed.

## 1. Create the database
SQL Editor → **New query** → paste [`supabase/migrations/20261218000000_init.sql`](../supabase/migrations/20261218000000_init.sql) → **Run**.

Creates `orgs`, `profiles`, `entries`, the private `photos` and `branding` buckets, and row-level security:

| Who | Can do |
|---|---|
| Anonymous | Nothing |
| Worker | Create own profile and entries; read only their own; cannot edit or delete synced entries |
| Admin | Read and delete all entries and photos |

## 2. Authentication
- **Sign In / Providers:** Email on; **Allow new users to sign up: off** (invite-only).
- **URL Configuration:** Site URL and Redirect URL = the GitHub Pages app URL.
- **Email delivery:** the built-in sender only reaches project team members and is rate-limited. Before a pilot, add a custom SMTP provider (Authentication → Emails → SMTP Settings); this also unlocks template edits, e.g. adding `{{ .Token }}` for 6-digit codes on home-screen installs.

## 3. Invite users
Authentication → Users → **Invite user** → enter the worker's email. They open the app, request a code, and complete a one-time profile.

## 4. Make yourself admin
After your first sign-in, run in SQL Editor (replace the email):
```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'YOUR_EMAIL');
```

## 5. Organization branding (optional)
1. `insert into public.orgs (name) values ('Org name') returning id;`
2. Storage → `branding` → upload the logo to folder `<org id>/logo.png`.
3. `update public.orgs set logo_path = '<org id>/logo.png' where id = '<org id>';`
4. `update public.profiles set org_id = '<org id>' where id in (...);`

Members of that org see its logo in the header; nobody else does. Use a client's logo only with their written permission.

## 6. Backups
The free plan has no automatic backups. Weekly: open the app as admin → Entries → **Backup** (JSON of all entries). Photos stay in the private `photos` bucket.

---
Author: Syeda M.
