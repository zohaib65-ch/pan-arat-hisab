'use client';

import { CloudStatusIcon, LocalStatusIcon } from '@/src/services/storage/saveStatusIcons';
import { useViewVersion } from '@/src/lib/viewStore';
import { callGlobal } from '../../lib/globalActions';
import { HeaderAuthArea } from './HeaderAuthArea';
import { HeaderNavTabs } from './HeaderNavTabs';
import { getHeaderBrandModel } from './navigation';

export function AppHeader() {
  return (
      <header id="main-app-nav" className="app-nav mb-4.5 flex w-full min-w-0 flex-col gap-3 print:hidden!">
        <div className="flex w-full min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm sm:px-4 lg:flex-row lg:items-center lg:gap-4">
          <HeaderBrand />
          <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-center lg:ml-auto lg:w-auto lg:justify-end lg:gap-2.5">
            <SaveStatusPill />
            <HeaderAuthArea />
          </div>
        </div>
        <div
          id="super-admin-inspection-banner"
          className="no-print hidden flex-wrap items-center justify-between gap-3 rounded-lg border-[1.5px] border-slate-300 px-4 py-2.5 print:hidden!"
        />
        <HeaderNavTabs />
      </header>
  );
}

/** Logo + arot name / platform title (model set by navigation.ts). */
function HeaderBrand() {
  useViewVersion('header-auth');
  const { title, subtitle } = getHeaderBrandModel();
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div
        translate="no"
        className="brand-logo notranslate flex size-10 shrink-0 sm:size-11 select-none items-center justify-center rounded-xl bg-gradient-to-br from-[#166534] to-[#14532d] text-[19px] font-extrabold text-white shadow-sm"
      >
        পান
      </div>
      <div className="min-w-0">
        <h1 className="brand-title truncate text-lg font-extrabold leading-tight tracking-tight text-[#14532d] sm:text-[21px]">
          {title || 'টোকা হিসাব'}
        </h1>
        {subtitle && <p className="brand-subtitle mt-0.5 truncate text-[12.5px] font-semibold text-green-700">{subtitle}</p>}
      </div>
    </div>
  );
}

/** Local / cloud save pill — badge classes and texts are updated by saveStatusService. */
function SaveStatusPill() {
  return (
        <div
          id="header-save-status-area" suppressHydrationWarning
          className="save-status-container inline-flex h-9 shrink-0 cursor-pointer select-none items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full max-sm:w-full max-sm:[&_.status-pill]:min-w-0! border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold transition-colors hover:border-slate-300 hover:bg-white"
          title="লাইভ সেভ ও সিঙ্ক স্থিতি (বিস্তারিত জানতে ক্লিক করুন)"
          onClick={() => callGlobal('openSaveStatusModal')}
        >
          <div id="status-local-badge" className="status-pill status-pill-local status-saved text-[11.5px] sm:text-xs gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]">
            <span id="status-local-icon" suppressHydrationWarning className="status-icon inline-flex items-center justify-center shrink-0"><LocalStatusIcon /></span>
            <span id="status-local-text">Local Save সফল</span>
          </div>
          <span className="status-divider text-[#cbd5e1] font-light text-[13px] [user-select:none]">|</span>
          <div id="status-cloud-badge" className="status-pill status-pill-cloud status-cloud-notconnected text-[11.5px] sm:text-xs gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]">
            <span id="status-cloud-icon" suppressHydrationWarning className="status-icon inline-flex items-center justify-center shrink-0"><CloudStatusIcon /></span>
            <span id="status-cloud-text">Cloud Not Connected</span>
          </div>
        </div>
  );
}
