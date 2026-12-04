'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';

interface NavTabItem {
  id: string;
  view: string;
  icon: string;
  label: string;
  badgeId?: string;
  defaultActive?: boolean;
  hiddenByDefault?: boolean;
  dangerBadge?: boolean;
}

const NAV_TABS: NavTabItem[] = [
  { id: 'tab-super-admin-btn', view: 'super_admin', icon: '🏢', label: 'সুপার অ্যাডমিন কনসোল', hiddenByDefault: true },
  { id: 'tab-dashboard-btn', view: 'dashboard', icon: '📊', label: 'লাইভ ড্যাশবোর্ড' },
  { id: 'tab-toka-btn', view: 'toka', icon: '📝', label: 'দৈনিক টোকা', defaultActive: true },
  { id: 'tab-customer-btn', view: 'customer', icon: '👥', label: 'পাইকারের লিস্ট', badgeId: 'nav-customer-count' },
  { id: 'tab-kotiyan-btn', view: 'kotiyan', icon: '📑', label: 'খতিয়ান' },
  { id: 'tab-chalan-btn', view: 'chalan', icon: '🚚', label: 'চালান', badgeId: 'nav-chalan-count' },
  { id: 'tab-dag-somosti-btn', view: 'dag_somosti', icon: '🍃', label: 'পানের দাগ সমষ্টি' },
  { id: 'tab-baki-btn', view: 'baki', icon: '💰', label: 'বাকি হিসাব', badgeId: 'nav-baki-count' },
  { id: 'tab-cash-btn', view: 'cash', icon: '📖', label: 'ক্যাশ খাতা', badgeId: 'nav-cash-count' },
  { id: 'tab-restore-btn', view: 'restore', icon: '♻️', label: 'Restore', badgeId: 'nav-restore-count', dangerBadge: true },
  { id: 'tab-users-btn', view: 'users', icon: '🔐', label: 'ব্যবহারকারী ও অনুমতি', hiddenByDefault: true },
];

