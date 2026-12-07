'use client';
/* eslint-disable @next/next/no-head-element, @next/next/no-page-custom-font -- builds a standalone popup document, not a Next page */

import { Printer, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { useViewVersion } from '@/src/lib/viewStore';
import { formatCustomerCode } from '../../../utils/calculations';
import { formatPrintNumberBengali, toBengaliNumber } from '../../../utils/bengali';
import { storageService } from '../../../services/storage/storageService';
import type { CustomerCashMemoData, CustomerCashMemoTransaction } from '../customerCashMemoManager';
import { getCashMemoPrintState } from '../customerCashMemoManager';

type PaperSize = '58mm' | '80mm';

/** Writer column: staff name, else recorder, else kachi name. */
export function memoWriter(tx: CustomerCashMemoTransaction): string {
  if (tx.staffName && tx.staffName.trim()) return tx.staffName.trim();
  return tx.recordedBy ? tx.recordedBy : tx.kachiName;
}

function memoCode(data: CustomerCashMemoData): string {
  const pureCode = formatCustomerCode(data.customer.customerCode);
  return pureCode ? toBengaliNumber(pureCode) : '';
}

function shopTitleFromProfile(): string {
  const profile = storageService.getBusinessProfile();
  return (profile.ownerName || profile.aratName || '').replace(/^প্রোঃ\s*/, '');
}

const POS_DIVIDER =
  'pos-divider my-1 mx-0 [border-top:1px_dashed_#000000] print:[body.is-printing-pos-memo_&]:border-[#000000]! print:[body.is-printing-pos-memo_&]:text-[#000000]!';
const POS_RECEIPT =
  'pos-thermal-receipt my-0 mx-auto bg-[#ffffff] text-[#000000] [font-family:Hind_Siliguri,SolaimanLipi,monospace,sans-serif] box-border text-left [&.pos-80mm]:py-[4mm] [&.pos-80mm]:px-[3mm] [&.pos-80mm]:w-[76mm] [&.pos-80mm]:[max-width:320px] [&.pos-80mm]:text-[13px] [&.pos-80mm]:leading-[1.35] [&&.pos-58mm]:py-[2mm] [&&.pos-58mm]:px-[1.5mm] [&&.pos-58mm]:w-[52mm] [&&.pos-58mm]:max-w-55 [&&.pos-58mm]:text-[11px] [&&.pos-58mm]:leading-tight print:[body.is-printing-pos-memo.paper-58mm_&]:py-[2mm]! print:[body.is-printing-pos-memo.paper-58mm_&]:px-[1mm]! print:[body.is-printing-pos-memo.paper-58mm_&]:w-[54mm]! print:[body.is-printing-pos-memo.paper-58mm_&]:max-w-[54mm]! print:[body.is-printing-pos-memo.paper-58mm_&]:text-[11px]! print:[body.is-printing-pos-memo.paper-80mm_&]:py-[3mm]! print:[body.is-printing-pos-memo.paper-80mm_&]:px-[2mm]! print:[body.is-printing-pos-memo.paper-80mm_&]:w-[76mm]! print:[body.is-printing-pos-memo.paper-80mm_&]:max-w-[76mm]! print:[body.is-printing-pos-memo.paper-80mm_&]:text-[13px]! print:[body.is-printing-pos-memo_&]:[box-shadow:none]! print:[body.is-printing-pos-memo_&]:[border:none]! print:[body.is-printing-pos-memo_&]:bg-[#ffffff]! print:[body.is-printing-pos-memo_&]:text-[#000000]!';
const POS_TABLE =
  'pos-table my-0.5 mx-0 w-full border-collapse [&_th]:py-0.75 [&_th]:px-0.5 [&_th]:text-[11.5px] [&_th]:font-extrabold [&_th]:[border-bottom:1px_dashed_#000000] [.pos-thermal-receipt.pos-58mm_&_th]:py-0.5 [.pos-thermal-receipt.pos-58mm_&_th]:px-px [.pos-thermal-receipt.pos-58mm_&_th]:text-[10px] [&&_td]:py-0.75 [&&_td]:px-0.5 [&&_td]:text-[11.5px] [&_td]:align-top [.pos-thermal-receipt.pos-58mm_&&_td]:py-0.5 [.pos-thermal-receipt.pos-58mm_&&_td]:px-px [.pos-thermal-receipt.pos-58mm_&&_td]:text-[10px] print:[body.is-printing-pos-memo_&_th]:border-[#000000]! print:[body.is-printing-pos-memo_&_th]:text-[#000000]! print:[body.is-printing-pos-memo_&&_td]:border-[#000000]! print:[body.is-printing-pos-memo_&&_td]:text-[#000000]!';
const POS_COLS = [
  { key: 'dag', label: 'দাগ/লেখক', className: 'pos-col-dag text-left w-[44%] [word-break:break-word]' },
  { key: 'qty', label: 'বিরা', className: 'pos-col-qty text-right w-[16%] font-bold' },
  { key: 'rate', label: 'দর', className: 'pos-col-rate text-right w-[18%] font-semibold' },
  { key: 'total', label: 'টাকা', className: 'pos-col-total text-right w-[22%] font-extrabold' },
] as const;
const POS_INFO_ROW = 'pos-info-row gap-1 flex justify-start items-baseline flex-wrap';
const POS_SPACER = 'pos-lbl-spacer my-0 mx-px text-[#555555] text-[10px]';
const POS_SIG_LINE =
  'pos-sig-line [border-top:1px_dashed_#000000] mb-0.5 print:[body.is-printing-pos-memo_&]:border-[#000000]! print:[body.is-printing-pos-memo_&]:text-[#000000]!';

function MemoFooterLines({ paperSize }: { paperSize: PaperSize }) {
  const size = paperSize === '58mm' ? 'text-[9.5px]' : 'text-[10.5px]';
  return (
    <>
      <div className={`memo-footer-line my-px text-center font-semibold leading-[1.35] text-slate-700 ${size}`}>
        হিসাব যাচাই করে মূল্য পরিশোধ করুন • ধন্যবাদ, আবার আসবেন
      </div>
      <div className={`memo-footer-line memo-footer-branding my-px text-center font-bold leading-[1.35] tracking-[0.3px] text-slate-700 ${size}`}>
        Powered by amararot
      </div>
    </>
  );
}

/** POS thermal receipt used for the in-page print fallback (`body.is-printing-pos-memo`). */
function PosReceipt({ data, paperSize }: { data: CustomerCashMemoData; paperSize: PaperSize }) {
  const codeDisplay = memoCode(data);
  return (
    <div className={`${POS_RECEIPT} pos-${paperSize}`}>
      <div className="pos-header mb-0.5 text-center">
        <div className="pos-shop-title text-[15px] font-black leading-[1.2] [.pos-thermal-receipt.pos-58mm_&]:text-[12.5px]">
          {shopTitleFromProfile()}
        </div>
      </div>
      <div className={POS_DIVIDER} />
      <div className="pos-info-block text-[11.5px] leading-[1.35] [.pos-thermal-receipt.pos-58mm_&]:text-[10px] [.pos-thermal-receipt.pos-58mm_&]:leading-tight">
        <div className={POS_INFO_ROW}>
          <span className="pos-lbl font-bold">পাইকার:</span>
          <span className="pos-val-strong text-[1.05em] font-black">{data.customer.name}</span>
        </div>
        <div className={POS_INFO_ROW}>
          <span className="pos-lbl font-bold">কোড:</span>
          <span className="pos-val font-semibold">{codeDisplay || '-'}</span>
          <span className={POS_SPACER}>|</span>
          <span className="pos-lbl font-bold">মোবাইল:</span>
          <span className="pos-val font-semibold">{toBengaliNumber(data.customer.mobile || '') || '-'}</span>
        </div>
        <div className={POS_INFO_ROW}>
          <span className="pos-lbl font-bold">তারিখ:</span>
          <span className="pos-val font-semibold">{data.formattedDate}</span>
          <span className={POS_SPACER}>|</span>
          <span className="pos-lbl font-bold">সময়:</span>
          <span className="pos-val font-semibold">{data.formattedTime}</span>
        </div>
      </div>
      <div className={POS_DIVIDER} />
      <table className={POS_TABLE}>
        <thead>
          <tr>
            {POS_COLS.map((c) => (
              <th key={c.key} className={c.className}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.transactions.map((tx) => (
            <tr key={`${tx.kachiId}-${tx.rowId}`} className="pos-row">
              <td className={POS_COLS[0].className}>{memoWriter(tx)}</td>
              <td className={POS_COLS[1].className}>{toBengaliNumber(tx.quantity)}</td>
              <td className={POS_COLS[2].className}>{toBengaliNumber(tx.rate)}</td>
              <td className={POS_COLS[3].className}>{formatPrintNumberBengali(tx.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={POS_DIVIDER} />
      <div className="pos-totals-block leading-[1.4]">
        <div className="pos-totals-row flex items-baseline justify-between text-[11.5px] [.pos-thermal-receipt.pos-58mm_&]:text-[10px]">
          <span>মোট বিরা:</span>
          <span className="pos-val-strong text-[1.05em] font-black">
            {toBengaliNumber(data.totalQuantity)} বিরা ({toBengaliNumber(data.transactions.length)}টি এন্ট্রি)
          </span>
        </div>
        <div className="pos-grand-row mt-0.5 flex items-baseline justify-between">
          <span className="pos-grand-label text-[13.5px] font-black [.pos-thermal-receipt.pos-58mm_&]:text-[12px]">সর্বমোট টাকা:</span>
          <span className="pos-grand-value text-[16.5px] font-black [.pos-thermal-receipt.pos-58mm_&]:text-[14.5px]">
            ৳ {formatPrintNumberBengali(data.totalAmount)}
          </span>
        </div>
      </div>
      <div className={POS_DIVIDER} />
      <div className="pos-signatures mt-3.5 flex justify-between pt-0.5 text-[10.5px] font-bold [.pos-thermal-receipt.pos-58mm_&]:mt-2.5 [.pos-thermal-receipt.pos-58mm_&]:text-[9.5px]">
        {['ক্রেতার স্বাক্ষর', 'আড়ত স্বাক্ষর'].map((label) => (
          <div key={label} className="pos-sig-box w-[42%] text-center">
            <div className={POS_SIG_LINE} />
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="pos-footer mt-1.25 border-t border-dashed border-slate-300 pt-0.75 text-center text-[10.5px] [.pos-thermal-receipt.pos-58mm_&]:text-[9.5px]">
        <MemoFooterLines paperSize={paperSize} />
      </div>
    </div>
  );
}

/** Renders the last prepared receipt into the app shell's `#customer-cash-memo-print-container`. */
export function CashMemoPrintPortal() {
  useViewVersion('toka-memo-print');
  const state = getCashMemoPrintState();
  if (!state || typeof document === 'undefined') return null;
  const container = document.getElementById('customer-cash-memo-print-container');
  if (!container) return null;
  return createPortal(<PosReceipt data={state.data} paperSize={state.paperSize} />, container);
}

const MEMO_TABLE_COLS = [
  { key: 'kachi', label: 'কাঁচি / লেখক', className: 'memo-col-kachi' },
  { key: 'qty', label: 'বিরা', className: 'memo-col-qty' },
  { key: 'rate', label: 'দর', className: 'memo-col-rate' },
  { key: 'total', label: 'মোট টাকা', className: 'memo-col-total' },
] as const;

/** Body of the standalone popup memo (styled by the document's own <style>, see buildCashMemoStandaloneDocument). */
function CashMemoSlipBody({ data, paperSize, shopTitle }: { data: CustomerCashMemoData; paperSize: PaperSize; shopTitle: string }) {
  const codeDisplay = memoCode(data);
  const info = [
    { label: 'তারিখ:', value: `${data.formattedDate} (${data.formattedTime})` },
    { label: 'পাইকারের নাম:', value: data.customer.name, valueClass: 'memo-cust-name-val' },
    { label: 'Customer Code :', value: codeDisplay || '-' },
  ];
  return (
    <>
      <div className="memo-screen-toolbar no-print">
        <button type="button" id="memo-tool-print" className="memo-tool-btn memo-tool-btn-primary">
          <Printer width={14} height={14} aria-hidden /> প্রিন্ট করুন ({paperSize})
        </button>
        <button type="button" id="memo-tool-close" className="memo-tool-btn memo-tool-btn-close">
          <X width={14} height={14} aria-hidden /> বন্ধ করুন
        </button>
      </div>
      <div className="cash-memo-slip" id="cash-memo-slip">
        <div className="memo-header-simple" style={{ textAlign: 'center', paddingBottom: 5, marginBottom: 6, borderBottom: '1.5px solid #166534' }}>
          <div className="memo-brand-title">{shopTitle}</div>
        </div>
        <div className="memo-info-box">
          {info.map((row) => (
            <div key={row.label} className="memo-info-row">
              <span className="memo-info-lbl">{row.label}</span>
              <span className={`memo-info-val${row.valueClass ? ` ${row.valueClass}` : ''}`}>{row.value}</span>
            </div>
          ))}
        </div>
        <table className="memo-table">
          <thead>
            <tr>
              {MEMO_TABLE_COLS.map((c) => (
                <th key={c.key} className={c.className}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.transactions.map((tx) => (
              <tr key={`${tx.kachiId}-${tx.rowId}`} className="memo-table-row">
                <td className="memo-col-kachi">{memoWriter(tx)}</td>
                <td className="memo-col-qty">{toBengaliNumber(tx.quantity)}</td>
                <td className="memo-col-rate">৳ {toBengaliNumber(tx.rate)}</td>
                <td className="memo-col-total">৳ {formatPrintNumberBengali(tx.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="memo-summary-box">
          <div className="memo-summary-row">
            <span className="memo-info-lbl">মোট বিরা:</span>
            <span className="memo-info-val">
              {toBengaliNumber(data.totalQuantity)} বিরা ({toBengaliNumber(data.transactions.length)}টি এন্ট্রি)
            </span>
          </div>
          <div className="memo-summary-row memo-summary-grand">
            <span className="memo-grand-lbl">সর্বমোট প্রদেয়:</span>
            <span className="memo-grand-val">৳ {formatPrintNumberBengali(data.totalAmount)}</span>
          </div>
        </div>
        <div className="memo-footer" style={{ textAlign: 'center', marginTop: 5, paddingTop: 3, borderTop: '1px dashed #cbd5e1' }}>
          <div className="memo-footer-line" style={{ fontSize: paperSize === '58mm' ? '9.5px' : '10.5px', fontWeight: 600, color: '#334155', lineHeight: 1.35, margin: '1px 0' }}>
            হিসাব যাচাই করে মূল্য পরিশোধ করুন • ধন্যবাদ, আবার আসবেন
          </div>
          <div className="memo-footer-line memo-footer-branding" style={{ fontSize: paperSize === '58mm' ? '9.5px' : '10.5px', fontWeight: 700, color: '#334155', lineHeight: 1.35, letterSpacing: '0.3px', margin: '1px 0' }}>
            Powered by amararot
          </div>
        </div>
      </div>
    </>
  );
}

/** Stylesheet of the standalone popup memo (plain CSS: the popup does not load the app's Tailwind build). */
function cashMemoDocumentCss(paperSize: PaperSize): string {
  const is58mm = paperSize === '58mm';
  const slipWidth = is58mm ? '54mm' : '80mm';
  const slipPadding = is58mm ? '6px 5px' : '10px 12px';
  const baseFontSize = is58mm ? '11px' : '12px';
  const brandTitleSize = is58mm ? '15px' : '17.5px';
  return `    @page {
      size: ${is58mm ? '58mm auto' : '80mm auto'};
      margin: ${is58mm ? '2mm 1mm' : '3mm 3mm'};
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 100%;
      min-height: 100%;
      height: auto;
      margin: 0;
      padding: 0;
      background: #f8fafc;
      color: #0f172a;
      font-family: 'Hind Siliguri', 'SolaimanLipi', 'Kalpurush', -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: ${baseFontSize};
      overflow-x: hidden;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    @media print {
      html, body {
        overflow: visible !important;
        background: #ffffff !important;
        height: auto !important;
      }
      .no-print {
        display: none !important;
      }
      .cash-memo-slip {
        box-shadow: none !important;
        border: 1px dashed #000000 !important;
        margin: 0 auto !important;
        width: ${slipWidth} !important;
        max-width: ${slipWidth} !important;
        page-break-inside: auto !important;
        overflow: visible !important;
        padding: ${slipPadding} !important;
      }
      .memo-table-row {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
    }
    .memo-screen-toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: rgba(248, 250, 252, 0.96);
      backdrop-filter: blur(4px);
      padding: 10px 16px;
      max-width: ${is58mm ? '300px' : '380px'};
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      border-bottom: 1px solid #e2e8f0;
    }
    .memo-tool-btn {
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 700;
      border-radius: 6px;
      cursor: pointer;
      border: none;
    }
    .memo-tool-btn-primary {
      background: #15803d;
      color: #ffffff;
    }
    .memo-tool-btn-primary:hover {
      background: #166534;
    }
    .memo-tool-btn-close {
      background: #e2e8f0;
      color: #334155;
    }
    .memo-tool-btn-close:hover {
      background: #cbd5e1;
    }
    .cash-memo-slip {
      width: ${slipWidth};
      max-width: ${slipWidth};
      margin: 14px auto 30px auto;
      background: #ffffff;
      border: 1.5px solid #166534;
      border-radius: 6px;
      padding: ${slipPadding};
      box-shadow: 0 4px 14px rgba(0,0,0,0.08);
      position: relative;
    }
    .memo-bismillah {
      text-align: center;
      font-size: 10px;
      font-weight: 700;
      color: #166534;
      margin-bottom: 2px;
      letter-spacing: 0.3px;
    }
    .memo-brand-title {
      text-align: center;
      font-size: ${brandTitleSize};
      font-weight: 800;
      color: #14532d;
      line-height: 1.2;
    }
    .memo-owner-title {
      text-align: center;
      font-size: 12px;
      font-weight: 700;
      color: #15803d;
      margin-top: 2px;
      margin-bottom: 2px;
    }
    .memo-founder-title {
      font-size: 10.5px;
      font-weight: 600;
      color: #166534;
      margin-top: 1px;
      text-align: center;
    }
    .memo-subtitle {
      text-align: center;
      font-size: 10.5px;
      font-weight: 600;
      color: #166534;
      margin-bottom: 4px;
    }
    .memo-badge-wrap {
      text-align: center;
      margin: 4px 0 6px 0;
    }
    .memo-badge {
      display: inline-block;
      background: #14532d;
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      padding: 2px 10px;
      border-radius: 4px;
      letter-spacing: 0.3px;
    }
    .memo-info-box {
      background: #f0fdf4;
      border: 1px solid #86efac;
      border-radius: 5px;
      padding: 5px 6px;
      margin-bottom: 6px;
    }
    .memo-info-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 11px;
      line-height: 1.35;
    }
    .memo-info-lbl {
      color: #166534;
      font-weight: 700;
      white-space: nowrap;
    }
    .memo-info-val {
      font-weight: 800;
      color: #0f172a;
      text-align: right;
    }
    .memo-cust-name-val {
      font-size: 13px;
      color: #14532d;
    }
    .memo-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 6px;
      font-size: 10.5px;
    }
    .memo-table th {
      background: #f0fdf4;
      border-top: 1.2px solid #166534;
      border-bottom: 1.2px solid #166534;
      padding: 3px 2px;
      font-weight: 800;
      color: #14532d;
      font-size: 10px;
    }
    .memo-table td {
      padding: 3px 2px;
      border-bottom: 1px dashed #cbd5e1;
      color: #0f172a;
      vertical-align: middle;
    }
    .memo-table tbody tr:nth-child(even) {
      background-color: #f7fee7;
    }
    .memo-table tbody tr:last-child td {
      border-bottom: 1.2px solid #166534;
    }
    .memo-col-kachi {
      text-align: left;
      font-weight: 700;
      color: #166534;
      width: 32%;
    }
    .memo-col-qty {
      text-align: right;
      font-weight: 700;
      width: 20%;
    }
    .memo-col-rate {
      text-align: right;
      font-weight: 700;
      width: 22%;
    }
    .memo-col-total {
      text-align: right;
      font-weight: 800;
      color: #14532d;
      width: 26%;
    }
    .memo-summary-box {
      background: #f0fdf4;
      border: 1.2px solid #166534;
      border-radius: 5px;
      padding: 5px 6px;
      margin-bottom: 6px;
    }
    .memo-summary-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11.5px;
      line-height: 1.35;
    }
    .memo-summary-grand {
      border-top: 1px dashed #86efac;
      margin-top: 3px;
      padding-top: 3px;
    }
    .memo-grand-lbl {
      font-weight: 800;
      color: #14532d;
      font-size: 12.5px;
    }
    .memo-grand-val {
      font-weight: 800;
      color: #14532d;
      font-size: 15px;
    }
    .memo-footer {
      text-align: center;
      border-top: 1px dotted #cbd5e1;
      padding-top: 5px;
      margin-top: 5px;
      font-size: 9px;
      color: #64748b;
      line-height: 1.3;
    }
`;
}

/** Popup-only behaviour: toolbar buttons + auto print once fonts/layout are ready. */
const CASH_MEMO_DOCUMENT_SCRIPT = `
document.getElementById('memo-tool-print').addEventListener('click', function () { window.print(); });
document.getElementById('memo-tool-close').addEventListener('click', function () { window.close(); });
window.addEventListener('load', function () {
  setTimeout(function () { window.focus(); window.print(); }, 350);
});`;

/** Complete HTML document written into the print popup window. */
export function buildCashMemoStandaloneDocument(data: CustomerCashMemoData, paperSize: PaperSize, shopTitle: string): string {
  const markup = renderToStaticMarkup(
    <html lang="bn">
      <head>
        <meta charSet="UTF-8" />
        <title>{`ক্যাশ মেমো - ${data.customer.name} (${paperSize}) - ${data.formattedDate}`}</title>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
        <style dangerouslySetInnerHTML={{ __html: cashMemoDocumentCss(paperSize) }} />
      </head>
      <body>
        <CashMemoSlipBody data={data} paperSize={paperSize} shopTitle={shopTitle} />
        <script dangerouslySetInnerHTML={{ __html: CASH_MEMO_DOCUMENT_SCRIPT }} />
      </body>
    </html>
  );
  return `<!DOCTYPE html>${markup}`;
}
