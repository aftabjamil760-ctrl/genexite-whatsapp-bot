// Try a question and see which answer MongoDB would give. Nothing is sent on WhatsApp.
// GET /api/admin/ask?q=price
import { getDb } from '@/lib/db';
import { chooseReply, loadRows } from '@/lib/bot';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const q = new URL(request.url).searchParams.get('q') || '';
  const { row, reply, score, matched, held } = chooseReply(q, await loadRows(await getDb()));
  return Response.json({
    question: q, matched, matchedId: matched ? row.qaId : null, intent: row?.intent, score: Math.round(score * 10) / 10,
    heldBecauseUnconfirmed: held, answer: reply?.answer || 'Database is empty. Run npm run seed.',
  });
}
