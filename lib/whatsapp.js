import crypto from 'node:crypto';

/** Meta signs every webhook with your App Secret. Reject anything else. */
export function verifySignature(rawBody, header, secret) {
  if (!secret || !header?.startsWith('sha256=')) return false;
  const expected = Buffer.from('sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex'));
  const got = Buffer.from(header);
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

export async function sendText(to, body) {
  if (process.env.DRY_RUN === 'true') {
    console.log(`[DRY_RUN] to ${to}: ${body}`);
    return null;
  }
  const version = process.env.GRAPH_API_VERSION || 'v25.0';
  const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { preview_url: true, body } }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`WhatsApp send failed (${res.status}): ${JSON.stringify(data.error || data)}`);
  return data.messages?.[0]?.id || null;
}
