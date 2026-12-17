// Connects your Meta app to your WhatsApp Business Account so real messages reach the webhook.
const { WHATSAPP_BUSINESS_ACCOUNT_ID: id, WHATSAPP_ACCESS_TOKEN: token, GRAPH_API_VERSION: v = 'v25.0' } = process.env;
if (!id || !token) throw new Error('Set WHATSAPP_BUSINESS_ACCOUNT_ID and WHATSAPP_ACCESS_TOKEN in .env.local');
const url = `https://graph.facebook.com/${v}/${id}/subscribed_apps`;
const headers = { Authorization: `Bearer ${token}` };
console.log('Subscribe:', await (await fetch(url, { method: 'POST', headers })).json());
console.log('Subscribed apps:', JSON.stringify(await (await fetch(url, { headers })).json()));
