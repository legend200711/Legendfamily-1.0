OPTIONAL: A CLAUDE BRIDGE FOR THE LEGENDARY TWELVE

You don't need this. The easy way is to paste a key into the app: any assistant > Settings >
Assistant > AI connection. Use the bridge if you'd rather not keep an API key on your phone.

This small "bridge" runs on
Cloudflare, keeps the key secret, and passes messages between the app and Claude.
All of this can be done in a phone browser.

1. GET A CLAUDE API KEY
   Go to platform.claude.com, sign up, and add a small amount of prepaid credit.
   Leave auto-reload OFF, so you can never spend more than you put in.
   Create an API key and copy it. This is billed separately from a Claude subscription.

2. PUT THE BRIDGE ON CLOUDFLARE
   Make sure this "worker" folder is on your main branch on GitHub first.
   Go to dash.cloudflare.com and sign up (the free plan is enough).
   Workers & Pages > Create > Import a repository > choose Legendfamily-1.0.
     Project name:              legendary-twelve
     Root directory (or Path):  worker
     Deploy command:            npx wrangler deploy
   Deploy.

3. ADD THE TWO SECRETS
   Open the new worker > Settings > Variables and Secrets > Add. Type: Secret.
     ANTHROPIC_API_KEY    the key from step 1
     APP_PASSCODE         a long passcode you make up (letters and numbers, no spaces)
   Save and deploy. Never put either one in GitHub or in a chat.

4. CONNECT THE APP
   Copy the worker's address (https://legendary-twelve.SOMETHING.workers.dev).
   In the app: open any assistant > Settings > Assistant > AI connection.
   Choose "My Claude bridge", paste the address, type your passcode, tap Connect.
   Do this once on each device.

GOOD TO KNOW
- Cost: usually a cent or two per message. Watch it at platform.claude.com.
- At most about 20 messages a minute are allowed. Change "limit" in wrangler.toml.
- Anyone with your passcode can spend your credit. To lock them out, change APP_PASSCODE.
- If Claude can't be reached, the assistants fall back to offline answers.
- Sent to Claude: your chats, the facts the app has learned about you, shared memories and
  matching library notes. Anthropic keeps API data for 30 days with this model.
- Not sent: Legend's private profile and the Fallen center.
- Always answered on your device: crisis messages, care mode, reminders, timers, birthdays.
