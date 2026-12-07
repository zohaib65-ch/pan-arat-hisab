'use client';

import { useViewVersion } from '@/src/lib/viewStore';
import { KotiyanToolbar } from './components/KotiyanToolbar';
import { KotiyanLedgerHeader } from './components/KotiyanLedgerHeader';
import { KotiyanKachiSelection } from './components/KotiyanKachiSelection';
import { KotiyanCustomerGrid } from './components/KotiyanCustomerGrid';
import { KotiyanSummary } from './components/KotiyanSummary';

const VIEW_CLASS =
  'kotiyan-view hidden! [&.active]:block! print:[&:not(.active)]:hidden! print:[body.is-printing-kotiyan_&]:p-0! print:[body.is-printing-kotiyan_&]:m-0! print:[body.is-printing-kotiyan_&&&]:block! print:[body.is-printing-kotiyan_&]:w-full! print:[&.active]:p-0! print:[&.active]:m-0! print:[&&.active]:block! print:[&.active]:w-full! print:[body.is-printing-kotiyan-summary_&]:p-0! print:[body.is-printing-kotiyan-summary_&]:m-0! print:[body.is-printing-kotiyan-summary_&&&]:block! print:[body.is-printing-kotiyan-summary_&]:w-full! print:[body.is-printing-chalan_&&&&]:hidden! print:[body.is-printing-pos-memo_&&&&&]:hidden!';

const SCREEN_CLASS =
  'kotiyan-screen-content print:hidden! print:[body.is-printing-kotiyan_&]:hidden! print:[#view-kotiyan.active_&]:hidden! print:[body.is-printing-kotiyan-summary_&]:hidden!';

// The print containers are filled imperatively by the print engine in kotiyanManager.ts
// (paginated + measured HTML that is shared with the stand-alone print window), so React
// renders them empty and never touches their children.
const PRINT_CONTAINER_CLASS =
  'kotiyan-print-container print-only hidden! print:[body.is-printing-kotiyan_&]:my-0! print:[body.is-printing-kotiyan_&]:mx-auto! print:[body.is-printing-kotiyan_&]:block! print:[body.is-printing-kotiyan_&]:w-full! print:[body.is-printing-kotiyan_&]:max-w-[287mm]! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:my-0! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:mx-auto! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:block! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:w-full! print:[#view-kotiyan.active:not(.printing-summary-mode)_&]:max-w-[287mm]! print:[body.is-printing-kotiyan_&.paper-a4]:max-w-[200mm]! print:[#view-kotiyan.active_&&.paper-a4]:max-w-[200mm]! print:[body.is-printing-pos-memo_&]:hidden! print:block! print:[body.is-printing-kotiyan-summary_&&]:hidden! print:[#view-kotiyan.active.printing-summary-mode_&&]:hidden!';

const SUMMARY_PRINT_CONTAINER_CLASS =
  'kotiyan-summary-print-container print-only hidden! print:block! print:[body.is-printing-kotiyan_&]:hidden! print:[body.is-printing-kotiyan-summary_&]:my-0! print:[body.is-printing-kotiyan-summary_&]:mx-auto! print:[body.is-printing-kotiyan-summary_&]:block! print:[body.is-printing-kotiyan-summary_&]:w-full! print:[body.is-printing-kotiyan-summary_&]:max-w-[194mm]! print:[body.is-printing-kotiyan-summary_&.paper-a3]:max-w-[281mm]! print:[body.is-printing-kotiyan-summary_&.paper-a4]:max-w-[194mm]!';

export function KotiyanView() {
  // The screen stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('kotiyan');
  return (
    <div className={VIEW_CLASS} id="view-kotiyan">
      <div className={SCREEN_CLASS}>{version > 0 && <KotiyanScreen />}</div>
      <div className={PRINT_CONTAINER_CLASS} id="kotiyan-print-container" />
      <div className={SUMMARY_PRINT_CONTAINER_CLASS} id="kotiyan-summary-print-container" />
    </div>
  );
}

function KotiyanScreen() {
  return (
    <>
      <KotiyanToolbar />
      <div className="mb-6 rounded-lg border border-slate-300 bg-white p-6 shadow-sm">
        <KotiyanLedgerHeader />
        <KotiyanKachiSelection />
        <KotiyanCustomerGrid />
        <KotiyanSummary />
      </div>
    </>
  );
}
