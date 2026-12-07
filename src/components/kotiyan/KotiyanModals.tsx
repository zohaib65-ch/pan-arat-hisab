'use client';

import type { ReactNode } from 'react';
import { ArrowRight, Check, FileText, Lock, Pencil, X } from 'lucide-react';
import { callGlobal } from '../../lib/globalActions';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogFooter } from '../ui/dialog';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import {
  closeConfirmKotiyanModal,
  closeCorrectKotiyanDateModal,
  closeEditKotiyanRowModal,
  confirmCorrectKotiyanDate,
  confirmEditKotiyanRow,
  finalizeKotiyan,
  getKotiyanEditTotalText,
  setCorrectKotiyanDateField,
  setEditKotiyanRowField,
} from './kotiyanManager';
import { useKotiyanModalState } from './data/useKotiyanData';

export function KotiyanModals() {
  return (
    <>
      <ConfirmKotiyanModal />
      <CorrectKotiyanDateModal />
      <EditKotiyanRowModal />

      {/* Multi-kachi modal: opened and filled by dashboard/adminDashboardManager.ts (keeps its element ids). */}
    {/*  Modal: Confirm Multi-Kachi Kotiyan Generation  */}
    <div className={'modal-overlay p-4 inset-0 fixed bg-[rgba(15,23,42,0.45)] hidden items-center justify-center z-999 [&.active]:flex print:hidden!'} id={'modal-confirm-multi-kachi-kotiyan'}>
      <div className={'modal-box max-sm:max-h-[92vh] max-sm:overflow-y-auto p-5.5 bg-[#ffffff] rounded-lg [border:1px_solid_#e2e8f0] [box-shadow:0_10px_25px_-5px_rgba(0,0,0,0.15)] w-full max-w-115 [#customer-cash-memo-modal_&]:m-auto [#customer-cash-memo-modal_&]:w-full [#customer-cash-memo-modal_&]:max-w-145 [#customer-cash-memo-modal_&]:max-h-[85vh] [#customer-cash-memo-modal_&]:flex [#customer-cash-memo-modal_&]:flex-col [#customer-cash-memo-modal_&]:rounded-[10px] [#customer-cash-memo-modal_&]:bg-[#ffffff] [#customer-cash-memo-modal_&]:p-0!'} style={{maxWidth: "620px", width: "95%"}}>
        <div className={'modal-header text-[18px] font-bold text-[#0f172a] mb-3.5 flex justify-between items-center [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-bottom:1px_solid_#e2e8f0] not-print:[#add-kachi-modal_&]:text-[20px] not-print:[#edit-kachi-modal_&]:text-[20px] not-print:[#select-chalan-modal_&]:text-[20px] not-print:[#customer-cash-memo-modal_&&]:text-[20px]'}>
          <div style={{display: "flex", alignItems: "center", gap: "8px"}}>
            <span style={{fontSize: "20px"}}><FileText size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></span>
            <span style={{fontSize: "16.5px", fontWeight: "800", color: "#14532d"}} id={'multi-kachi-modal-title'}>কাঁচি খতিয়ান নিশ্চিতকরণ</span>
          </div>
          <Button variant="unstyled" size="none" className={'modal-close-x bg-transparent [border:none] text-[20px] text-[#94a3b8] cursor-pointer hover:text-[#0f172a]'} onClick={() => callGlobal("closeMultiKachiKotiyanModal")}><X size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></Button>
        </div>
        <div className={'modal-body gap-3 mb-4.5 flex flex-col [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:overflow-y-auto not-print:[#select-chalan-modal_&_p]:text-[15.5px]! not-print:[#select-chalan-modal_&_p]:font-bold'} style={{padding: "16px 20px"}}>
          <div id={'multi-kachi-modal-summary-banner'} style={{background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: "8px", padding: "12px 16px", marginBottom: "14px"}}>
            {/*  Populated dynamically  */}
          </div>

          <div style={{fontSize: "13px", fontWeight: "700", color: "#0f172a", marginBottom: "6px"}}>
            নির্বাচিত কাঁচিসমূহের তালিকা:
          </div>
          <div id={'multi-kachi-modal-kachi-list'} style={{maxHeight: "220px", overflowY: "auto", border: "1.5px solid #e2e8f0", borderRadius: "6px", background: "#ffffff", marginBottom: "14px"}}>
            {/*  Populated dynamically  */}
          </div>

          <div id={'multi-kachi-modal-calc-box'} style={{background: "#f8fafc", border: "1.5px solid #cbd5e1", borderRadius: "8px", padding: "12px 16px", marginBottom: "12px"}}>
            {/*  Populated dynamically  */}
          </div>

          <div style={{fontSize: "12px", color: "#166534", background: "#ecfdf5", border: "1px dashed #6ee7b7", borderRadius: "6px", padding: "8px 12px", display: "flex", alignItems: "flex-start", gap: "6px"}}>
            <span style={{fontWeight: "800", color: "#15803d"}}><Check size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></span>
            <span>
              <strong>নিরাপত্তা নিশ্চয়তা:</strong> শুধুমাত্র নির্বাচিত কাঁচিগুলোর টোকা হিসাব একত্র করে খতিয়ান তৈরি হবে। অফিশিয়াল খতিয়ান বা মূল ডাটাবেসের কোনো রেকর্ডে পরিবর্তন হবে না।
            </span>
          </div>
        </div>
        <div className={'modal-footer gap-2.5 flex justify-end [#customer-cash-memo-modal_&]:py-3 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-top:1px_solid_#e2e8f0]'} style={{gap: "10px", display: "flex", justifyContent: "flex-end"}}>
          <Button variant="unstyled" size="none" className={'btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]'} style={{padding: "8px 16px", fontSize: "13.5px"}} onClick={() => callGlobal("closeMultiKachiKotiyanModal")}>বাতিল করুন</Button>
          <Button variant="unstyled" size="none" className={'btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]'} id={'btn-confirm-multi-kachi-generate'} style={{padding: "8px 20px", fontSize: "13.5px", background: "#15803d", borderColor: "#14532d", fontWeight: "800"}} onClick={() => callGlobal("confirmGenerateMultiKachiKotiyan")}>সম্মিলিত খতিয়ান প্রস্তুত করুন <ArrowRight size="1em" className="inline-block align-[-0.125em] shrink-0" aria-hidden="true" /></Button>
        </div>
      </div>
    </div>
    </>
  );
}

