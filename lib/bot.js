import { findAnswer, looksLikeAutoReply, FALLBACK_ID } from './matcher.js';
import { sendText } from './whatsapp.js';

const HOUR = 3600 * 1000;

export const loadRows = (db) => db.collection('qa').find({ active: { $ne: false } }).toArray();

/** Picks the reply for a text. Unconfirmed answers are replaced by the fallback. */
export function chooseReply(text, rows, sendUnconfirmed = process.env.SEND_UNCONFIRMED === 'true') {
  const result = findAnswer(text, rows);
  const fallback = rows.find((r) => r.qaId === FALLBACK_ID) || null;
  const held = result.matched && result.row.status !== 'confirmed' && !sendUnconfirmed;
  return { ...result, held, reply: held ? fallback : result.row };
}

function messageText(msg) {
  if (msg.type === 'text') return msg.text?.body || '';
  if (msg.type === 'button') return msg.button?.text || '';
  if (msg.type === 'interactive') return msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || '';
  return ''; // image, voice note, etc.
}

export async function handleIncoming(db, msg, profileName, send = sendText) {
  if (!msg?.from || msg.type === 'reaction' || msg.type === 'system') return 'ignored';
  const waId = msg.from;
  const text = messageText(msg);
  const now = new Date();
  const messages = db.collection('messages');
  const contacts = db.collection('contacts');

  // Meta may deliver the same message twice: the unique index stops a second reply.
  try {
    await messages.insertOne({ waMessageId: msg.id, waId, direction: 'in', type: msg.type, text, at: now });
  } catch (err) {
    if (err.code === 11000) return 'duplicate';
    throw err;
  }

  const contact = await contacts.findOneAndUpdate(
    { waId },
    { $set: { lastMessageAt: now, lastText: text, ...(profileName && { name: profileName }) }, $setOnInsert: { createdAt: now } },
    { upsert: true, returnDocument: 'after' }
  );

  if (contact.optedOut) return 'opted_out';
  if (contact.pausedUntil && contact.pausedUntil > now) return 'paused';
  if (looksLikeAutoReply(text)) return 'auto_reply_ignored';

  const sent = await messages.countDocuments({ waId, direction: 'out', by: 'bot', at: { $gt: new Date(now - HOUR) } });
  if (sent >= Number(process.env.MAX_REPLIES_PER_HOUR || 10)) {
    await contacts.updateOne({ waId }, { $set: { needsHuman: true } });
    return 'rate_limited';
  }

  const { reply, row, held } = chooseReply(text, await loadRows(db));
  if (!reply) throw new Error('No answers in the database. Run: npm run seed');

  const isFallback = reply.qaId === FALLBACK_ID;
  const flags = {};
  if (isFallback || row.intent === 'human_handoff') flags.needsHuman = true;
  if (row.intent === 'human_handoff') flags.pausedUntil = new Date(+now + Number(process.env.HUMAN_PAUSE_HOURS || 12) * HOUR);
  if (row.intent === 'not_interested') flags.optedOut = true;
  if (held) flags.needsHuman = true;

  // Do not repeat "a team member will reply" again and again.
  if (isFallback && contact.lastFallbackAt && now - contact.lastFallbackAt < 6 * HOUR) {
    await contacts.updateOne({ waId }, { $set: flags });
    return 'fallback_suppressed';
  }

  const id = await send(waId, reply.answer);
  await messages.insertOne({
    ...(id && { waMessageId: id }), waId, direction: 'out', by: 'bot', qaId: reply.qaId, text: reply.answer, at: new Date(),
  });
  if (isFallback) flags.lastFallbackAt = now;
  if (Object.keys(flags).length) await contacts.updateOne({ waId }, { $set: flags });
  return `replied:${reply.qaId}`;
}

/** Coexistence only: you replied from the phone, so the bot steps back for this client. */
export async function handleEcho(db, echo) {
  if (!echo?.to) return;
  const hours = Number(process.env.HUMAN_PAUSE_HOURS || 12);
  await db.collection('contacts').updateOne(
    { waId: echo.to },
    { $set: { pausedUntil: new Date(Date.now() + hours * HOUR), needsHuman: false }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true }
  );
}

export async function handleWebhook(db, body, send = sendText) {
  const results = [];
  for (const entry of body?.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      // Ignore events for other numbers on the same account.
      const ours = process.env.WHATSAPP_PHONE_NUMBER_ID;
      if (ours && value.metadata?.phone_number_id && value.metadata.phone_number_id !== ours) continue;
      if (change.field === 'smb_message_echoes') {
        for (const echo of value.message_echoes || []) await handleEcho(db, echo);
      }
      if (change.field !== 'messages') continue;
      for (const msg of value.messages || []) {
        const name = value.contacts?.find((c) => c.wa_id === msg.from)?.profile?.name;
        try {
          results.push(await handleIncoming(db, msg, name, send));
        } catch (err) {
          console.error('Message failed:', err.message);
          await db.collection('contacts').updateOne({ waId: msg.from }, { $set: { needsHuman: true, lastError: err.message } });
          results.push('failed');
        }
      }
    }
  }
  return results;
}
