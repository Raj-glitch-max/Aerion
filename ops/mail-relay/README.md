# Mail relay

AERION has no domain, so it cannot verify a sender with an email provider. This script lets the Cloudflare Worker send mail through the careers Gmail account instead. Notifications go to the founders. Applicants get a short confirmation.

Gmail allows 100 recipients a day for a personal account (Google's Apps Script quota). An application uses two. The script refuses to send confirmations after `MAX_CONFIRM_PER_DAY` so notifications to the founders are never starved.

## Set up (about 10 minutes, once)

1. Sign in to the careers Gmail account. Open <https://script.google.com> and create a project named `AERION mail relay`.
2. Replace the contents of `Code.gs` with the file from this folder.
3. Project Settings, Script properties. Add:
   - `RELAY_SECRET`: a long random string. Generate one with `openssl rand -hex 32`.
   - `ALLOWED_TO`: the founder inboxes that may receive notifications, comma separated.
   - `MAX_CONFIRM_PER_DAY`: optional. Leave it unset for 40.
4. In the editor, choose the function `authorize` and press Run. Google asks for permission to send email as this account. On the "unverified app" screen choose Advanced, then Go to AERION mail relay. This is your own script.
5. Deploy, New deployment, type Web app. Execute as: Me. Who has access: Anyone. Deploy, then copy the Web app URL. It ends in `/exec`.
6. Give the Worker the two values. Run these in the repo and paste each value when asked:

   ```
   npx wrangler secret put MAIL_RELAY_URL
   npx wrangler secret put MAIL_RELAY_SECRET
   ```

7. Check it end to end. Replace the placeholders with your own values:

   ```
   curl -sL -X POST "$MAIL_RELAY_URL" \
     -H 'Content-Type: text/plain' \
     -d '{"secret":"'"$RELAY_SECRET"'","id":"manual-test-001","kind":"notify","to":"careers.aerion@gmail.com","subject":"Relay test","text":"It works."}'
   ```

   You should get `{"ok":true}` and an email within a minute. Run `quotaLeft` in the editor to see what remains of today's limit.

## Changing the script later

Edit the code, then Deploy, Manage deployments, pencil icon, Version: New version, Deploy. The URL stays the same. Choosing "New deployment" creates a different URL and the Worker would keep calling the old one.

## When the business email arrives

Add it to `ALLOWED_TO` (comma separated). Nothing else in this folder changes.

## If the account or the script is ever lost

Mail from the forms stops, but nothing is lost: every submission is saved in Supabase first, and the Worker retries unsent notifications. Create the script again from this folder and update `MAIL_RELAY_URL`.
