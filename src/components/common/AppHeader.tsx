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
        className="no-print hidden items-center justify-between gap-3 flex-wrap px-4 py-2.5 border-[1.5px] border-slate-300 rounded-lg mb-3.5"
      />

      <header className="app-nav" id="main-app-nav">
        <div className="brand-area">
          <div
            translate="no"
            className="brand-logo notranslate w-[42px] h-[42px] rounded-lg bg-[#15803d] text-white flex items-center justify-center text-[20px] font-extrabold shrink-0 overflow-hidden whitespace-nowrap select-none"
          >
            পান
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 sm:gap-3 flex-wrap">
              <div className="brand-title text-[16.5px] sm:text-[19px] font-bold sm:font-extrabold text-[#14532d] leading-[1.2]">
                বিসমিল্লাহ ও খাজা আজমির পান আড়ত
              </div>

              <div
                id="header-save-status-area"
                className="save-status-container flex-wrap gap-1 sm:gap-1.5"
                title="লাইভ সেভ ও সিঙ্ক স্থিতি (বিস্তারিত জানতে ক্লিক করুন)"
                onClick={() => callGlobal('openSaveStatusModal')}
              >
                <div id="status-local-badge" className="status-pill status-pill-local status-saved text-[11.5px] sm:text-xs">
                  <span id="status-local-icon" className="status-icon">
                    <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <span id="status-local-text">Local Save সফল</span>
                </div>
                <span className="status-divider">|</span>
                <div id="status-cloud-badge" className="status-pill status-pill-cloud status-cloud-notconnected text-[11.5px] sm:text-xs">
                  <span id="status-cloud-icon" className="status-icon">
                    <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                      <path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0-4 7h1a5 5 0 0 0 4.54 4.95" />
                      <line x1={2} y1={2} x2={22} y2={22} />
                    </svg>
                  </span>
                  <span id="status-cloud-text">Cloud Not Connected</span>
                </div>
              </div>
            </div>

            <div className="brand-subtitle text-[11.5px] sm:text-[12.5px] text-slate-600 font-medium sm:font-semibold mt-0.5">
              প্রোঃ হাজী মোহাম্মদ হারুন সওদাগর • প্রতিষ্ঠাতা: আলহাজ্ব নুরুল ইসলাম সওদাগর
            </div>
            <div
              id="header-auth-user-area"
              className="no-print hidden items-center gap-2 flex-wrap mt-1.5"
            />
          </div>
        </div>

        <nav className="nav-right-wrap" aria-label="প্রধান ফিচার নেভিগেশন">
          <div className="nav-tabs-container">
            <Button
              variant="unstyled"
              size="none"
              className="nav-scroll-btn nav-scroll-btn-left"
              id="nav-scroll-left"
              onClick={() => callGlobal('scrollNavTabs', 'left')}
              title="বাম দিকে স্ক্রল করুন"
              aria-label="Scroll left"
            >
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </Button>

            <div className="nav-tabs" id="nav-tabs">
              {NAV_TABS.map((tab) => (
                <Button
                  key={tab.id}
                  variant="unstyled"
                  size="none"
                  id={tab.id}
                  className={`tab-btn text-[12.5px] sm:text-[13.5px] font-semibold sm:font-bold ${tab.defaultActive ? 'active' : ''}`}
                  onClick={() => callGlobal('switchView', tab.view)}
                  style={tab.hiddenByDefault ? { display: 'none' } : undefined}
                >
                  <span className="tab-icon">{tab.icon}</span>
                  <span>{tab.label}</span>
                  {tab.badgeId && (
                    <span
                      className="tab-badge"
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
              className="nav-scroll-btn nav-scroll-btn-right"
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
