'use client';

import { useViewVersion } from '@/src/lib/viewStore';
import { useChalanScreen } from './data/useChalanData';
import { HubHeader } from './components/HubHeader';
import { HubSummary } from './components/HubSummary';
import { HubFilters } from './components/HubFilters';
import { HubTable } from './components/HubTable';
import { SheetHeader, SheetNav } from './components/SheetHeader';
import { SupplierInfoCard } from './components/SupplierInfoCard';
import { ChalanTables } from './components/ChalanTables';
import { DeductionsCard } from './components/DeductionsCard';
import { ChalanSummary } from './components/ChalanSummary';

const VIEW_CLASS =
  'chalan-view hidden! [&.active]:block! print:[&:not(.active)]:hidden! print:[body.is-printing-kotiyan_&&&]:hidden! print:[body.is-printing-kotiyan-summary_&&&]:hidden! print:[body.is-printing-chalan_&]:p-0! print:[body.is-printing-chalan_&]:m-0! print:[body.is-printing-chalan_&&&&]:block! print:[body.is-printing-chalan_&]:w-full! print:[&.active]:p-0! print:[&.active]:m-0! print:[&&.active]:block! print:[&.active]:w-full! print:[body.is-printing-pos-memo_&&&&&]:hidden!';

const PRINT_CONTAINER_CLASS =
  'chalan-print-container print-only hidden! print:[body.is-printing-chalan_&]:mx-auto! print:[body.is-printing-chalan_&]:grid! print:[body.is-printing-chalan_&]:grid-cols-[minmax(0,60fr)_auto_minmax(0,40fr)]! print:[body.is-printing-chalan_&]:gap-x-[1.2mm]! print:[body.is-printing-chalan_&]:w-full! print:[body.is-printing-chalan_&]:max-w-[207mm]! print:[body.is-printing-chalan_&]:h-[294.5mm]! print:[body.is-printing-chalan_&]:max-h-[294.5mm]! print:[body.is-printing-chalan_&]:mt-[1mm]! print:[body.is-printing-chalan_&]:mb-0! print:[body.is-printing-chalan_&]:box-border! print:[#view-chalan.active_&]:mx-auto! print:[#view-chalan.active_&]:grid! print:[#view-chalan.active_&]:grid-cols-[minmax(0,60fr)_auto_minmax(0,40fr)]! print:[#view-chalan.active_&]:gap-x-[1.2mm]! print:[#view-chalan.active_&]:w-full! print:[#view-chalan.active_&]:max-w-[207mm]! print:[#view-chalan.active_&]:h-[294.5mm]! print:[#view-chalan.active_&]:max-h-[294.5mm]! print:[#view-chalan.active_&]:mt-[1mm]! print:[#view-chalan.active_&]:mb-0! print:[#view-chalan.active_&]:box-border! print:[body.is-printing-chalan_&.multi-page-mode]:block! print:[body.is-printing-chalan_&.multi-page-mode]:h-auto! print:[body.is-printing-chalan_&.multi-page-mode]:max-h-none! print:[#view-chalan.active_&.multi-page-mode]:block! print:[#view-chalan.active_&.multi-page-mode]:h-auto! print:[#view-chalan.active_&.multi-page-mode]:max-h-none! print:[body.is-printing-pos-memo_&]:hidden! print:block!';

export function ChalanView() {
  // The screen stays empty until the app shell renders it for the first time (client only).
  const version = useViewVersion('chalan');
  return (
    <div className={VIEW_CLASS} id="view-chalan">
      {version > 0 && <ChalanScreen />}
      {/* Print-only copies: filled by renderChalanPrintCopies() from the print templates; React never renders children here. */}
      <div className={PRINT_CONTAINER_CLASS} id="chalan-print-container" />
    </div>
  );
}

function ChalanScreen() {
  const { mode, mountKey } = useChalanScreen();
  // Keyed by mountKey: every full render remounts the screen so uncontrolled inputs pick up fresh values.
  return mode === 'hub' ? (
    <div key={`hub-${mountKey}`} id="chalan-hub-container" className="mx-auto mb-6 max-w-[1400px] rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5.5 print:hidden">
      <HubHeader />
      <HubSummary />
      <HubFilters />
      <HubTable />
    </div>
  ) : (
    <div key={`sheet-${mountKey}`} id="chalan-sheet-container" className="mx-auto max-w-[1400px] print:hidden">
      <SheetNav />
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5.5">
        <SheetHeader />
        <SupplierInfoCard />
        <ChalanTables />
        <DeductionsCard />
        <ChalanSummary />
      </div>
    </div>
  );
}
