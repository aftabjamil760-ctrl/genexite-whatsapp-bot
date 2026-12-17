import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await getDb();
  return Response.json(await db.collection('qa').find({}, { projection: { _id: 0 } }).sort({ qaId: 1 }).toArray());
}

export async function PATCH(request) {
  if (!request.headers.get('content-type')?.includes('application/json')) return new Response('JSON only', { status: 415 });
  const { qaId, answer, keywords, status } = await request.json();
  const set = {};
  if (typeof answer === 'string' && answer.trim()) set.answer = answer.trim().slice(0, 4000);
  if (typeof keywords === 'string') set.keywords = keywords.split('|').map((k) => k.trim()).filter(Boolean);
  if (status === 'confirm' || status === 'confirmed') set.status = status;
  if (typeof qaId !== 'string' || !Object.keys(set).length) return new Response('Nothing to update', { status: 400 });
  set.updatedAt = new Date();
  const db = await getDb();
  const result = await db.collection('qa').updateOne({ qaId }, { $set: set });
  return result.matchedCount ? Response.json({ ok: true }) : new Response('Not found', { status: 404 });
}
