import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 3105;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const DATA_DIR = path.join(process.cwd(), '.data');
const REGISTRY_PATH = path.join(DATA_DIR, 'auth-registry.json');
const AROT_DATA_DIR = path.join(DATA_DIR, 'arot-data');
const SYNC_DIR = path.join(DATA_DIR, 'sync-events');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

const backupRegistry = fs.existsSync(REGISTRY_PATH)
  ? fs.readFileSync(REGISTRY_PATH, 'utf8')
  : null;

function cleanTestArtifacts() {
  if (backupRegistry !== null) {
    fs.writeFileSync(REGISTRY_PATH, backupRegistry, 'utf8');
  }
  for (const dir of [AROT_DATA_DIR, SYNC_DIR, BACKUP_DIR]) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (f.includes('arot_1') || f.includes('arot_2')) {
        fs.rmSync(path.join(dir, f), { recursive: true, force: true });
      }
    }
  }
}

async function waitForServer(proc) {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server start timeout')), 20000);
    proc.stdout.on('data', (d) => {
      const s = d.toString();
      if (s.includes('Ready') || s.includes(String(PORT))) {
        clearTimeout(timer);
        setTimeout(resolve, 400);
      }
    });
    proc.stderr.on('data', (d) => process.stderr.write(d));
  });
}

