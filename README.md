# Genexite WhatsApp Bot (Next.js + MongoDB)

Client message → Meta WhatsApp Cloud API → your `/api/webhook` → answer picked from MongoDB → reply sent.
No OpenAI, Gemini or any other AI. MongoDB stores the answers; `lib/matcher.js` picks one by keywords, sample questions and small typos. It does not "think": if a question matches nothing, the client is told a team member will reply and the chat shows **needs you** in `/admin`.

## What you need
Node.js 20.9+, a Facebook account, a phone number, MongoDB Atlas, and an HTTPS host.

## Step 0: decide which number to use (do this first)
| Option | What happens |
|---|---|
| **A. New SIM (recommended)** | Use it only for the bot. Your current WhatsApp stays as it is. |
| **B. Move your current number** | You must delete its WhatsApp account first. The phone app stops working on that number. |
| **C. Coexistence (app and bot on one number)** | Needs a WhatsApp Business app number and onboarding through a Meta Solution Partner / Tech Provider. You cannot switch it on from the normal API Setup page. |

The new number must receive an SMS or call for the code. With C, also subscribe to the `smb_message_echoes` webhook field: when you reply from your phone, the bot stays quiet for 12 hours for that client.

You can do steps 1 to 7 with Meta's free **test number** before choosing.

## Step 1: run the project
```bash
npm install
cp .env.example .env.local     # Windows: copy .env.example .env.local
npm test
```

## Step 2: MongoDB (MONGODB_URI)
1. Open https://cloud.mongodb.com, sign up, create a **Free** cluster.
2. **Database Access** → Add New Database User → username and password, role "Read and write to any database".
3. **Network Access** → Add IP Address. For testing add your own IP. For Vercel use `0.0.0.0/0` (any IP), so make the password long and random.
4. **Database** → Connect → Drivers → copy the string into `MONGODB_URI` and put your password in it. Encode special characters (`@` becomes `%40`).
5. Set `ADMIN_PASSWORD` in `.env.local`, then load the answers:
```bash
npm run seed
```

## Step 3: test on your computer (no Meta needed)
Put any text in `META_APP_SECRET` and keep `DRY_RUN=true`.
```bash
npm run dev
# second terminal:
npm run simulate -- "clinic website banate hain?"
```
The reply is printed in the first terminal. Open http://localhost:3000/admin (any username, your admin password).
The test client is `920000000000`. It gets at most 10 replies per hour.

## Step 4: create the Meta app
1. Open https://business.facebook.com and create a business portfolio (your business name, your name, email).
2. Open https://developers.facebook.com/apps, register as a developer if asked, click **Create App**.
3. Choose the **WhatsApp** use case and select your business portfolio.
4. Click **Start using the API** to reach **API Setup**. Create or select a WhatsApp Business Account.
5. Copy into `.env.local`:
   - **Phone number ID** → `WHATSAPP_PHONE_NUMBER_ID` (this is an ID, not the phone number)
   - **WhatsApp Business Account ID** → `WHATSAPP_BUSINESS_ACCOUNT_ID`
6. For the test number, add your own WhatsApp under **To** (recipient list) and verify the code.
7. **App settings → Basic** → **App secret** → Show → `META_APP_SECRET`.

## Step 5: permanent access token
The token shown on API Setup is temporary. Make a permanent one:
1. https://business.facebook.com/latest/settings → **System users** → **Add**, role **Admin**.
2. **Assign assets** → your app → **Manage app** (full control). Assign your WhatsApp account too, with full control.
3. **Generate token** → select the app → expiry **Never** → tick `whatsapp_business_messaging`, `whatsapp_business_management`, `business_management`.
4. Copy it now (shown once) → `WHATSAPP_ACCESS_TOKEN`.

Never share this token or commit `.env.local`.

## Step 6: put it online (HTTPS)
1. Push the folder to a **private** GitHub repository (`.env.local` is ignored).
2. https://vercel.com → **Add New → Project** → import it.
3. **Settings → Environment Variables**: add everything from `.env.local`, with `DRY_RUN=false`.
4. Deploy, and note your address, for example `https://your-app.vercel.app`.

