// Sends a fake, correctly signed WhatsApp message to your local server.
//   npm run simulate -- "website ki price kya hai"
import crypto from 'node:crypto';

const text = process.argv[2] || 'salam';
const url = process.env.SIMULATE_URL || 'http://localhost:3000/api/webhook';
const from = '920000000000';
const body = JSON.stringify({
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ field: 'messages', value: {
    metadata: { phone_number_id: process.env.WHATSAPP_PHONE_NUMBER_ID },
    contacts: [{ wa_id: from, profile: { name: 'Test Client' } }],
    messages: [{ id: `wamid.test.${Date.now()}`, from, type: 'text', text: { body: text } }],
  } }] }],
});
const signature = 'sha256=' + crypto.createHmac('sha256', process.env.META_APP_SECRET || '').update(body).digest('hex');
const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': signature }, body });
console.log(res.status, await res.text());
