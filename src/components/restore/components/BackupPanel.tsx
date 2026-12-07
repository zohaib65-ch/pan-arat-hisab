'use client';

import { useState } from 'react';
import { Archive, ArrowDown, Camera, Cloud, FolderOpen, Inbox, RotateCcw, Save } from 'lucide-react';
import { Button } from '../../ui/button';
import { NativeSelect } from '../../ui/native-select';
import { toBengaliNumber } from '../../../utils/bengali';
import {
  createLocalSnapshotBackup,
  exportFullBackupJson,
  handleBackupFileImport,
  restoreLocalSnapshotBackup,
} from '../restoreManager';
import { useBackupDiagnostics } from '../data/useRestoreData';
import { formatDeletedAt } from '../data/format';

export function BackupPanel() {
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  return (
    <section id="data-backup-export-panel" className="rounded-[10px] border-[1.5px] border-slate-300 bg-white p-4.5 shadow-sm">
      <div className="mb-3.5 flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h3 className="m-0 flex items-center gap-2 text-[17px] font-extrabold text-slate-900">
            <Archive className="size-5" aria-hidden /> সম্পূর্ণ ডেটা ব্যাকআপ, এক্সপোর্ট ও ইম্পোর্ট (IndexedDB + JSON)
          </h3>
          <p className="mt-1 text-[12.5px] text-slate-600">
            বড় ডেটাসেট (২,০০০+ কাঁচি ও হাজার হাজার টোকা) স্থায়ীভাবে IndexedDB-তে সংরক্ষিত হয়। নিরাপদ অফলাইন কপি রাখতে নিয়মিত JSON এক্সপোর্ট ডাউনলোড করুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" className="gap-1.5 font-extrabold" onClick={() => void exportFullBackupJson()}>
            <ArrowDown className="size-4" aria-hidden /> সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 border-green-300 bg-green-50 font-bold text-green-800"
            onClick={() => void createLocalSnapshotBackup()}
          >
            <Camera className="size-4" aria-hidden /> যাচাইকৃত লোকাল স্ন্যাপশট সেভ
          </Button>
        </div>
      </div>

      <StorageStats />

      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3">
        <div className="text-[12.5px] text-amber-900">
          <strong className="inline-flex items-center gap-1">
            <Inbox className="size-4" aria-hidden /> ব্যাকআপ ফাইল ইম্পোর্ট (Restore from JSON):
          </strong>{' '}
          পূর্বের সংরক্ষিত <code>.json</code> ব্যাকআপ ফাইল নির্বাচন করুন। ইম্পোর্টের আগে বর্তমান ডেটার একটি নিরাপত্তা স্ন্যাপশট স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে।
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-auto">
            <NativeSelect
              id="backup-import-mode"
              className="h-8.5 text-[12.5px]"
              value={importMode}
              onChange={(e) => setImportMode(e.target.value === 'replace' ? 'replace' : 'merge')}
            >
              <option value="merge">নিরাপদ মার্জ (পুরনো ও নতুন একত্র করুন)</option>
              <option value="replace">সম্পূর্ণ প্রতিস্থাপন (ব্যাকআপ দিয়ে রিপ্লেস)</option>
            </NativeSelect>
          </div>
          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 hover:bg-slate-50">
            <FolderOpen className="size-4" aria-hidden /> JSON ফাইল বাছুন
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleBackupFileImport(e.currentTarget, importMode)}
            />
          </label>
        </div>
      </div>

      <div>
        <div className="mb-2 text-[13px] font-extrabold text-slate-800">সংরক্ষিত যাচাইকৃত লোকাল ব্যাকআপ স্ন্যাপশট (IndexedDB)</div>
        <SnapshotList />
      </div>
    </section>
  );
}

function StorageStats() {
  const { status, stats } = useBackupDiagnostics();
  return (
    <div id="backup-storage-stats-box" className="mb-3.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-[12.5px] text-slate-700">
      {status === 'error' && !stats ? (
        'স্টোরেজ তথ্য লোড করা যায়নি।'
      ) : !stats ? (
        'স্টোরেজ তথ্য লোড হচ্ছে...'
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-2.5">
            <div><strong>মোট কাঁচি (সক্রিয়/মোট):</strong> {toBengaliNumber(stats.activeKachisCount)} / {toBengaliNumber(stats.kachisCount)} টি</div>
            <div><strong>মোট টোকা এন্ট্রি:</strong> {toBengaliNumber(stats.activeRowsCount)} / {toBengaliNumber(stats.rowsCount)} টি</div>
            <div><strong>পাইকার সংখ্যা:</strong> {toBengaliNumber(stats.customersCount)} জন</div>
            <div>
              <strong>LocalStorage (৫ MB সীমা):</strong> {toBengaliNumber(stats.localStorageUsedKB)} KB{' '}
              {stats.localStorageLimitReached ? (
                <span className="font-bold text-amber-700">(সীমা পূর্ণ — IndexedDB সক্রিয়)</span>
              ) : (
                <span className="text-green-700">(স্বাভাবিক)</span>
              )}
            </div>
            <div><strong>IndexedDB স্টোরেজ:</strong> {stats.idbUsedMB} MB / {stats.idbQuotaMB} MB</div>
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-2 border-t border-dashed border-slate-300 pt-2 text-xs">
            <span className="inline-flex items-center gap-1">
              <Save className="size-3.5" aria-hidden /> <strong>Local Storage / IndexedDB:</strong> সক্রিয় ও স্বয়ংক্রিয়ভাবে সংরক্ষিত (জিরো অটো-ডিলিট)
            </span>
            <span className="inline-flex items-center gap-1">
              <Cloud className="size-3.5" aria-hidden /> <strong>Cloud Backup:</strong> সংযুক্ত নয় (ডিভাইসের বাইরে কপি রাখতে JSON ব্যাকআপ ডাউনলোড করুন)
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function SnapshotList() {
  const { backups } = useBackupDiagnostics();
  if (!backups) {
    return <div id="local-backup-snapshots-list" className="text-[12.5px] text-slate-500">তালিকা লোড হচ্ছে...</div>;
  }
  return (
    <div id="local-backup-snapshots-list" className="text-[12.5px] text-slate-500">
      {backups.length === 0 ? (
        <div className="rounded-md bg-slate-50 p-2.5">
          এখনো কোনো ম্যানুয়াল স্ন্যাপশট তৈরি করা হয়নি। উপরে &quot;যাচাইকৃত লোকাল স্ন্যাপশট সেভ&quot; বাটনে ক্লিক করে সংরক্ষণ করতে পারেন।
        </div>
      ) : (
        backups.map((b) => (
          <div key={b.id} className="mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2">
            <div>
              <strong className="text-slate-900">{b.label}</strong>
              <span className="ml-2 text-slate-600">
                ({toBengaliNumber(b.summary.kachis)} কাঁচি, {toBengaliNumber(b.summary.rows)} এন্ট্রি, {toBengaliNumber(b.summary.customers)} পাইকার)
              </span>
              <div className="text-[11px] text-slate-500">সময়: {formatDeletedAt(b.createdAt, '')}</div>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="gap-1 border-blue-300 bg-blue-50 font-bold text-blue-700"
              onClick={() => void restoreLocalSnapshotBackup(b.id)}
            >
              <RotateCcw className="size-3.5" aria-hidden /> এই স্ন্যাপশট রিস্টোর
            </Button>
          </div>
        ))
      )}
    </div>
  );
}
