'use client';

import type { ReactNode } from 'react';
import { Check, Cloud, Hourglass, RefreshCw, Save, X } from 'lucide-react';
import { toBengaliNumber } from '../../../utils/bengali';
import { useSaveStatus } from '../../../services/storage/saveStatusIcons';

function StatusCard({ icon, title, status, rows, footer }: { icon: ReactNode; title: string; status: ReactNode; rows: [string, ReactNode][]; footer?: ReactNode }) {
  return (
    <div className="rounded-lg border-[1.5px] border-slate-200 bg-slate-50 px-3.5 py-3">
      <div className="mb-1.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[14.5px] font-extrabold text-slate-900">
          {icon} {title}
        </div>
        <div>{status}</div>
      </div>
      <div className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12.5px] text-slate-600">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <span className="font-semibold">{label}</span>
            <span>{value}</span>
          </div>
        ))}
      </div>
      {footer}
    </div>
  );
}

const ICON = 'inline size-3.5 align-[-0.125em]';

/** Body of #modal-save-status-info. */
export function SaveStatusModalContent() {
  const s = useSaveStatus();

  const localStatus =
    s.localStatus === 'saved' ? (
      <span className="font-extrabold text-green-700"><Check className={ICON} aria-hidden /> সফলভাবে সংরক্ষিত ও সক্রিয়</span>
    ) : s.localStatus === 'saving' ? (
      <span className="font-extrabold text-amber-700"><Hourglass className={ICON} aria-hidden /> সংরক্ষণ প্রক্রিয়া চলমান...</span>
    ) : (
      <span className="font-extrabold text-red-700"><X className={ICON} aria-hidden /> সংরক্ষণ ব্যর্থ হয়েছে</span>
    );

  const cloudStatus = !s.isOnline ? (
    <span className="font-bold text-orange-600">অফলাইন — ক্লাউড সিঙ্ক অপেক্ষমাণ</span>
  ) : !s.isCloudConnected ? (
    <span className="font-bold text-slate-500">Cloud Not Connected (কোনো রিমোট ক্লাউড সার্ভার সংযুক্ত নেই)</span>
  ) : s.cloudStatus === 'synced' ? (
    <span className="font-extrabold text-green-700"><Check className={ICON} aria-hidden /> Cloud Save সফল</span>
  ) : s.cloudStatus === 'syncing' ? (
    <span className="font-extrabold text-blue-600"><RefreshCw className={ICON} aria-hidden /> সিঙ্ক হচ্ছে...</span>
  ) : (
    <span className="font-extrabold text-red-700"><X className={ICON} aria-hidden /> ক্লাউড সিঙ্ক ব্যর্থ</span>
  );

  return (
    <div className="flex flex-col gap-3.5 text-[13.5px] leading-relaxed">
      <StatusCard
        icon={<Save className="size-4" aria-hidden />}
        title="Local Storage & IndexedDB"
        status={localStatus}
        rows={[
          ['স্টোরেজ প্রযুক্তি:', 'ব্রাউজার LocalStorage + Transactional IndexedDB (জিরো ডাটা লস)'],
          ['সর্বশেষ লোকাল সেভ:', s.localLastSavedTime || 'সেশন লোড সম্পন্ন'],
          ['অফলাইন সক্রিয়তা:', 'ইন্টারনেট না থাকলেও সমস্ত হিসাব নির্বিঘ্নে সংরক্ষিত থাকবে।'],
        ]}
        footer={
          s.localError && (
            <div className="mt-2.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-800">
              <strong>ত্রুটি:</strong> {s.localError}
            </div>
          )
        }
      />
      <StatusCard
        icon={<Cloud className="size-4" aria-hidden />}
        title="Cloud Database Sync"
        status={cloudStatus}
        rows={[
          [
            'নেটওয়ার্ক স্থিতি:',
            s.isOnline ? <span className="font-bold text-green-600">সংযুক্ত (অনলাইন)</span> : <span className="font-bold text-orange-600">সংযোগ বিচ্ছিন্ন (অফলাইন)</span>,
          ],
          ['ক্লাউড সংযোগ:', s.isCloudConnected ? 'রিমোট ডাটাবেজ সংযুক্ত' : 'কোনো রিমোট ক্লাউড সার্ভার সংযুক্ত নেই (Local-First)'],
          ['অপেক্ষমাণ কিউ:', `${toBengaliNumber(s.pendingQueueCount)} টি পরিবর্তন কিউতে জমা`],
        ]}
        footer={
          !s.isCloudConnected ? (
            <CloudNotice />
          ) : (
            s.cloudStatus === 'error' &&
            s.cloudError && (
              <div className="mt-2.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-800">
                <strong>ত্রুটি:</strong> <span className="break-words font-mono">{s.cloudError}</span>
              </div>
            )
          )
        }
      />
    </div>
  );
}

function CloudNotice() {
  return (
    <div className="mt-2.5 rounded-md bg-slate-100 px-2.5 py-2 text-xs text-slate-700">
      <strong>সতর্কতা ও স্বচ্ছতা:</strong> রিমোট ক্লাউড ডাটাবেজ বর্তমানে সংযুক্ত না থাকায় ক্লাউড স্ট্যাটাসে স্পষ্টভাবে <strong>Cloud Not Connected</strong> প্রদর্শিত হচ্ছে। কোনো অবাস্তব বা ভুল &quot;Cloud Save সফল&quot; বার্তা দেওয়া হয় না।
    </div>
  );
}
