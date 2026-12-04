'use client';

import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';

export function ChalanModals() {
  return (
    <>
      {/*  Modal: Select Kachi for Chalan  */}
    <div className={'modal-overlay'} id={'select-chalan-modal'}>
      <div className={'modal-box max-sm:w-[calc(100vw-16px)] max-sm:max-h-[92vh] max-sm:overflow-y-auto max-sm:p-3.5'} style={{maxWidth: "440px"}}>
        <div className={'modal-header'}>
          <span>চালানের জন্য কাঁচি নির্বাচন</span>
          <Button variant="unstyled" size="none" className={'modal-close-x'} onClick={() => callGlobal("closeChalanSelectorModal")}>✕</Button>
        </div>
        <div className={'modal-body'}>
          <p style={{fontSize: "13.5px", color: "#475569", marginBottom: "6px"}}>
            যে কাঁচির বিক্রয় চালান প্রস্তুত করতে চান তা নির্বাচন করুন:
          </p>
          <div id={'chalan-modal-kachi-list'} style={{display: "flex", flexDirection: "column", gap: "8px", maxHeight: "260px", overflowY: "auto"}}></div>
        </div>
        <div className={'modal-footer'}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary'} onClick={() => callGlobal("closeChalanSelectorModal")}>বন্ধ করুন</Button>
        </div>
      </div>
    </div>
    </>
  );
}
