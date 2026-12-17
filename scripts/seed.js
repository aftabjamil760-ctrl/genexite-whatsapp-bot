// Loads data/genexite_bot_seed.csv into MongoDB.
//   npm run seed            adds new rows; keeps your edits from the admin panel
//   npm run seed -- --force overwrites every row with the CSV
import { readFile } from 'node:fs/promises';
import { MongoClient } from 'mongodb';
import { parseSeed } from './parse.js';
import { ensureIndexes } from '../lib/db.js';

if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is missing in .env.local');
const force = process.argv.includes('--force');
const rows = parseSeed(await readFile(new URL('../data/genexite_bot_seed.csv', import.meta.url), 'utf8'));

const client = await new MongoClient(process.env.MONGODB_URI).connect();
try {
  const db = client.db(process.env.MONGODB_DB || 'genexite_bot');
  await ensureIndexes(db);
  const result = await db.collection('qa').bulkWrite(rows.map((row) => ({
    updateOne: {
      filter: { qaId: row.qaId },
      update: force ? { $set: row } : { $setOnInsert: row },
      upsert: true,
    },
  })));
  console.log(`CSV rows: ${rows.length}. Added: ${result.upsertedCount}. Updated: ${result.modifiedCount}.`);
} finally {
  await client.close();
}
