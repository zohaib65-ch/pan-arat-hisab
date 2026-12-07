'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useViewVersion } from '@/src/lib/viewStore';
import { cn } from '@/src/lib/utils';
import { callGlobal } from '../../lib/globalActions';
import { NAV_TABS } from './data/navTabs';
import { getHeaderBrandModel } from './navigation';

// `.active` and inline display are toggled by navigation.ts (switchView / tab permissions).
const TAB_CLASS =
  'tab-btn inline-flex min-h-10 shrink-0 cursor-pointer select-none items-center justify-center gap-1.75 whitespace-nowrap rounded-lg border border-transparent px-3.5 py-2 text-[14px] font-bold leading-tight text-slate-600 [touch-action:pan-x] transition-colors hover:bg-white hover:text-[#14532d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803d] [&.active]:border-[#14532d] [&.active]:bg-[#15803d] [&.active]:font-extrabold [&.active]:text-white [&.active]:shadow-[0_2px_6px_rgba(21,128,61,0.24)] max-md:px-3 max-md:text-[13.5px]';
const BADGE_CLASS =
  'tab-badge inline-flex items-center justify-center rounded-full bg-slate-200 px-1.75 py-[1.5px] text-[11.5px] font-extrabold tabular-nums text-slate-700 [.tab-btn.active_&]:bg-white [.tab-btn.active_&]:text-[#14532d]';
const SCROLL_BTN_CLASS =
  'nav-scroll-btn hidden size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white text-[#14532d] shadow-sm transition-colors hover:border-[#15803d] hover:bg-[#15803d] hover:text-white max-md:w-8';

const SCROLL_BUTTONS = [
  { id: 'nav-scroll-left', dir: 'left', Icon: ChevronLeft, title: 'বাম দিকে স্ক্রল করুন' },
  { id: 'nav-scroll-right', dir: 'right', Icon: ChevronRight, title: 'ডান দিকে স্ক্রল করুন' },
] as const;

export function HeaderNavTabs() {
  useViewVersion('header-auth');
  const { isPlatformConsole } = getHeaderBrandModel();
  const [left, right] = SCROLL_BUTTONS.map(({ id, dir, Icon, title }) => (
    <button key={id} type="button" id={id} className={SCROLL_BTN_CLASS} onClick={() => callGlobal('scrollNavTabs', dir)} title={title} aria-label={title}>
      <Icon className="size-4" aria-hidden />
    </button>
  ));

  return (
    <nav className={cn('nav-right-wrap w-full min-w-0', isPlatformConsole && 'hidden')} aria-label="প্রধান ফিচার নেভিগেশন">
      <div className="nav-tabs-container relative flex w-full min-w-0 items-center gap-2">
        {left}
        <div
          id="nav-tabs"
          className="nav-tabs flex w-full min-w-0 flex-auto items-center gap-1.5 overflow-x-auto overflow-y-hidden scroll-smooth overscroll-x-contain rounded-xl border border-slate-200 bg-slate-50 p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {NAV_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              id={tab.id}
              className={cn(TAB_CLASS, tab.defaultActive && 'active')}
              onClick={() => callGlobal('switchView', tab.view)}
              style={tab.hiddenByDefault ? { display: 'none' } : undefined}
            >
              <tab.icon className="size-4" aria-hidden />
              <span>{tab.label}</span>
              {tab.badgeId && (
                <span
                  id={tab.badgeId}
                  className={cn(BADGE_CLASS, tab.dangerBadge && 'bg-red-600 text-white')}
                  style={tab.dangerBadge ? { display: 'none' } : undefined}
                >
                  ০
                </span>
              )}
            </button>
          ))}
        </div>
        {right}
      </div>
    </nav>
  );
}
