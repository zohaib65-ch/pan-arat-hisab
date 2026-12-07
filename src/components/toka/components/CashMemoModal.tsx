"use client";
import { DatePicker } from '@/src/components/ui/date-picker';

import { Printer, Receipt, X } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { useViewVersion } from "@/src/lib/viewStore";
import {
  formatPrintNumberBengali,
  toBengaliNumber,
} from "../../../utils/bengali";
import { Button } from "../../ui/button";
import { DataTable } from "../../ui/data-table";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import { cashMemoPreviewColumns } from "../data/cashMemoColumns";
import { useCashMemoData } from "../data/useCashMemoData";
import {
  applyMemoDateRange,
  applyMemoSingleDate,
  closeCustomerCashMemoModal,
  confirmPrintCustomerCashMemo,
  handleMemoCustomerSearch,
  selectCustomerForCashMemo,
  setMemoDateFilterMode,
  setPosReceiptPaperSize,
  type MemoDateFilterMode,
} from "../customerCashMemoManager";

/* Shell classes are shared with the other toka modals (they carry `#customer-cash-memo-modal` scoped selectors). */
const OVERLAY_CLASS =
  "modal-overlay p-3 inset-0 fixed bg-[rgba(15,23,42,0.45)] hidden items-center justify-center z-999 overflow-y-auto [&.active]:flex print:hidden!";
const BOX_CLASS =
  "modal-box max-sm:max-h-[92vh] max-sm:overflow-y-auto p-5.5 bg-[#ffffff] rounded-lg [border:1px_solid_#e2e8f0] [box-shadow:0_10px_25px_-5px_rgba(0,0,0,0.15)] w-full max-w-115 [#customer-cash-memo-modal_&]:m-auto [#customer-cash-memo-modal_&]:w-full [#customer-cash-memo-modal_&]:max-w-145 [#customer-cash-memo-modal_&]:max-h-[85vh] [#customer-cash-memo-modal_&]:flex [#customer-cash-memo-modal_&]:flex-col [#customer-cash-memo-modal_&]:rounded-[10px] [#customer-cash-memo-modal_&]:bg-[#ffffff] [#customer-cash-memo-modal_&]:p-0!";
const HEADER_CLASS =
  "modal-header text-[18px] font-bold text-[#0f172a] mb-3.5 flex justify-between items-center [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-bottom:1px_solid_#e2e8f0] not-print:[#add-kachi-modal_&]:text-[20px] not-print:[#edit-kachi-modal_&]:text-[20px] not-print:[#select-chalan-modal_&]:text-[20px] not-print:[#customer-cash-memo-modal_&&]:text-[20px]";
const CLOSE_CLASS =
  "modal-close-x bg-transparent [border:none] text-[20px] text-[#94a3b8] cursor-pointer hover:text-[#0f172a]";
const BODY_CLASS =
  "modal-body gap-3 mb-4.5 flex flex-col [#customer-cash-memo-modal_&]:py-3.5 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:overflow-y-auto not-print:[#select-chalan-modal_&_p]:text-[15.5px]! not-print:[#select-chalan-modal_&_p]:font-bold";
const FOOTER_CLASS =
  "modal-footer gap-2.5 flex justify-end [#customer-cash-memo-modal_&]:py-3 [#customer-cash-memo-modal_&]:px-4.5 [#customer-cash-memo-modal_&]:bg-[#f8fafc] [#customer-cash-memo-modal_&]:[border-top:1px_solid_#e2e8f0]";
const SECONDARY_BTN_CLASS =
  "btn btn-secondary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#ffffff] text-[#334155] [&&]:border-[#cbd5e1] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#f8fafc] hover:[&&]:border-[#94a3b8]";
const PRIMARY_BTN_CLASS =
  "btn btn-primary py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-bold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_#14532d] [font-family:inherit] whitespace-nowrap min-h-9 bg-[#166534] text-[#ffffff] [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10 hover:bg-[#14532d] hover:border-[#14532d]";

