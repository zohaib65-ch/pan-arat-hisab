import { MongoClient, type Db } from 'mongodb';

const globalForMongo = globalThis as typeof globalThis & {
  __tokaHisabMongoClientPromise?: Promise<MongoClient> | null;
  __tokaHisabMongoIndexesPromise?: Promise<void> | null;
};

export function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);
}

export function getMongoDbName(): string {
  return (process.env.MONGODB_DB_NAME || 'toka_hisab_erp').trim() || 'toka_hisab_erp';
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection('arots').createIndex({ arotId: 1 }, { unique: true }),
    db.collection('arots').createIndex({ code: 1 }),
    db.collection('users').createIndex({ userId: 1 }, { unique: true }),
    db.collection('users').createIndex({ username: 1 }, { unique: true }),
    db.collection('users').createIndex({ arotId: 1, role: 1 }),
    db.collection('sessions').createIndex({ sessionId: 1 }, { unique: true }),
    db.collection('sessions').createIndex({ expiresAt: 1 }),
    db.collection('audit_logs').createIndex({ arotId: 1, timestamp: -1 }),
    db.collection('arot_module_data').createIndex({ arotId: 1 }, { unique: true }),
    db.collection('sync_events').createIndex({ arotId: 1, seq: 1 }, { unique: true }),
    db.collection('sync_events').createIndex({ arotId: 1, idempotencyKey: 1 }, { unique: true }),
    db.collection('backups').createIndex({ backupId: 1 }, { unique: true }),
    db.collection('backups').createIndex({ arotId: 1, createdAt: -1 }),
  ]);
}

export async function getMongoDb(): Promise<Db | null> {
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri) return null;

  if (!globalForMongo.__tokaHisabMongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
    });
    globalForMongo.__tokaHisabMongoClientPromise = client.connect().catch((err) => {
      globalForMongo.__tokaHisabMongoClientPromise = null;
      throw err;
    });
  }

  const client = await globalForMongo.__tokaHisabMongoClientPromise;
  const db = client.db(getMongoDbName());

  if (!globalForMongo.__tokaHisabMongoIndexesPromise) {
    globalForMongo.__tokaHisabMongoIndexesPromise = ensureIndexes(db).catch((err) => {
      globalForMongo.__tokaHisabMongoIndexesPromise = null;
      console.warn('[MongoDB] Index creation warning:', err);
    });
  }
  await globalForMongo.__tokaHisabMongoIndexesPromise;

  return db;
}

export async function getMongoHealth(): Promise<{
  provider: 'mongodb' | 'local-json';
  configured: boolean;
  connected: boolean;
  dbName: string;
  error?: string;
}> {
  const dbName = getMongoDbName();
  if (!isMongoConfigured()) {
    return {
      provider: 'local-json',
      configured: false,
      connected: false,
      dbName,
    };
  }
  try {
    const db = await getMongoDb();
    if (!db) {
      return { provider: 'local-json', configured: false, connected: false, dbName };
    }
    await db.command({ ping: 1 });
    return { provider: 'mongodb', configured: true, connected: true, dbName };
  } catch (err) {
    return {
      provider: 'mongodb',
      configured: true,
      connected: false,
      dbName,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
