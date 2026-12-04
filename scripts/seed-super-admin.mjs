import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { MongoClient } from 'mongodb';

const MODULES = [
  'dashboard',
  'toka',
  'kachi',
  'customer',
  'chalan',
  'kotiyan',
  'dag_somosti',
  'baki',
  'cash',
  'restore',
];

function createFullPermissionMatrix() {
  const matrix = {};
  for (const mod of MODULES) {
    matrix[mod] = {
      view: true,
      create: true,
      edit: true,
      delete: true,
      print: true,
      restore: true,
      manage: true,
    };
  }
  return matrix;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = 'true';
      }
    }
  }
  return args;
}

function loadDotEnvIfPresent() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const eqIdx = trimmed.indexOf('=');
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadDotEnvIfPresent();
  const args = parseArgs(process.argv.slice(2));

  let rl = null;
  const ask = async (promptText, fallback = '') => {
    if (!rl) rl = readline.createInterface({ input, output });
    const ans = (await rl.question(promptText)).trim();
    return ans || fallback;
  };

  try {
    const username = (
      args.username ||
      (await ask('Super Admin Username (e.g. superadmin): '))
    )
      .trim()
      .toLowerCase();

    if (!/^[a-zA-Z0-9._@-]{3,40}$/.test(username)) {
      throw new Error('Invalid username (min 3 chars, allowed: a-z, 0-9, . _ - @).');
    }

    const password =
      args.password || (await ask('Super Admin Password (min 8 chars): '));
    if (!password || password.length < 8) {
      throw new Error('Super Admin password must be at least 8 characters.');
    }

    const displayName = (
      args.name ||
      (await ask('Super Admin Display Name [প্ল্যাটফর্ম সুপার অ্যাডমিন]: ', 'প্ল্যাটফর্ম সুপার অ্যাডমিন'))
    ).trim();

    const now = new Date().toISOString();
    const superAdminUser = {
      userId: `usr_sa_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      arotId: null,
      username,
      displayName,
      mobile: '',
      role: 'platform_super_admin',
      status: 'active',
      permissions: createFullPermissionMatrix(),
      staffScope: { canViewAllStaff: true, allowedStaffNames: [] },
      assignedKachiIds: [],
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now,
    };

    const defaultArot = {
      arotId: 'arot_1',
      code: 'AROT-001',
      bismillahText: 'বিসমিল্লাহির রাহমানির রাহিম',
      name: 'বিসমিল্লাহ ও খাজা আজমির পান আড়ত',
      ownerName: 'হাজী মোহাম্মদ হারুন সওদাগর',
      phone: '০১৮১৯৬৪২৫২৭, ০১৭৯১৯৮০০০৯',
      address: 'মুনিরী মার্কেট, শাহ আমানত সেতু সংযোগ, এক কিলোমিটার, রাহাত্তারপুল, চট্টগ্রাম।',
      founder: 'আলহাজ্ব নুরুল ইসলাম সওদাগর',
      marka: 'H+N মার্কায় পান বিক্রয় করা হয়',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    // 1. Update local .data/auth-registry.json
    const dataDir = path.resolve(process.cwd(), '.data');
    const registryPath = path.resolve(dataDir, 'auth-registry.json');
    fs.mkdirSync(dataDir, { recursive: true });

    let registry = { version: 1, arots: [defaultArot], users: [], sessions: {}, auditLogs: [] };
    if (fs.existsSync(registryPath)) {
      try {
        registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
      } catch {
        // use fresh registry
      }
    }
    if (!Array.isArray(registry.arots) || registry.arots.length === 0) {
      registry.arots = [defaultArot];
    }
    if (!Array.isArray(registry.users)) registry.users = [];
    if (!Array.isArray(registry.auditLogs)) registry.auditLogs = [];

    const existingIdx = registry.users.findIndex((u) => u.username === username);
    if (existingIdx >= 0) {
      superAdminUser.userId = registry.users[existingIdx].userId;
      superAdminUser.createdAt = registry.users[existingIdx].createdAt || now;
      registry.users[existingIdx] = superAdminUser;
      console.log(`Updated existing Super Admin "${username}" in .data/auth-registry.json`);
    } else {
      registry.users.push(superAdminUser);
      console.log(`Seeded Super Admin "${username}" in .data/auth-registry.json`);
    }

    registry.auditLogs.push({
      id: `sec_audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: now,
      actorUserId: superAdminUser.userId,
      actorUsername: superAdminUser.username,
      actorName: superAdminUser.displayName,
      actorRole: 'platform_super_admin',
      targetArotId: null,
      action: 'BOOTSTRAP_SETUP',
      summary: 'CLI সিডার দিয়ে সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি/আপডেট করা হয়েছে।',
    });

    const tmp = `${registryPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(registry, null, 2), 'utf8');
    fs.renameSync(tmp, registryPath);

    // 2. Sync to MongoDB if MONGODB_URI is configured
    const mongoUri = (process.env.MONGODB_URI || '').trim();
    if (mongoUri) {
      const dbName = (process.env.MONGODB_DB_NAME || 'toka_hisab_erp').trim() || 'toka_hisab_erp';
      const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 8000 });
      await client.connect();
      try {
        const db = client.db(dbName);
        await db.collection('arots').updateOne(
          { arotId: defaultArot.arotId },
          { $setOnInsert: defaultArot },
          { upsert: true }
        );
        await db.collection('users').updateOne(
          { username: superAdminUser.username },
          { $set: superAdminUser },
          { upsert: true }
        );
        console.log(`Synced Super Admin "${username}" to MongoDB (${dbName})`);
      } finally {
        await client.close();
      }
    } else {
      console.log('MONGODB_URI not set — seeded local .data/auth-registry.json only.');
    }
  } finally {
    if (rl) rl.close();
  }
}

main().catch((err) => {
  console.error('Seeder failed:', err.message || err);
  process.exit(1);
});
