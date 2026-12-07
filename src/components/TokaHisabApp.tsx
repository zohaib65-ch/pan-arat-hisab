'use client';

import { useEffect, useRef } from 'react';
import { AuthScreen } from './auth/AuthScreen';
import { AuthAndAdminModals } from './auth/AuthAndAdminModals';
import { BakiModals } from './baki/BakiModals';
import { BakiView } from './baki/BakiView';
import { CashModals } from './cash/CashModals';
import { CashView } from './cash/CashView';
import { ChalanModals } from './chalan/ChalanModals';
import { ChalanView } from './chalan/ChalanView';
import { AppHeader } from './common/AppHeader';
import { CustomerModals } from './customer/CustomerModals';
import { CustomerView } from './customer/CustomerView';
import { DagSomostiView } from './dagSomosti/DagSomostiView';
import { DashboardView } from './dashboard/DashboardView';
import { KotiyanModals } from './kotiyan/KotiyanModals';
import { KotiyanView } from './kotiyan/KotiyanView';
import { RestoreModals } from './restore/RestoreModals';
import { RestoreView } from './restore/RestoreView';
import { SuperAdminView } from './superAdmin/SuperAdminView';
import { TokaModals } from './toka/TokaModals';
import { TokaView } from './toka/TokaView';
import { UsersView } from './users/UsersView';

export default function TokaHisabApp() {
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const w = window as unknown as Record<string, unknown>;
    if (typeof w.switchView !== 'function') {
      w.__queuedSwitchView = null;
      w.switchView = (viewName: unknown, optKachiId?: unknown) => {
        w.__queuedSwitchView = { viewName, optKachiId };
      };
    }

    import('@/src/main')
      .then(({ startTokaHisabApp }) => startTokaHisabApp())
      .catch((err) => {
        console.error('[TokaHisabApp] Failed to start application:', err);
      });
  }, []);

  return (
    <div id="toka-hisab-next-root">
      <AuthScreen />

      <div id="app-shell-root" style={{ display: 'none' }}>
        <div className="app-container my-0 mx-auto max-w-[1440px] w-full min-w-0 print:p-0! print:m-0! print:max-w-full! print:w-full!">
          <AppHeader />
          <SuperAdminView />
          <DashboardView />
          <TokaView />
          <KotiyanView />
          <ChalanView />
          <DagSomostiView />
          <CustomerView />
          <BakiView />
          <CashView />
          <RestoreView />
          <UsersView />
          <div
            className="customer-cash-memo-print-container print-only hidden! print:block! print:[body.is-printing-kotiyan_&]:hidden! print:[body.is-printing-kotiyan-summary_&]:hidden! print:[body.is-printing-chalan_&&]:hidden! print:[body.is-printing-pos-memo_&]:p-0! print:[body.is-printing-pos-memo_&]:my-0! print:[body.is-printing-pos-memo_&]:mx-auto! print:[body.is-printing-pos-memo_&&&]:block! print:[body.is-printing-pos-memo_&]:w-full!"
            id="customer-cash-memo-print-container"
          />
        </div>

        <TokaModals />
        <CustomerModals />
        <ChalanModals />
        <KotiyanModals />
        <BakiModals />
        <CashModals />
        <RestoreModals />
        <AuthAndAdminModals />
      </div>
    </div>
  );
}