const DATE_MODES: Array<{
  id: string;
  mode: MemoDateFilterMode;
  label: string;
}> = [
  { id: "memo-date-mode-today", mode: "today", label: "আজকের হিসাব" },
  { id: "memo-date-mode-single", mode: "single", label: "নির্দিষ্ট তারিখ" },
  { id: "memo-date-mode-range", mode: "range", label: "তারিখ সীমা (শুরু–শেষ)" },
];

const PAPER_SIZES = [
  { id: "memo-paper-btn-58mm", size: "58mm", label: "৫৮ মিমি (58mm)" },
  { id: "memo-paper-btn-80mm", size: "80mm", label: "৮০ মিমি (80mm)" },
] as const;

/** "পানের দাগ সমষ্টি" modal: pick a party, preview its toka entries for a date / range, print a POS cash memo. */
export function CashMemoModal() {
  // Content is only built after the modal was opened once (client only; keeps SSR markup data-free).
  const version = useViewVersion("toka-memo");
  return (
    <div className={OVERLAY_CLASS} id="customer-cash-memo-modal">
      {version > 0 && <CashMemoModalContent />}
    </div>
  );
}

function CashMemoModalContent() {
  const vm = useCashMemoData();
  const { dateState } = vm;

  return (
    <div className={BOX_CLASS}>
      <div className={HEADER_CLASS}>
        <div className="flex items-center gap-2">
          <Receipt className="size-5 text-green-900" aria-hidden />
          <span className="text-[16.5px] font-extrabold text-green-900">
            পানের দাগ সমষ্টি
          </span>
        </div>
        <Button
          variant="unstyled"
          size="none"
          className={CLOSE_CLASS}
          onClick={closeCustomerCashMemoModal}
          title="বন্ধ করুন"
        >
          <X className="size-[1em]" aria-hidden />
        </Button>
      </div>

      <div className={BODY_CLASS}>
        <div
          id="memo-date-filter-bar"
          className="mb-2 flex shrink-0 flex-col gap-1.5 rounded-[7px] border-[1.5px] border-green-300 bg-green-50 px-2.5 py-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="inline-flex flex-wrap items-center gap-1">
              {DATE_MODES.map((m) => (
                <Button
                  key={m.id}
                  id={m.id}
                  size="sm"
                  variant={dateState.mode === m.mode ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs font-bold"
                  onClick={() => setMemoDateFilterMode(m.mode)}
                >
                  {m.label}
                </Button>
              ))}
            </div>
            <span
              id="memo-active-date-badge"
              className="rounded-full border border-green-300 bg-green-100 px-2 py-0.5 text-[11.5px] font-extrabold text-green-900"
            >
              {vm.dateBadgeText}
            </span>
          </div>
          {dateState.mode === "single" && (
            <div
              id="memo-single-date-wrap"
              className="flex flex-wrap items-center gap-2"
            >
              <Label
                htmlFor="memo-single-date-input"
                className="text-xs font-bold text-green-800"
              >
                তারিখ:
              </Label>
              <DatePicker id="memo-single-date-input" value={dateState.singleDateKey} onChange={applyMemoSingleDate} />
            </div>
          )}
          {dateState.mode === "range" && (
            <div
              id="memo-range-date-wrap"
              className="flex flex-wrap items-center gap-1.5"
            >
              <Label
                htmlFor="memo-from-date-input"
                className="text-xs font-bold text-green-800"
              >
                শুরু:
              </Label>
              <DatePicker id="memo-from-date-input" value={dateState.fromDateKey} onChange={(v) => applyMemoDateRange(v, dateState.toDateKey)} />
              <Label
                htmlFor="memo-to-date-input"
                className="text-xs font-bold text-green-800"
              >
                শেষ:
              </Label>
              <DatePicker id="memo-to-date-input" value={dateState.toDateKey} onChange={(v) => applyMemoDateRange(dateState.fromDateKey, v)} />
            </div>
          )}
        </div>

        <div className="shrink-0">
          <Label
            htmlFor="memo-customer-search-input"
            className="mb-1.25 block text-[13px] font-bold text-slate-900"
          >
            পাইকারের নাম বা Customer Code দিয়ে খুঁজুন:
          </Label>
          <Input
            type="text"
            id="memo-customer-search-input"
            placeholder="পাইকারের নাম বা কোড (যেমন: 001)..."
            autoComplete="off"
            onInput={(e) => handleMemoCustomerSearch(e.currentTarget.value)}
          />
        </div>

        <MemoCustomerList />
        <MemoSelectedPreview />

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-md border-[1.2px] border-green-300 bg-white px-2.5 py-1.5">
          <span className="inline-flex items-center gap-1 text-[12.5px] font-bold text-green-800">
            <Printer className="size-[1em]" aria-hidden /> পেপার সাইজ (POS
            থার্মাল):
          </span>
          <div className="memo-paper-toggle inline-flex items-center overflow-hidden rounded-md border-[1.5px] border-green-600 bg-white">
            {PAPER_SIZES.map((p) => (
              <Button
                key={p.id}
                id={p.id}
                variant="unstyled"
                size="none"
                className={cn(
                  "memo-paper-btn cursor-pointer border-none px-3 py-1.25 text-xs font-bold",
                  vm.paperSize === p.size
                    ? "active bg-green-700 text-white"
                    : "bg-transparent text-green-800 hover:bg-green-50",
                )}
                onClick={() => setPosReceiptPaperSize(p.size)}
              >
                {p.label}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className={cn(FOOTER_CLASS, "items-center justify-between")}>
        <Button
          variant="unstyled"
          size="none"
          className={SECONDARY_BTN_CLASS}
          onClick={closeCustomerCashMemoModal}
        >
          বন্ধ করুন
        </Button>
        <Button
          variant="unstyled"
          size="none"
          className={cn(
            PRIMARY_BTN_CLASS,
            "inline-flex items-center gap-1.5 bg-green-700 font-bold",
          )}
          id="btn-print-cash-memo"
          onClick={() => confirmPrintCustomerCashMemo()}
          disabled={!vm.canPrint || vm.isPrinting}
        >
          <Printer className="size-[1em]" aria-hidden />
          <span id="btn-print-cash-memo-text">
            {vm.isPrinting ? "প্রস্তুত হচ্ছে..." : "প্রিন্ট ক্যাশ মেমো"}
          </span>
          <span
            id="memo-paper-badge"
            className="rounded bg-white/25 px-1.5 py-px text-[11px] text-white"
          >
            {vm.paperSize}
          </span>
        </Button>
      </div>
    </div>
  );
}

function MemoCustomerList() {
  const { customers, dateState } = useCashMemoData();
  return (
    <div className="flex shrink-0 flex-col">
      <div className="mb-1.25 flex items-center justify-between text-[12.5px] font-bold text-green-800">
        <span>পাইকার নির্বাচন করুন (ক্লিক করুন):</span>
        <span
          id="memo-customer-count-badge"
          className="text-[11.5px] font-semibold text-slate-500"
        >
          {`${toBengaliNumber(customers.length)} জন পাওয়া গেছে`}
        </span>
      </div>
      <div
        id="memo-customer-results-list"
        className="flex max-h-40 flex-col gap-1.25 overflow-y-auto rounded-md border-[1.5px] border-slate-300 bg-slate-50 p-1.5"
      >
        {customers.length === 0 ? (
          <div className="px-2.5 py-4.5 text-center text-[13px] text-slate-400">
            কোনো পার্টি পাওয়া যায়নি
          </div>
        ) : (
          customers.map(({ customer, codeDisplay, txCount, isSelected }) => (
            <button
              key={customer.customerId}
              type="button"
              className={cn(
                "memo-cust-item flex w-full cursor-pointer items-center justify-between rounded-md border-[1.5px] px-2.5 py-2 text-left transition-colors",
                isSelected
                  ? "selected border-green-600 bg-green-100"
                  : "border-slate-200 bg-white hover:border-green-300 hover:bg-green-50",
              )}
              onClick={() => selectCustomerForCashMemo(customer.customerId)}
            >
              <span className="flex items-center gap-2">
                <span
                  className={cn(
                    "text-[13.5px] font-extrabold",
                    isSelected ? "text-green-900" : "text-slate-900",
                  )}
                >
                  {customer.name}
                </span>
                <span className="rounded border border-green-200 bg-green-50 px-1.5 py-px text-[11px] font-bold text-green-800">
                  কোড: {codeDisplay}
                </span>
              </span>
              {txCount > 0 ? (
                <span className="rounded-full border border-green-300 bg-green-50 px-1.75 py-0.5 text-[11px] font-bold text-green-700">
                  {dateState.isToday ? "আজকের" : "নির্বাচিত"} টোকা:{" "}
                  {toBengaliNumber(txCount)}
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  {dateState.isToday ? "আজ" : "উক্ত তারিখে"} কোনো এন্ট্রি নেই
                </span>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function MemoSelectedPreview() {
  const { selected, dateState } = useCashMemoData();
  return (
    <div
      id="memo-selected-customer-panel"
      className="shrink-0 rounded-lg border-[1.5px] border-green-300 bg-green-50 px-3 py-2.5"
    >
      {!selected ? (
        <div className="px-2.5 py-5 text-center text-[13.5px] text-slate-500">
          তালিকা থেকে পার্টি নির্বাচন করুন
        </div>
      ) : (
        <>
          <div className="mb-2 flex items-baseline justify-between border-b border-green-200 pb-1.5">
            <div>
              <span className="text-[11px] font-bold uppercase text-green-800">
                নির্বাচিত পার্টি:
              </span>
              <h4 className="mt-0.5 text-base font-extrabold text-green-900">
                {selected.customer.name}
              </h4>
            </div>
            <span className="rounded bg-green-800 px-2 py-0.5 text-xs font-bold text-white">
              কোড: {selected.codeDisplay}
            </span>
          </div>
          {selected.memo.transactions.length === 0 ? (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-center text-[13px] font-semibold text-amber-800">
              {dateState.isToday
                ? "এই পার্টির জন্য আজকের কোনো টোকা এন্ট্রি পাওয়া যায়নি।"
                : `“${dateState.formattedDate}” সময়ে এই পার্টির কোনো টোকা এন্ট্রি পাওয়া যায়নি।`}
            </div>
          ) : (
            <>
              <DataTable
                columns={cashMemoPreviewColumns}
                data={selected.memo.transactions}
                getRowKey={(tx) => `${tx.kachiId}-${tx.rowId}`}
                emptyText=""
                headerClassName="sticky top-0 z-2 bg-green-50 text-green-900"
                wrapperClassName="memo-table-scroll mb-1.5 max-h-30 overflow-y-auto overscroll-contain rounded-md border-[1.2px] border-green-200 bg-white text-[11.5px]"
              />
              <div className="flex items-center justify-between rounded-[5px] border-[1.2px] border-green-300 bg-white px-2 py-1.25 text-xs">
                <span className="font-bold text-green-800">
                  মোট বিরা:{" "}
                  <strong className="text-slate-900">
                    {toBengaliNumber(selected.memo.totalQuantity)} বিরা
                  </strong>{" "}
                  ({toBengaliNumber(selected.memo.transactions.length)}টি এন্ট্রি)
                </span>
                <span className="text-[13.5px] font-extrabold text-green-900">
                  সর্বমোট:{" "}
                  <strong>
                    ৳ {formatPrintNumberBengali(selected.memo.totalAmount)}
                  </strong>
                </span>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
