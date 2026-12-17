import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await getDb();
  const list = await db.collection('contacts')
    .find({}, { projection: { _id: 0 } }).sort({ needsHuman: -1, lastMessageAt: -1 }).limit(100).toArray();
  return Response.json(list);
}

// "Give back to bot": clears human-needed, pause and opt-out.
export async function PATCH(request) {
  if (!request.headers.get('content-type')?.includes('application/json')) return new Response('JSON only', { status: 415 });
  const { waId } = await request.json();
  if (typeof waId !== 'string') return new Response('waId required', { status: 400 });
  const db = await getDb();
  await db.collection('contacts').updateOne({ waId }, { $set: { needsHuman: false, optedOut: false }, $unset: { pausedUntil: '', lastError: '' } });
  return Response.json({ ok: true });
}