function ModalHeader({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="mb-3.5 flex items-center justify-between gap-2 text-lg font-bold text-slate-900">
      {children}
      <Button variant="ghost" size="icon" className="size-8 text-slate-400 hover:text-slate-900" onClick={onClose} aria-label="বন্ধ করুন">
        <X className="size-5" aria-hidden />
      </Button>
    </div>
  );
}

function Field({ id, label, required, optional, children }: { id: string; label: string; required?: boolean; optional?: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-[13.5px] font-semibold">
        {label} {required && <span className="text-red-500">*</span>}
        {optional && <span className="text-xs font-normal text-slate-400">(ঐচ্ছিক)</span>}
      </Label>
      {children}
    </div>
  );
}

function ConfirmKotiyanModal() {
  const { confirm } = useKotiyanModalState();
  return (
    <Dialog open={confirm.open} onOpenChange={() => closeConfirmKotiyanModal()}>
      <DialogContent id="confirm-kotiyan-modal" className="max-w-115 print:hidden">
        <ModalHeader onClose={() => closeConfirmKotiyanModal()}>
          <span>দৈনিক খতিয়ান চূড়ান্তকরণ</span>
        </ModalHeader>
        <div className="flex flex-col gap-2 text-center">
          <Lock className="mx-auto mb-2 size-8 text-slate-700" aria-hidden />
          <p className="text-[15.5px] font-bold leading-normal text-slate-900">{confirm.message}</p>
          <p className="text-[13px] leading-snug text-slate-500">{confirm.sub}</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => closeConfirmKotiyanModal()}>
            বাতিল
          </Button>
          <Button className="font-bold" onClick={() => finalizeKotiyan()}>
            হ্যাঁ, চূড়ান্ত করুন
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CorrectKotiyanDateModal() {
  const { correctDate } = useKotiyanModalState();
  return (
    <Dialog open={correctDate.open} onOpenChange={() => closeCorrectKotiyanDateModal()}>
      <DialogContent id="modal-correct-kotiyan-date" className="max-w-115 print:hidden">
        <ModalHeader onClose={() => closeCorrectKotiyanDateModal()}>
          <span className="text-green-900">খতিয়ান বাকি এন্ট্রির তারিখ সংশোধন</span>
        </ModalHeader>
        <div className="flex flex-col gap-3">
          <p className="text-[13px] leading-snug text-slate-600">
            খতিয়ান থেকে বাকি লেজারে ট্রান্সফার করা এন্ট্রিগুলোর হিসাবের তারিখ পরিবর্তন করতে পুরাতন ও নতুন তারিখ দিন:
          </p>
          <Field id="correct-kotiyan-old-date" label="বর্তমান/পুরাতন তারিখ" required>
            <Input
              id="correct-kotiyan-old-date"
              value={correctDate.oldDate}
              onChange={(e) => setCorrectKotiyanDateField('oldDate', e.currentTarget.value)}
              placeholder="যেমন: ০১ জানুয়ারি ২০২৬"
            />
          </Field>
          <Field id="correct-kotiyan-new-date" label="সংশোধিত নতুন তারিখ" required>
            <Input
              id="correct-kotiyan-new-date"
              value={correctDate.newDate}
              onChange={(e) => setCorrectKotiyanDateField('newDate', e.currentTarget.value)}
              placeholder="যেমন: ০২ জানুয়ারি ২০২৬"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => closeCorrectKotiyanDateModal()}>
            বাতিল
          </Button>
          <Button className="font-bold" onClick={() => confirmCorrectKotiyanDate()}>
            তারিখ সংশোধন সংরক্ষণ করুন
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditKotiyanRowModal() {
  const { editRow } = useKotiyanModalState();
  return (
    <Dialog open={editRow.open} onOpenChange={() => closeEditKotiyanRowModal()}>
      <DialogContent id="modal-edit-kotiyan-row" className="max-w-115 print:hidden">
        <ModalHeader onClose={() => closeEditKotiyanRowModal()}>
          <span className="inline-flex items-center gap-2 text-base font-extrabold text-green-900">
            <Pencil className="size-4" aria-hidden /> খতিয়ান এন্ট্রি সম্পাদনা
          </span>
        </ModalHeader>
        <div className="flex flex-col gap-2.5">
          <div className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-[13px]">
            <div>
              পাইকার: <strong className="text-slate-900">{editRow.customerName}</strong>
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              কাঁচি: <span>{editRow.kachiName}</span> • তারিখ: <span>{editRow.date}</span>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Field id="edit-kotiyan-bira" label="বিরা সংখ্যা" required>
              <Input
                id="edit-kotiyan-bira"
                inputMode="decimal"
                autoFocus
                className="text-[15px] font-bold"
                value={editRow.qty}
                onChange={(e) => setEditKotiyanRowField('qty', e.currentTarget.value)}
                placeholder="যেমন: ১০"
              />
            </Field>
            <Field id="edit-kotiyan-rate" label="দর / রেট (৳)" required>
              <Input
                id="edit-kotiyan-rate"
                inputMode="decimal"
                className="text-[15px] font-bold"
                value={editRow.rate}
                onChange={(e) => setEditKotiyanRowField('rate', e.currentTarget.value)}
                placeholder="যেমন: ৩০০"
              />
            </Field>
          </div>
          <Field id="edit-kotiyan-total" label="মোট টাকা (৳) [স্বয়ংক্রিয় হিসাব = বীরা × দর]">
            <Input id="edit-kotiyan-total" readOnly className="bg-slate-50 font-extrabold text-emerald-700" value={getKotiyanEditTotalText()} />
          </Field>
          <Field id="edit-kotiyan-reason" label="সম্পাদনার কারণ / অডিট নোট" optional>
            <Input
              id="edit-kotiyan-reason"
              value={editRow.note}
              onChange={(e) => setEditKotiyanRowField('note', e.currentTarget.value)}
              placeholder="যেমন: দর সংশোধন / ভুল বিরা এন্ট্রি সংশোধন"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => closeEditKotiyanRowModal()}>
            বাতিল
          </Button>
          <Button className="font-bold" onClick={() => confirmEditKotiyanRow()}>
            সংরক্ষণ করুন
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