async function run() {
  // Start with a clean registry for the test server, restoring the existing one in finally
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(
    REGISTRY_PATH,
    JSON.stringify(
      {
        version: 1,
        arots: [
          {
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
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
        users: [],
        sessions: {},
        auditLogs: [],
      },
      null,
      2
    ),
    'utf8'
  );

  console.log('1. Starting Next.js production server for full integration test...');
  const srv = spawn('./node_modules/.bin/next', ['start', '-p', String(PORT), '-H', '127.0.0.1'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    // Production refuses to issue sessions without a strong SESSION_SECRET; give the test server one.
    env: { ...process.env, SESSION_SECRET: process.env.SESSION_SECRET || randomBytes(32).toString('hex') },
  });

  try {
    await waitForServer(srv);

    // 1. Health & UI check
    const rHome = await fetch(`${BASE_URL}/`);
    assert.equal(rHome.status, 200);
    const homeHtml = await rHome.text();
    assert.ok(homeHtml.includes('বিসমিল্লাহ ও খাজা আজমির পান আড়ত'), 'Title missing');
    assert.ok(homeHtml.includes('id="view-toka"'), 'Toka view missing');
    assert.ok(homeHtml.includes('id="view-chalan"'), 'Chalan view missing');
    assert.ok(homeHtml.includes('id="view-kotiyan"'), 'Kotiyan view missing');

    const rHealth = await fetch(`${BASE_URL}/api/health`);
    assert.equal(rHealth.status, 200);
    const health = await rHealth.json();
    assert.equal(health.ok, true);
    assert.ok(health.database && health.database.provider, 'Database health missing');
    console.log('   ✓ Health & UI shell verified:', health.database);

    // 2. First-run bootstrap & Super Admin login
    const rBoot = await fetch(`${BASE_URL}/api/auth/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        superAdminName: 'Super Owner',
        superAdminUsername: 'superowner',
        superAdminPassword: 'superpassword123',
        arotAdminName: 'Harun Admin',
        arotAdminUsername: 'harun_admin',
        arotAdminPassword: 'harunpassword123',
        arotAdminMobile: '01819642527',
      }),
    });
    assert.equal(rBoot.status, 200);

    const rAdminLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'harun_admin', password: 'harunpassword123' }),
    });
    assert.equal(rAdminLogin.status, 200);
    const adminAuth = await rAdminLogin.json();
    assert.ok(adminAuth.token, 'Admin token missing');
    console.log('   ✓ Bootstrap & Arot Admin login verified');

    // 3. Multi-tenant isolation check (arot_1 admin cannot access arot_2)
    const rCrossTenant = await fetch(`${BASE_URL}/api/arots/arot_2/data/toka`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    assert.equal(rCrossTenant.status, 403, 'Cross-tenant access must be blocked');
    console.log('   ✓ Multi-tenant isolation (403 on cross-arot) verified');

    // 4. Create Staff user & verify Kotiyan-to-Baki guard + RBAC
    const rCreateStaff = await fetch(`${BASE_URL}/api/arots/arot_1/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({
        displayName: 'Staff One',
        mobile: '01700000001',
        username: 'staff_one',
        password: 'staffpassword123',
        role: 'staff',
      }),
    });
    assert.equal(rCreateStaff.status, 200);

    const rStaffLogin = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'staff_one', password: 'staffpassword123' }),
    });
    assert.equal(rStaffLogin.status, 200);
    const staffAuth = await rStaffLogin.json();

    const rStaffKotiyanToBaki = await fetch(`${BASE_URL}/api/arots/arot_1/data/baki`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${staffAuth.token}`,
      },
      body: JSON.stringify({ transferType: 'kotiyan_to_baki', payload: {} }),
    });
    assert.equal(rStaffKotiyanToBaki.status, 403, 'Staff Kotiyan-to-Baki must be blocked');
    console.log('   ✓ RBAC & Staff security guards verified');

    // 5. Accounting module data save & read (Toka + Baki)
    const sampleKachis = [
      {
        id: 'k_test_1',
        name: 'খুলনা ১',
        date: '04/12/2026',
        bepariName: 'রহিম ব্যাপারী',
        rows: [
          {
            id: 'r_1',
            customerName: 'করিম পাইকার',
            qty: 2.5,
            rate: 1200,
            total: 3000,
          },
        ],
      },
    ];
    const rSaveToka = await fetch(`${BASE_URL}/api/arots/arot_1/data/toka`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({ action: 'edit', payload: sampleKachis }),
    });
    assert.equal(rSaveToka.status, 200);

    const rReadToka = await fetch(`${BASE_URL}/api/arots/arot_1/data/toka`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    assert.equal(rReadToka.status, 200);
    const readToka = await rReadToka.json();
    assert.equal(readToka.data[0].rows[0].total, 3000);
    console.log('   ✓ Accounting module persistence verified');

    // 6. Offline/Online Sync + Idempotency deduplication
    const syncPayload = {
      items: [
        {
          queueId: 'sq_1',
          idempotencyKey: 'kachi_k_test_1_v1_CREATE_1',
          entityType: 'kachi',
          entityId: 'k_test_1',
          action: 'CREATE',
          data: sampleKachis[0],
          timestamp: new Date().toISOString(),
          clientTimestamp: Date.now(),
          status: 'pending',
          retryCount: 0,
          version: 1,
        },
      ],
    };
    const rSync1 = await fetch(`${BASE_URL}/api/arots/arot_1/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify(syncPayload),
    });
    assert.equal(rSync1.status, 200);
    const syncRes1 = await rSync1.json();
    assert.deepEqual(syncRes1.syncedQueueIds, ['sq_1']);
    assert.equal(syncRes1.skippedDuplicateIds.length, 0);

    // Repeat same idempotencyKey -> must deduplicate
    const rSync2 = await fetch(`${BASE_URL}/api/arots/arot_1/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify(syncPayload),
    });
    assert.equal(rSync2.status, 200);
    const syncRes2 = await rSync2.json();
    assert.deepEqual(syncRes2.skippedDuplicateIds, ['sq_1']);
    console.log('   ✓ Offline/Online sync & idempotency verified');

    // 7. Database Backup & Recovery
    const rBkpCreate = await fetch(`${BASE_URL}/api/arots/arot_1/backup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({ action: 'create', label: 'Pre-Deploy Backup' }),
    });
    assert.equal(rBkpCreate.status, 200);
    const bkpCreated = await rBkpCreate.json();
    assert.ok(bkpCreated.backup.backupId);

    // Overwrite toka data then restore from backup
    await fetch(`${BASE_URL}/api/arots/arot_1/data/toka`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({ action: 'edit', payload: [] }),
    });

    const rBkpRestore = await fetch(`${BASE_URL}/api/arots/arot_1/backup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({ action: 'restore', backupId: bkpCreated.backup.backupId }),
    });
    assert.equal(rBkpRestore.status, 200);

    const rReadAfterRestore = await fetch(`${BASE_URL}/api/arots/arot_1/data/toka`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    const restoredToka = await rReadAfterRestore.json();
    assert.equal(restoredToka.data.length, 1);
    assert.equal(restoredToka.data[0].id, 'k_test_1');
    console.log('   ✓ Database backup & recovery verified');

    console.log('\nALL INTEGRATION TESTS PASSED!');
  } finally {
    cleanTestArtifacts();
    srv.kill('SIGTERM');
  }
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  cleanTestArtifacts();
  process.exit(1);
});