Vercel's free Hobby plan is for non-commercial use, so a business bot should be on a paid plan or another Node host (`npm run build && npm start`).

For a quick test without deploying, a tunnel such as ngrok or Cloudflare Tunnel to port 3000 also works.

## Step 7: connect the webhook
1. Make up a long random text for `WHATSAPP_VERIFY_TOKEN` (set it on the host too, then redeploy).
2. developers.facebook.com → your app → **WhatsApp → Configuration** → Webhook → **Edit**:
   - Callback URL: `https://your-app.vercel.app/api/webhook`
   - Verify token: the same text
3. **Verify and save**, then under Webhook fields **Subscribe** to `messages`.
4. Connect the app to your WhatsApp account (without this, real messages may never arrive):
```bash
npm run subscribe
```
5. Send "salam" from your verified phone to the test number. With `DRY_RUN=false` you get the reply.

## Step 8: go live with your real number
1. **WhatsApp → API Setup → Add phone number**: enter display name "Genexite", category, and verify the number by SMS or call. Meta reviews the display name.
2. If the number shows as not registered, register it once (choose your own 6 digit PIN and keep it):
```bash
curl -X POST "https://graph.facebook.com/v25.0/PHONE_NUMBER_ID/register" \
  -H "Authorization: Bearer ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d '{"messaging_product":"whatsapp","pin":"YOUR_6_DIGIT_PIN"}'
```
3. Update `WHATSAPP_PHONE_NUMBER_ID` on the host with the new number's ID and redeploy.
4. **App settings → Basic**: Privacy Policy URL `https://your-app.vercel.app/privacy`, Terms URL `.../terms`. Edit those two pages so they are true for you. Then **publish** the app (Live mode).
5. Add a payment method for the WhatsApp account in Meta billing.
6. Business verification (Business settings → Security Centre) raises sending limits and needs business documents.

## Step 9: confirm your answers (important)
In your CSV, 16 answers have status `confirm`, including **prices, timeline, payment and discount**. The bot does **not** send them until you confirm them; the client gets the "team member will reply" message instead.
Open `/admin`, read each one, correct it, press **Save and confirm**.
(Or set `SEND_UNCONFIRMED=true` to send all of them as they are.)

## Message cost
Since 1 October 2026 Meta charges for API replies after a free allowance, reported as 1,000 per number per month. Partners quote about USD 0.015 per message for Pakistan after that. Check Meta's current rate card: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing

## How the bot behaves
| Situation | Action |
|---|---|
| "not interested", "stop" | Sends one goodbye, then stays silent for that number |
| Asks for a person | Replies, marks **needs you**, pauses 12 hours |
| No match, photo or voice note | Fallback message at most once in 6 hours, marks **needs you** |
| Another business's auto-reply | Ignored (common phrases only) |
| Same message delivered twice | Answered once |
| Many messages | Max 10 bot replies per number per hour |

The bot only answers people who message you. Do not use this API number for unsolicited bulk outreach: business-initiated messages need opt-in and approved templates.

## Add or change answers
Edit in `/admin`, or edit the CSV and run `npm run seed` (adds new rows only). `npm run seed -- --force` overwrites admin edits with the CSV.
Urdu and Hindi script keywords are in `lib/extraKeywords.js`. Answers are sent as written in the CSV (English).

## API: ask MongoDB directly
`GET /api/admin/ask?q=price` (admin login) returns the matched answer without sending anything.

## Troubleshooting
| Problem | Check |
|---|---|
| Webhook will not verify | URL ends with `/api/webhook`, token is identical, redeployed after adding variables |
| Dashboard test works, real messages do not | `npm run subscribe`, app published, `messages` field subscribed |
| 401 in logs | `META_APP_SECRET` is wrong |
| Send error 190 | Token expired: make the permanent one (step 5) |
| Send error 131030 | Test number: recipient is not in your allowed list |
| "No answers in the database" | `npm run seed` with the same `MONGODB_URI` and `MONGODB_DB` as the host |

## Tested / not tested
Matching, message flow (with an in-memory stand-in for the database), production build, webhook verification, signature check and admin login were tested. A real MongoDB server and real Meta messaging were **not**: do steps 2 and 7 to check them.
