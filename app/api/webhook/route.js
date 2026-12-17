import { getDb } from '@/lib/db';
import { handleWebhook } from '@/lib/bot';
import { verifySignature } from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

// Meta calls this once when you save the webhook URL.
export async function GET(request) {
  const q = new URL(request.url).searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === token) {
    return new Response(q.get('hub.challenge'), { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

// Every incoming message arrives here.
export async function POST(request) {
  const raw = await request.text();
  if (!verifySignature(raw, request.headers.get('x-hub-signature-256'), process.env.META_APP_SECRET)) {
    return new Response('Invalid signature', { status: 401 });
  }
  let body;
  try { body = JSON.parse(raw); } catch { return new Response('Bad JSON', { status: 400 }); }
  try {
    const results = await handleWebhook(await getDb(), body);
    return Response.json({ results });
  } catch (err) {
    console.error(err);
    return new Response('Server error', { status: 500 }); // Meta will retry
  }
}
