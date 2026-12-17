// Tests the message flow with a small in-memory stand-in for MongoDB (no server needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSeed } from '../scripts/parse.js';
import { handleWebhook, chooseReply } from '../lib/bot.js';

const rows = parseSeed(readFileSync(new URL('../data/genexite_bot_seed.csv', import.meta.url), 'utf8'));

const matches = (doc, filter) => Object.entries(filter).every(([k, v]) => {
  if (v?.$gt !== undefined) return doc[k] > v.$gt;
  if (v?.$ne !== undefined) return doc[k] !== v.$ne;
  return doc[k] === v;
});

function collection(docs = []) {
  const update = (filter, change, upsert) => {
    let doc = docs.find((d) => matches(d, filter));
    if (!doc) {
      if (!upsert) return null;
      docs.push((doc = { ...filter, ...change.$setOnInsert }));
    }
    return Object.assign(doc, change.$set);
  };
  return {
    docs,
    async insertOne(doc) {
      if (doc.waMessageId && docs.some((d) => d.waMessageId === doc.waMessageId)) throw Object.assign(new Error('dup'), { code: 11000 });
      docs.push({ ...doc });
    },
    async findOneAndUpdate(f, change, o) { return { ...update(f, change, o?.upsert) }; },
    async updateOne(f, change, o) { update(f, change, o?.upsert); },
    async countDocuments(f) { return docs.filter((d) => matches(d, f)).length; },
    find: (f) => ({ toArray: async () => docs.filter((d) => matches(d, f)) }),
  };
}

function setup() {
  const all = { qa: collection(structuredClone(rows)), messages: collection(), contacts: collection() };
  const sent = [];
  let n = 0;
  const say = async (text, { from = '923001112222', id = `in-${++n}` } = {}) =>
    (await handleWebhook(
      { collection: (name) => all[name] },
      { entry: [{ changes: [{ field: 'messages', value: { messages: [{ id, from, type: 'text', text: { body: text } }] } }] }] },
      async (to, body) => { sent.push({ to, body }); return `out-${sent.length}`; }
    ))[0];
  const echo = (to) => handleWebhook(
    { collection: (name) => all[name] },
    { entry: [{ changes: [{ field: 'smb_message_echoes', value: { message_echoes: [{ to }] } }] }] }
  );
  return { say, echo, sent, contact: () => all.contacts.docs[0] };
}

test('replies with the database answer, once per message', async () => {
  const bot = setup();
  assert.equal(await bot.say('salam', { id: 'x' }), 'replied:QA001');
  assert.equal(await bot.say('salam', { id: 'x' }), 'duplicate');
  assert.equal(bot.sent.length, 1);
});

test('unconfirmed answers are held back unless allowed', async () => {
  assert.equal(chooseReply('price', rows, false).reply.qaId, 'QA045');
  assert.equal(chooseReply('price', rows, true).reply.qaId, 'QA026');
  const bot = setup();
  assert.equal(await bot.say('website price'), 'replied:QA045');
  assert.equal(bot.contact().needsHuman, true);
});

test('fallback is not repeated', async () => {
  const bot = setup();
  assert.equal(await bot.say('qwerty'), 'replied:QA045');
  assert.equal(await bot.say('zxcvb'), 'fallback_suppressed');
});

test('opt-out is respected', async () => {
  const bot = setup();
  assert.equal(await bot.say('not interested'), 'replied:QA041');
  assert.equal(await bot.say('salam'), 'opted_out');
});

test('human handoff and phone replies pause the bot', async () => {
  const a = setup();
  await a.say('I want to talk to a person');
  assert.equal(await a.say('salam'), 'paused');
  const b = setup();
  await b.echo('923001112222');
  assert.equal(await b.say('salam'), 'paused');
});

test('auto-replies are ignored and loops are limited', async () => {
  const bot = setup();
  assert.equal(await bot.say('Thank you for contacting us'), 'auto_reply_ignored');
  for (let i = 0; i < 10; i++) await bot.say('salam');
  assert.equal(await bot.say('salam'), 'rate_limited');
});