export function AppHeader() {
  return (
    <>
      <div
        id="super-admin-inspection-banner"
        className="no-print hidden items-center justify-between gap-3 flex-wrap px-4 py-2.5 border-[1.5px] border-slate-300 rounded-lg mb-3.5 print:hidden!"
      />

      <header className="app-nav gap-3 flex flex-col pb-3.5 [border-bottom:1px_solid_#e2e8f0] mb-4.5 w-full max-w-full min-w-0 print:hidden!" id="main-app-nav">
        <div className="brand-area gap-3 flex items-center w-full min-w-0">
          <div
            translate="no"
            className="brand-logo notranslate w-[42px] h-[42px] rounded-lg bg-[#15803d] text-white flex items-center justify-center text-[20px] font-extrabold shrink-0 overflow-hidden whitespace-nowrap select-none w-9.5 h-9.5 bg-[#14532d] text-[#ffffff] rounded-lg flex items-center justify-center font-extrabold text-[20px] shrink-0"
          >
            পান
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 sm:gap-3 flex-wrap">
              <div className="brand-title text-[16.5px] sm:text-[19px] font-bold sm:font-extrabold text-[#14532d] leading-[1.2] text-[22px] font-extrabold text-[#14532d] tracking-[-0.01em] leading-[1.2]">
                বিসমিল্লাহ ও খাজা আজমির পান আড়ত
              </div>

              <div
                id="header-save-status-area"
                className="save-status-container flex-wrap gap-1 sm:gap-1.5 py-1 px-3 gap-2 inline-flex items-center bg-[#ffffff] [border:1.5px_solid_#e2e8f0] [&&]:rounded-[9999px] text-[12px] font-bold [box-shadow:0_1px_3px_rgba(0,0,0,0.04)] cursor-pointer [user-select:none] [transition:background-color_0.15s_ease,border-color_0.15s_ease] align-middle whitespace-nowrap shrink-0 box-border h-8 hover:bg-[#f8fafc] hover:border-[#cbd5e1] hover:[box-shadow:0_2px_6px_rgba(0,0,0,0.08)]"
                title="লাইভ সেভ ও সিঙ্ক স্থিতি (বিস্তারিত জানতে ক্লিক করুন)"
                onClick={() => callGlobal('openSaveStatusModal')}
              >
                <div id="status-local-badge" className="status-pill status-pill-local status-saved text-[11.5px] sm:text-xs gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]">
                  <span id="status-local-icon" className="status-icon inline-flex items-center justify-center shrink-0">
                    <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <span id="status-local-text">Local Save সফল</span>
                </div>
                <span className="status-divider text-[#cbd5e1] font-light text-[13px] [user-select:none]">|</span>
                <div id="status-cloud-badge" className="status-pill status-pill-cloud status-cloud-notconnected text-[11.5px] sm:text-xs gap-1.25 inline-flex items-center whitespace-nowrap [&.status-pill-local]:min-w-30 [&&.status-pill-cloud]:min-w-33.75 [&.status-saving]:text-[#b45309] [&&.status-saved]:text-[#15803d] [&&&.status-error]:text-[#b91c1c] [&&&&.status-cloud-notconnected]:text-[#64748b] [&&&&.status-cloud-offline]:text-[#c2410c] [&&&&.status-cloud-syncing]:text-[#2563eb] [&&&&&.status-cloud-synced]:text-[#15803d] [&&&&&&.status-cloud-error]:text-[#b91c1c]">
                  <span id="status-cloud-icon" className="status-icon inline-flex items-center justify-center shrink-0">
                    <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                      <path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0-4 7h1a5 5 0 0 0 4.54 4.95" />
                      <line x1={2} y1={2} x2={22} y2={22} />
                    </svg>
                  </span>
                  <span id="status-cloud-text">Cloud Not Connected</span>
                </div>
              </div>
            </div>

            <div className="brand-subtitle text-[11.5px] sm:text-[12.5px] text-slate-600 font-medium sm:font-semibold mt-0.5 text-[13px] text-[#166534] font-semibold">
              প্রোঃ হাজী মোহাম্মদ হারুন সওদাগর • প্রতিষ্ঠাতা: আলহাজ্ব নুরুল ইসলাম সওদাগর
            </div>
            <div
              id="header-auth-user-area"
              className="no-print hidden items-center gap-2 flex-wrap mt-1.5 print:hidden!"
            />
          </div>
        </div>

        <nav className="nav-right-wrap flex items-center w-full max-w-full min-w-0" aria-label="প্রধান ফিচার নেভিগেশন">
          <div className="nav-tabs-container gap-2 relative flex items-center w-full max-w-full min-w-0 box-border">
            <Button
              variant="unstyled"
              size="none"
              className="nav-scroll-btn nav-scroll-btn-left p-0 hidden items-center justify-center shrink-0 w-9 h-10 rounded-lg bg-[#ffffff] [border:1.5px_solid_#cbd5e1] text-[#14532d] [box-shadow:0_1px_4px_rgba(15,23,42,0.08)] cursor-pointer z-5 [transition:background-color_0.15s_ease,color_0.15s_ease,border-color_0.15s_ease] [user-select:none] hover:bg-[#15803d] hover:border-[#15803d] hover:text-[#ffffff] active:bg-[#14532d] active:text-[#ffffff] focus-visible:[outline:2px_solid_#15803d] focus-visible:outline-offset-2 max-md:w-8 max-md:h-10"
              id="nav-scroll-left"
              onClick={() => callGlobal('scrollNavTabs', 'left')}
              title="বাম দিকে স্ক্রল করুন"
              aria-label="Scroll left"
            >
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </Button>

            <div className="nav-tabs p-1.5 gap-1.75 flex-[1_1_auto] min-w-0 flex items-center bg-[#f8fafc] rounded-[10px] [border:1px_solid_#e2e8f0] overflow-x-auto overflow-y-hidden [-webkit-overflow-scrolling:touch] overscroll-x-contain scrollbar-none scroll-smooth w-full max-w-full box-border [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:h-0 max-md:p-1.25 max-md:gap-1.5" id="nav-tabs">
              {NAV_TABS.map((tab) => (
                <Button
                  key={tab.id}
                  variant="unstyled"
                  size="none"
                  id={tab.id}
                  className={`tab-btn text-[12.5px] sm:text-[13.5px] font-semibold sm:font-bold ${tab.defaultActive ? 'active' : ''} py-2 px-3.75 gap-1.75 inline-flex items-center justify-center min-h-10 text-[14px] font-bold font-[inherit] leading-[1.2] text-[#334155] bg-[#ffffff] [border:1px_solid_#e2e8f0] [&&]:rounded-[7px] cursor-pointer [transition:background-color_0.15s_ease,color_0.15s_ease,border-color_0.15s_ease] whitespace-nowrap shrink-0 [touch-action:pan-x] [user-select:none] hover:text-[#14532d] hover:bg-[#f0fdf4] hover:border-[#86efac] [&.active]:bg-[#15803d] [&.active]:text-[#ffffff] [&.active]:border-[#14532d] [&.active]:font-extrabold [&.active]:[box-shadow:0_2px_6px_rgba(21,128,61,0.24)] focus-visible:[outline:2px_solid_#15803d] focus-visible:outline-offset-2 max-md:py-2 max-md:px-3.25 max-md:min-h-10.5 max-md:text-[13.5px]`}
                  onClick={() => callGlobal('switchView', tab.view)}
                  style={tab.hiddenByDefault ? { display: 'none' } : undefined}
                >
                  <span className="tab-icon [.tab-btn_&]:text-[15px] [.tab-btn_&]:leading-none [.tab-btn_&]:inline-flex [.tab-btn_&]:items-center">{tab.icon}</span>
                  <span>{tab.label}</span>
                  {tab.badgeId && (
                    <span
                      className="tab-badge py-[1.5px] px-1.75 inline-flex items-center justify-center text-[11.5px] font-extrabold [font-variant-numeric:tabular-nums] rounded-[999px] bg-[#f1f5f9] text-[#334155] [.tab-btn.active_&]:bg-[#ffffff] [.tab-btn.active_&]:text-[#14532d]"
                      id={tab.badgeId}
                      style={
                        tab.dangerBadge
                          ? { display: 'none', background: '#dc2626', color: '#ffffff' }
                          : undefined
                      }
                    >
                      ০
                    </span>
                  )}
                </Button>
              ))}
            </div>

            <Button
              variant="unstyled"
              size="none"
              className="nav-scroll-btn nav-scroll-btn-right p-0 hidden items-center justify-center shrink-0 w-9 h-10 rounded-lg bg-[#ffffff] [border:1.5px_solid_#cbd5e1] text-[#14532d] [box-shadow:0_1px_4px_rgba(15,23,42,0.08)] cursor-pointer z-5 [transition:background-color_0.15s_ease,color_0.15s_ease,border-color_0.15s_ease] [user-select:none] hover:bg-[#15803d] hover:border-[#15803d] hover:text-[#ffffff] active:bg-[#14532d] active:text-[#ffffff] focus-visible:[outline:2px_solid_#15803d] focus-visible:outline-offset-2 max-md:w-8 max-md:h-10"
              id="nav-scroll-right"
              onClick={() => callGlobal('scrollNavTabs', 'right')}
              title="ডান দিকে স্ক্রল করুন"
              aria-label="Scroll right"
            >
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Button>
          </div>
        </nav>
      </header>
    </>
  );
}
