import { getSafeStorage, storageService } from '../services/storage/storageService';
import type { Kachi } from '../types/index';

export function runStorageDiagnostics() {
  const storage = getSafeStorage();
  console.log('--- STORAGE DIAGNOSTICS START ---');
  if (!storage) {
    console.error('CRITICAL: LocalStorage is NOT available in this environment!');
    return;
  }

  const allKeys = [
    'dainik_toka_kachis_v1',
    'dainik_toka_customers_v1',
    'dainik_toka_customer_seq_v1',
    'dainik_toka_due_ledgers_v1',
    'dainik_toka_cash_receipts_v1',
    'dainik_toka_cash_expenses_v1',
    'dainik_toka_kotiyans_v1',
    'dainik_toka_audit_logs_v1',
    'dainik_toka_staff_list_v1',
    'dainik_toka_active_author_v1',
    'dainik_toka_sync_queue_v1'
  ];

  let totalBytes = 0;
  console.log('STORAGE KEYS & SIZES:');
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key) continue;
    const val = storage.getItem(key) || '';
    const keyBytes = (key.length + val.length) * 2; // UTF-16 in memory/browser
    totalBytes += keyBytes;
    const isOurKey = allKeys.includes(key) || key.startsWith('dainik_toka_');
    console.log(`- [${isOurKey ? 'APP' : 'OTHER'}] Key: "${key}" | Length: ${val.length} chars (~${(keyBytes / 1024).toFixed(2)} KB)`);
  }

  console.log(`TOTAL STORAGE USED: ~${(totalBytes / 1024).toFixed(2)} KB (${(totalBytes / (1024 * 1024)).toFixed(4)} MB)`);
  console.log(`ESTIMATED BROWSER QUOTA: ~5.00 MB to 10.00 MB (Used: ${((totalBytes / (5 * 1024 * 1024)) * 100).toFixed(2)}% of standard 5MB)`);

  // Test QuotaExceededError
  try {
    const testKey = '__test_quota_probe__';
    storage.setItem(testKey, '12345');
    storage.removeItem(testKey);
    console.log('QUOTA PROBE: PASSED - No QuotaExceededError detected.');
  } catch (err) {
    console.error('QUOTA PROBE: FAILED with error:', err);
  }

  // Check Kachis
  const kachis = storageService.getKachis();
  console.log(`CURRENT IN-MEMORY KACHIS: ${kachis.length}`);
  const totalRows = kachis.reduce((sum: number, k: Kachi) => sum + (k.rows?.length || 0), 0);
  console.log(`TOTAL ROWS ACROSS ALL KACHIS: ${totalRows}`);

  // Check Customers
  const customers = storageService.getCustomers();
  console.log(`CURRENT IN-MEMORY CUSTOMERS: ${customers.length}`);

  console.log('--- STORAGE DIAGNOSTICS END ---');
}
