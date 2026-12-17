import { MongoClient } from 'mongodb';

// One shared connection (reused across hot reloads and serverless calls).
export async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  if (!globalThis._mongo) {
    const promise = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 })
      .connect()
      .then(async (client) => {
        const db = client.db(process.env.MONGODB_DB || 'genexite_bot');
        await ensureIndexes(db);
        return db;
      });
    promise.catch(() => { globalThis._mongo = undefined; });
    globalThis._mongo = promise;
  }
  return globalThis._mongo;
}

export async function ensureIndexes(db) {
  await db.collection('qa').createIndex({ qaId: 1 }, { unique: true });
  await db.collection('contacts').createIndex({ waId: 1 }, { unique: true });
  await db.collection('messages').createIndex(
    { waMessageId: 1 },
    { unique: true, partialFilterExpression: { waMessageId: { $type: 'string' } } }
  );
  await db.collection('messages').createIndex({ waId: 1, at: -1 });
}
