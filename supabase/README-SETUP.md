# Barberia Nera — Supabase setup

## 1. Create the cloud project
1. Go to https://supabase.com/dashboard and sign in.
2. Choose **New project**. Name it `barberia-nera`.
3. Choose a strong database password; save it privately. Never commit it or send it in chat.
4. Choose a European region if available and convenient for Tunisia. Wait for provisioning.

## 2. Create the database
1. Supabase → **SQL Editor** → **New query**.
2. Open `supabase/schema.sql` in this repository and copy all SQL into the editor.
3. Click **Run**. Check Table Editor for profiles, appointments, appointment_change_requests, loyalty_ledger and rewards.
4. Keep Row Level Security enabled. Do not add public read policies to customer tables.

## 3. Connect the website
1. Supabase → **Project Settings → API** (or **API Keys**).
2. Copy the Project URL and the publishable/anon public key.
3. In GitHub, edit `js/supabase-config.js` on branch `feature/customer-accounts-supabase`; replace the two placeholders.
4. Never use the `service_role`/secret key in this file. Never publish database passwords, Resend keys or cron secrets.

## 4. Email verification and password recovery
1. Supabase → **Authentication → URL Configuration**.
2. Set Site URL to `https://barberianera.github.io`.
3. Add Redirect URL `https://barberianera.github.io/account.html`.
4. Review **Authentication → Email** templates. The default sender has testing restrictions; for reliable customer delivery configure a custom SMTP sender (provider limits/pricing apply).

## 5. Google sign-in
1. Open https://console.cloud.google.com/ and create/select a Google Cloud project.
2. Configure the OAuth consent screen, then create an OAuth Client ID of type **Web application**.
3. In Supabase → **Authentication → Providers → Google**, copy the callback URL shown there.
4. Add that callback URL as an **Authorized redirect URI** in Google Cloud.
5. Paste the Google Client ID and Client Secret into the Supabase Google provider settings and enable it. Do not commit the client secret to GitHub.
6. Add `https://barberianera.github.io` as an authorized JavaScript origin if Google requests it.

## 6. Publish
The account page will be `https://barberianera.github.io/account.html` after the feature branch is merged into `main`. Verify the feature branch first.

## 7. Booking integration is a separate required step
The current booking form uses the existing Google Apps Script / Google Sheets workflow. This account dashboard reads the private Supabase `appointments` table. They are intentionally not joined by exposing the spreadsheet to browsers.

Before real appointments appear in customer dashboards, update the trusted booking backend to:
- Require and validate the signed-in customer's Supabase access token server-side.
- Derive the customer UUID from the verified token; never trust a customer_id sent by the browser.
- Insert the appointment with that verified UUID.
- Keep availability checks and double-booking prevention on the trusted backend.
- Import legacy bookings only after safely matching them to verified accounts.

Never commit customer names, emails, phone numbers, booking exports or Google Sheet contents. If Apps Script needs a secret, use Script Properties or a private backend secret store, not public source code.

## 7A. Optional account-linked bookings (Google Apps Script)

The updated browser booking page sends the current Supabase access token only when a customer is signed in. Guest booking remains available. The Apps Script backend verifies any supplied token against Supabase Auth and takes the customer UUID only from the verified response; it never trusts a browser-supplied customer ID.

1. Open the Apps Script project attached to the existing bookings spreadsheet.
2. Replace the contents of `Code.gs` with the complete source in `apps-script/Code.gs` from this branch.
3. In Apps Script, open **Project Settings → Script Properties** and add:
   - `SUPABASE_PUBLISHABLE_KEY` = the project's public publishable key (the same public key used by the website).
   - `SUPABASE_SERVICE_ROLE_KEY` = the project's service-role/secret key. This key is server-only: store it only in Script Properties. Never put it in source files, GitHub, or the browser.
4. Save the script, then **Deploy → Manage deployments → Edit** the existing Web App deployment, select **New version**, and deploy. Keep the same Web App access setting currently used by the public booking page.
5. Test a guest booking first. Then sign into a verified customer account on the website and test a second booking. Confirm both appear in the Google Sheet, and only the signed-in booking appears in that customer's Supabase dashboard.

For signed-in bookings, the script writes the spreadsheet row and upserts the linked Supabase appointment. If the Supabase sync fails, it removes the just-added spreadsheet row and reports that the booking was not saved. Guest bookings are saved to Google Sheets only. This cross-service workflow is not a distributed database transaction; verify test bookings before announcing the feature.

The public Apps Script source contains no customer records or secret keys. Script Properties are private to the Apps Script project. Do not paste the service-role key into chat.

## 8. Loyalty and change requests
Customers can read their own ledger and submit cancellation/rescheduling requests. They cannot award themselves points, change appointment status or directly edit bookings. A trusted admin process must review requests and award points.

## 9. Appointment email reminders
The schema includes `reminder_sent_at` for a server-side scheduled reminder job. Activate this only after booking sync and email delivery are configured. Use a Supabase Edge Function/Cron or private backend with server-side secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `RESEND_API_KEY` (or another SMTP provider). Send reminders for confirmed appointments about 24 hours ahead, then set `reminder_sent_at`. Never send reminders from browser JavaScript.

## Current implementation status
This branch adds the account page, Supabase browser authentication integration, RLS-protected schema and setup guide. Login is not live until you create the Supabase project, run the SQL, configure the public browser URL/key, email settings and Google OAuth. Existing Google Sheets bookings are not yet synchronized.

## 10. Deploy the appointment reminder function
The repository includes `supabase/functions/send-appointment-reminders/index.ts`. Deploy it from a local terminal with the Supabase CLI after linking your project:

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY RESEND_API_KEY=YOUR_RESEND_API_KEY REMINDER_CRON_SECRET=CHOOSE_A_LONG_RANDOM_SECRET REMINDER_FROM_EMAIL="Barberia Nera <reminders@YOUR_VERIFIED_DOMAIN>"
supabase functions deploy send-appointment-reminders
```

Schedule an hourly POST request to the deployed function URL `https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-appointment-reminders`, with header `x-cron-secret: YOUR_REMINDER_CRON_SECRET`. Use Supabase Cron or another trusted scheduler. Keep the cron secret in the scheduler's secret store, not in GitHub. Resend requires a verified sending domain/address; its own plan and sending limits apply. Test with a confirmed appointment before enabling the schedule.
