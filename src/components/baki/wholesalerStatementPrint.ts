/**
 * Wholesaler Statement Print Manager (পাইকারের স্টেটমেন্ট প্রিন্ট)
 * Provides two distinct statement options:
 * Option A: সম্পূর্ণ স্টেটমেন্ট (Full running ledger with chronological balance)
 * Option B: নির্দিষ্ট দিনের স্টেটমেন্ট (Single day statement with Opening Balance, Day Due, Day Paid, and Closing Balance)
 */

import { toast } from 'sonner';
import { icon } from '@/src/lib/icons';
import { storageService } from '../../services/storage/storageService';
import {
  toBengaliNumber,
  toDisplayDate,
  toCanonicalDateKey,
  parseDateStringToDate,
  formatPrintNumberBengali,
  escapeHtml,
  getFormattedToday,
  getFormattedBengaliTime
} from '../../utils/bengali';
import { formatCustomerCode } from '../../utils/calculations';
import { PAN_LEAF_HEADER_LOGO_SVG } from '../chalan/chalanManager';
import { KOTIYAN_PAN_LEAF_WATERMARK_SVG } from '../kotiyan/kotiyanManager';
import type { Customer, DueEntry, PaymentEntry } from '../../types/index';

export type StatementOption = 'full' | 'single_day';

let statementActiveCustomerId: string | null = null;
let currentStatementOption: StatementOption = 'full';
let currentStatementDate: string = getFormattedToday();

export function openWholesalerStatementModal(customerId?: string): void {
  if (!storageService.canPerformAction('baki', 'print')) {
    toast.warning('আপনার অ্যাকাউন্টে স্টেটমেন্ট প্রিন্ট করার অনুমতি নেই।');
    return;
  }
  const targetId = customerId || storageService.getSelectedBakiCustomerId();
  if (!targetId) {
    toast.warning('অনুগ্রহ করে আগে একজন পাইকার নির্বাচন করুন!');
    return;
  }
  statementActiveCustomerId = targetId;
  const cust = storageService.findCustomerById(targetId);
  if (!cust) return;

  const modal = document.getElementById('modal-wholesaler-statement');
  if (!modal) return;

  const custNameEl = document.getElementById('statement-modal-cust-name');
  const custInfoEl = document.getElementById('statement-modal-cust-info');
  const dateInput = document.getElementById('statement-modal-date-input') as HTMLInputElement | null;
  const radioFull = document.getElementById('statement-radio-full') as HTMLInputElement | null;
  const radioDay = document.getElementById('statement-radio-day') as HTMLInputElement | null;
  const dateRow = document.getElementById('statement-modal-date-row');

  if (custNameEl) {
    custNameEl.textContent = `${cust.name} (কোড: ${toBengaliNumber(formatCustomerCode(cust.customerCode))})`;
  }
  if (custInfoEl) {
    custInfoEl.textContent = `ঠিকানা: ${cust.address || 'উল্লেখ নেই'} | মোবাইল: ${toBengaliNumber(cust.mobile || 'উল্লেখ নেই')}`;
  }

  currentStatementOption = 'full';
  if (radioFull) radioFull.checked = true;
  if (radioDay) radioDay.checked = false;
  if (dateRow) dateRow.style.display = 'none';

  currentStatementDate = getFormattedToday();
  if (dateInput) {
    // Set today in YYYY-MM-DD for date input
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    dateInput.value = `${y}-${m}-${d}`;
  }

  modal.classList.add('active');
}

export function closeWholesalerStatementModal(): void {
  const modal = document.getElementById('modal-wholesaler-statement');
  if (modal) modal.classList.remove('active');
}

export function handleStatementOptionChange(option: StatementOption): void {
  currentStatementOption = option;
  const dateRow = document.getElementById('statement-modal-date-row');
  if (dateRow) {
    dateRow.style.display = option === 'single_day' ? 'block' : 'none';
  }
}

interface MergedTransaction {
  id: string;
  type: 'due' | 'payment';
  dateStr: string;
  parsedDate: Date;
  canonicalKey: string;
  amount: number;
  description: string;
  reference?: string;
}

export function generateStatementData(customerId: string, option: StatementOption, targetDateStr?: string) {
  const customer = storageService.findCustomerById(customerId);
  const ledger = storageService.getDueLedger(customerId);
  const dues = ledger.dueEntries || [];
  const payments = ledger.paymentEntries || [];

  // Merge and sort chronologically
  const transactions: MergedTransaction[] = [];
  dues.forEach((d) => {
    const pd = parseDateStringToDate(d.date) || parseDateStringToDate(d.createdAt) || new Date();
    transactions.push({
      id: d.id,
      type: 'due',
      dateStr: toDisplayDate(d.date, true),
      parsedDate: pd,
      canonicalKey: toCanonicalDateKey(pd),
      amount: Number(d.amount) || 0,
      description: d.description || 'বাকি এন্ট্রি',
      reference: d.kotiyanRef
    });
  });

  payments.forEach((p) => {
    const pd = parseDateStringToDate(p.date) || parseDateStringToDate(p.createdAt) || new Date();
    transactions.push({
      id: p.id,
      type: 'payment',
      dateStr: toDisplayDate(p.date, true),
      parsedDate: pd,
      canonicalKey: toCanonicalDateKey(pd),
      amount: Number(p.amount) || 0,
      description: p.description || 'নগদ জমা / আদায়',
      reference: p.cashKhataRef
    });
  });

  transactions.sort((a, b) => a.parsedDate.getTime() - b.parsedDate.getTime());

  if (option === 'full') {
    let runningBalance = 0;
    let totalDue = 0;
    let totalPaid = 0;

    const rows = transactions.map((t) => {
      if (t.type === 'due') {
        runningBalance += t.amount;
        totalDue += t.amount;
      } else {
        runningBalance -= t.amount;
        totalPaid += t.amount;
      }
      return {
        ...t,
        runningBalance: Math.round(runningBalance * 100) / 100
      };
    });

    return {
      option: 'full' as const,
      customer,
      rows,
      totalDue: Math.round(totalDue * 100) / 100,
      totalPaid: Math.round(totalPaid * 100) / 100,
      finalBalance: Math.round(runningBalance * 100) / 100,
      statementPeriodText: 'শুরু হতে অদ্যবধি সম্পূর্ণ লেজার হিস্ট্রি'
    };
  } else {
    // Single Day Statement
    const targetKey = toCanonicalDateKey(targetDateStr || new Date());
    let openingDue = 0;
    let openingPaid = 0;

    const dayTransactions: MergedTransaction[] = [];
    let dayTotalDue = 0;
    let dayTotalPaid = 0;

    transactions.forEach((t) => {
      if (t.canonicalKey < targetKey) {
        if (t.type === 'due') openingDue += t.amount;
        else openingPaid += t.amount;
      } else if (t.canonicalKey === targetKey) {
        dayTransactions.push(t);
        if (t.type === 'due') dayTotalDue += t.amount;
        else dayTotalPaid += t.amount;
      }
    });

    const openingBalance = Math.round((openingDue - openingPaid) * 100) / 100;
    const closingBalance = Math.round((openingBalance + dayTotalDue - dayTotalPaid) * 100) / 100;

    return {
      option: 'single_day' as const,
      customer,
      targetDateFormatted: toDisplayDate(targetDateStr || new Date(), true),
      openingBalance,
      dayTotalDue: Math.round(dayTotalDue * 100) / 100,
      dayTotalPaid: Math.round(dayTotalPaid * 100) / 100,
      closingBalance,
      dayTransactions,
      statementPeriodText: `তারিখ: ${toDisplayDate(targetDateStr || new Date(), true)} (নির্দিষ্ট দিনের হিসাব)`
    };
  }
}

export function buildWholesalerStatementHtml(data: ReturnType<typeof generateStatementData>): string {
  const cust = data.customer || {
    name: 'পাইকার',
    customerCode: '000',
    address: '',
    mobile: ''
  };

  const printTimeStr = getFormattedBengaliTime(new Date());
  const printDateStr = getFormattedToday(true);

  let bodyContentHtml = '';

  if (data.option === 'full') {
    bodyContentHtml = `
      <!-- Financial Overview Cards -->
      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 16px;">
        <div style="border: 1.5px solid #fca5a5; background: #fff5f5; border-radius: 6px; padding: 10px 14px; text-align: center;">
          <div style="font-size: 12px; font-weight: 700; color: #991b1b;">মোট বাকি (সারাজীবন)</div>
          <div style="font-size: 20px; font-weight: 800; color: #dc2626; margin-top: 2px;">
            ৳ ${formatPrintNumberBengali(data.totalDue)}
          </div>
        </div>
        <div style="border: 1.5px solid #86efac; background: #f0fdf4; border-radius: 6px; padding: 10px 14px; text-align: center;">
          <div style="font-size: 12px; font-weight: 700; color: #166534;">মোট পরিশোধ / জমা</div>
          <div style="font-size: 20px; font-weight: 800; color: #15803d; margin-top: 2px;">
            ৳ ${formatPrintNumberBengali(data.totalPaid)}
          </div>
        </div>
        <div style="border: 2px solid #14532d; background: #14532d; color: #ffffff; border-radius: 6px; padding: 10px 14px; text-align: center;">
          <div style="font-size: 12px; font-weight: 700; color: #bbf7d0;">বর্তমান অবশিষ্ট মোট পাওনা</div>
          <div style="font-size: 22px; font-weight: 800; color: #ffffff; margin-top: 2px;">
            ৳ ${formatPrintNumberBengali(data.finalBalance)}
          </div>
        </div>
      </div>

      <!-- Transaction Table -->
      <table class="statement-table">
        <thead>
          <tr>
            <th style="width: 45px; text-align: center;">ক্রঃ</th>
            <th style="width: 95px; text-align: left;">তারিখ</th>
            <th style="text-align: left;">বিবরণ / রেফারেন্স</th>
            <th style="width: 105px; text-align: right;">বাকি (৳)</th>
            <th style="width: 105px; text-align: right;">জমা (৳)</th>
            <th style="width: 120px; text-align: right;">জের / ব্যালেন্স (৳)</th>
          </tr>
        </thead>
        <tbody>
          ${
            data.rows.length === 0
              ? `<tr><td colspan="6" style="text-align: center; padding: 24px; color: #64748b;">কোনো লেনদেনের তথ্য পাওয়া যায়নি</td></tr>`
              : data.rows
                  .map(
                    (r, idx) => `
                <tr>
                  <td style="text-align: center; font-weight: 700; color: #475569;">${toBengaliNumber(idx + 1)}</td>
                  <td style="font-weight: 600; white-space: nowrap;">${escapeHtml(r.dateStr)}</td>
                  <td style="font-weight: 600;">
                    ${escapeHtml(r.description)}
                    ${r.reference ? `<span style="font-size: 10.5px; color: #64748b; margin-left: 4px;">(${escapeHtml(r.reference)})</span>` : ''}
                  </td>
                  <td style="text-align: right; font-weight: 700; color: #b91c1c;">
                    ${r.type === 'due' ? `৳ ${formatPrintNumberBengali(r.amount)}` : '—'}
                  </td>
                  <td style="text-align: right; font-weight: 700; color: #059669;">
                    ${r.type === 'payment' ? `৳ ${formatPrintNumberBengali(r.amount)}` : '—'}
                  </td>
                  <td style="text-align: right; font-weight: 800; color: ${r.runningBalance >= 0 ? '#14532d' : '#0284c7'};">
                    ৳ ${formatPrintNumberBengali(r.runningBalance)}
                  </td>
                </tr>
              `
                  )
                  .join('')
          }
        </tbody>
        <tfoot>
          <tr style="background: #eefbf2; border-top: 2px solid #14532d; font-weight: 800;">
            <td colspan="3" style="text-align: right; font-size: 14.5px; color: #14532d; padding: 8px;">
              সর্বমোট সমষ্টি:
            </td>
            <td style="text-align: right; font-size: 15px; color: #dc2626; padding: 8px;">
              ৳ ${formatPrintNumberBengali(data.totalDue)}
            </td>
            <td style="text-align: right; font-size: 15px; color: #15803d; padding: 8px;">
              ৳ ${formatPrintNumberBengali(data.totalPaid)}
            </td>
            <td style="text-align: right; font-size: 16px; color: #14532d; padding: 8px;">
              ৳ ${formatPrintNumberBengali(data.finalBalance)}
            </td>
          </tr>
        </tfoot>
      </table>
    `;
  } else {
    // Single Day Option
    bodyContentHtml = `
      <!-- Single Day 4 Metric Balance Cards -->
      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px;">
        <div style="border: 1.5px solid #cbd5e1; background: #f8fafc; border-radius: 6px; padding: 10px 12px; text-align: center;">
          <div style="font-size: 11.5px; font-weight: 700; color: #475569;">১. পূর্বের জের (Opening)</div>
          <div style="font-size: 18px; font-weight: 800; color: #0f172a; margin-top: 3px;">
            ৳ ${formatPrintNumberBengali(data.openingBalance)}
          </div>
        </div>
        <div style="border: 1.5px solid #fca5a5; background: #fff5f5; border-radius: 6px; padding: 10px 12px; text-align: center;">
          <div style="font-size: 11.5px; font-weight: 700; color: #991b1b;">২. দিনের মোট বাকি (+)</div>
          <div style="font-size: 18px; font-weight: 800; color: #dc2626; margin-top: 3px;">
            ৳ ${formatPrintNumberBengali(data.dayTotalDue)}
          </div>
        </div>
        <div style="border: 1.5px solid #86efac; background: #f0fdf4; border-radius: 6px; padding: 10px 12px; text-align: center;">
          <div style="font-size: 11.5px; font-weight: 700; color: #166534;">৩. দিনের মোট জমা (−)</div>
          <div style="font-size: 18px; font-weight: 800; color: #15803d; margin-top: 3px;">
            ৳ ${formatPrintNumberBengali(data.dayTotalPaid)}
          </div>
        </div>
        <div style="border: 2px solid #14532d; background: #14532d; color: #ffffff; border-radius: 6px; padding: 10px 12px; text-align: center;">
          <div style="font-size: 11.5px; font-weight: 700; color: #bbf7d0;">৪. অবশিষ্ট মোট পাওনা</div>
          <div style="font-size: 20px; font-weight: 800; color: #ffffff; margin-top: 3px;">
            ৳ ${formatPrintNumberBengali(data.closingBalance)}
          </div>
        </div>
      </div>

      <div style="margin-bottom: 8px; font-size: 13.5px; font-weight: 700; color: #14532d; display: flex; align-items: center; gap: 6px;">
        <span>${icon('clipboard')}</span> <span>${data.targetDateFormatted} তারিখের লেনদেন তালিকা:</span>
      </div>

      <!-- Single Day Transactions Table -->
      <table class="statement-table">
        <thead>
          <tr>
            <th style="width: 45px; text-align: center;">ক্রঃ</th>
            <th style="text-align: left;">বিবরণ / নোট</th>
            <th style="width: 140px; text-align: center;">লেনদেনের ধরন</th>
            <th style="width: 130px; text-align: right;">টাকা (৳)</th>
          </tr>
        </thead>
        <tbody>
          ${
            data.dayTransactions.length === 0
              ? `<tr><td colspan="4" style="text-align: center; padding: 24px; color: #64748b;">এই নির্দিষ্ট দিনে কোনো লেনদেন হয়নি। পূর্ববর্তী পাওনা অপরিবর্তিত রয়েছে।</td></tr>`
              : data.dayTransactions
                  .map(
                    (r, idx) => `
                <tr>
                  <td style="text-align: center; font-weight: 700; color: #475569;">${toBengaliNumber(idx + 1)}</td>
                  <td style="font-weight: 600;">
                    ${escapeHtml(r.description)}
                    ${r.reference ? `<span style="font-size: 11px; color: #64748b; margin-left: 6px;">(${escapeHtml(r.reference)})</span>` : ''}
                  </td>
                  <td style="text-align: center;">
                    ${
                      r.type === 'due'
                        ? `<span style="background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; padding: 2px 8px; border-radius: 4px; font-size: 11.5px; font-weight: 800;">${icon('dotRed')} বাকি</span>`
                        : `<span style="background: #dcfce7; color: #15803d; border: 1px solid #86efac; padding: 2px 8px; border-radius: 4px; font-size: 11.5px; font-weight: 800;">${icon('dotGreen')} নগদ জমা</span>`
                    }
                  </td>
                  <td style="text-align: right; font-weight: 800; font-size: 14.5px; color: ${r.type === 'due' ? '#dc2626' : '#15803d'};">
                    ৳ ${formatPrintNumberBengali(r.amount)}
                  </td>
                </tr>
              `
                  )
                  .join('')
          }
        </tbody>
        <tfoot>
          <tr style="background: #f8fafc; border-top: 1.5px solid #cbd5e1; font-weight: 700;">
            <td colspan="2" style="text-align: right; color: #475569; padding: 6px 10px;">দিনের হিসাব সমন্বয়:</td>
            <td style="text-align: center; color: #166534; font-size: 12.5px;">(বাকি − জমা)</td>
            <td style="text-align: right; font-size: 14.5px; font-weight: 800; color: #0f172a; padding: 6px 10px;">
              ৳ ${formatPrintNumberBengali(data.dayTotalDue - data.dayTotalPaid)}
            </td>
          </tr>
          <tr style="background: #eefbf2; border-top: 2px solid #14532d; font-weight: 800;">
            <td colspan="3" style="text-align: right; font-size: 15px; color: #14532d; padding: 8px;">
              দিনের শেষে চূড়ান্ত অবশিষ্ট পাওনা (সমাপনী ব্যালেন্স):
            </td>
            <td style="text-align: right; font-size: 17px; color: #14532d; padding: 8px;">
              ৳ ${formatPrintNumberBengali(data.closingBalance)}
            </td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  const businessProfile = storageService.getBusinessProfile();
  const aratName = (businessProfile.aratName || '').trim();
  const bismillahText = (businessProfile.bismillahText || '').trim();
  const ownerClean = (businessProfile.ownerName || '').trim().replace(/^প্রোঃ\s*/, '');
  const markaClean = (businessProfile.marka || '').trim().replace(/^মার্কা\s*[-–:]\s*/, '');
  const founderClean = (businessProfile.founder || '').trim().replace(/^প্রতিষ্ঠাতা\s*[:ঃ]?\s*/, '');
  const addressClean = (businessProfile.address || '').trim().replace(/^ঠিকানা\s*[-–:]\s*/, '');
  const phoneClean = (businessProfile.phone || '').trim();
  const statementMetaParts: string[] = [];
  if (founderClean) statementMetaParts.push(`প্রতিষ্ঠাতা: ${founderClean}`);
  if (addressClean) statementMetaParts.push(addressClean);
  if (phoneClean) statementMetaParts.push(`মোবাইল: ${toBengaliNumber(phoneClean)}`);

  return `<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>পাইকার লেজার স্টেটমেন্ট - ${escapeHtml(cust.name)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: 'Hind Siliguri', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #ffffff;
      color: #0f172a;
      line-height: 1.4;
      padding: 16mm 14mm;
    }
    .no-print {
      display: flex;
    }
    @media print {
      body {
        padding: 8mm 6mm !important;
      }
      .no-print {
        display: none !important;
      }
      @page {
        size: A4 portrait;
        margin: 8mm 6mm;
      }
    }
    .statement-header {
      text-align: center;
      border-bottom: 2px solid #14532d;
      padding-bottom: 10px;
      margin-bottom: 12px;
      position: relative;
    }
    .arat-bismillah {
      font-size: 12px;
      font-weight: 700;
      color: #166534;
      margin-bottom: 2px;
    }
    .arat-name {
      font-size: 24px;
      font-weight: 800;
      color: #14532d;
      letter-spacing: -0.01em;
      line-height: 1.2;
    }
    .arat-proprietor {
      font-size: 13.5px;
      font-weight: 700;
      color: #15803d;
      margin-top: 2px;
    }
    .arat-marka {
      font-size: 12px;
      font-weight: 700;
      color: #166534;
      margin-top: 1px;
    }
    .arat-founder {
      font-size: 12px;
      font-weight: 600;
      color: #475569;
      margin-top: 1px;
    }
    .doc-badge-title {
      display: inline-block;
      margin-top: 6px;
      padding: 3px 14px;
      background: #14532d;
      color: #ffffff;
      font-weight: 800;
      font-size: 13.5px;
      border-radius: 4px;
      letter-spacing: 0.5px;
    }
    .wholesaler-info-box {
      border: 1.5px solid #86efac;
      background: #f0fdf4;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 14px;
      display: grid;
      grid-template-columns: 1.5fr 1fr;
      gap: 6px 14px;
      font-size: 13px;
    }
    .info-line {
      display: flex;
      gap: 6px;
    }
    .info-lbl {
      color: #166534;
      font-weight: 700;
      white-space: nowrap;
    }
    .info-val {
      color: #0f172a;
      font-weight: 700;
    }
    .statement-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      margin-bottom: 16px;
    }
    .statement-table th {
      background: #eefbf2;
      border-top: 1.5px solid #14532d;
      border-bottom: 1.5px solid #14532d;
      border-right: 1px solid #86efac;
      color: #14532d;
      font-weight: 700;
      font-size: 12.5px;
      padding: 6px 8px;
      line-height: 1.25;
    }
    .statement-table th:last-child {
      border-right: none;
    }
    .statement-table td {
      border-bottom: 1px solid #e2e8f0;
      border-right: 1px solid #f1f5f9;
      padding: 6px 8px;
      font-size: 13px;
    }
    .statement-table td:last-child {
      border-right: none;
    }
    .statement-table tbody tr:nth-child(even) {
      background-color: #fbfdfc;
    }
    .sign-row {
      margin-top: 36px;
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 16px;
      text-align: center;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .sign-line {
      border-top: 1px dashed #64748b;
      padding-top: 4px;
      font-size: 12px;
      font-weight: 700;
      color: #334155;
    }
    .toolbar {
      justify-content: space-between;
      align-items: center;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 14px;
      margin-bottom: 16px;
    }
    .btn {
      padding: 8px 16px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 13.5px;
      cursor: pointer;
      border: none;
    }
    .btn-print {
      background: #15803d;
      color: #ffffff;
    }
    .btn-close {
      background: #e2e8f0;
      color: #334155;
    }
  </style>
</head>
<body>
  <div class="toolbar no-print print:hidden!">
    <div style="display: flex; align-items: center; gap: 8px;">
      <button type="button" class="btn btn-print py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10" onclick="window.print()">
        ${icon('printer')} প্রিন্ট করুন
      </button>
      <span style="font-size: 12.5px; color: #475569; font-weight: 600;">
        কাগজের সাইজ: A4 Portrait | প্রিন্ট বা সেভ PDF করতে প্রিন্ট বাটনে চাপ দিন
      </span>
    </div>
    <button type="button" class="btn btn-close py-2 px-3.5 gap-1.5 inline-flex items-center justify-center text-[13.5px] font-semibold rounded-md cursor-pointer [transition:background-color_0.15s_ease,border-color_0.15s_ease,color_0.15s_ease,box-shadow_0.15s_ease] [border:1px_solid_transparent] [font-family:inherit] whitespace-nowrap min-h-9 [.chalan-prep-actions_&]:py-1.75! [.chalan-prep-actions_&]:px-3.25! [.chalan-prep-actions_&]:text-[13.5px]! [.chalan-prep-actions_&]:font-bold! [.chalan-prep-actions_&]:min-h-9 [.chalan-prep-actions_&]:rounded-md max-lg:[.chalan-prep-actions_&]:py-2.25! max-lg:[.chalan-prep-actions_&]:px-3.75! max-lg:[.chalan-prep-actions_&]:text-[14.5px]! max-lg:[.chalan-prep-actions_&]:min-h-10.5 print:hidden! not-print:[#add-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#add-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#edit-kachi-modal_.modal-footer_&]:text-[15px] not-print:[#edit-kachi-modal_.modal-footer_&]:min-h-10 not-print:[#select-chalan-modal_.modal-footer_&]:text-[15px] not-print:[#select-chalan-modal_.modal-footer_&]:min-h-10 not-print:[#customer-cash-memo-modal_.modal-footer_&&]:text-[15px] not-print:[#customer-cash-memo-modal_.modal-footer_&&]:min-h-10" onclick="window.close()">
      উইন্ডো বন্ধ করুন
    </button>
  </div>

  <div class="statement-header">
    ${bismillahText ? `<div class="arat-bismillah">${escapeHtml(bismillahText)}</div>` : ''}
    <div class="arat-name">${escapeHtml(aratName)}</div>
    ${ownerClean ? `<div class="arat-proprietor">প্রোঃ ${escapeHtml(ownerClean)}</div>` : ''}
    ${markaClean ? `<div class="arat-marka">মার্কা - ${escapeHtml(markaClean)}</div>` : ''}
    ${statementMetaParts.length > 0 ? `<div class="arat-founder">${escapeHtml(statementMetaParts.join(' • '))}</div>` : ''}
    <div class="doc-badge-title">
      ${data.option === 'full' ? 'পাইকার লেজার স্টেটমেন্ট (পূর্ণাঙ্গ বিবরণী)' : 'পাইকারের দৈনিক হিসাব স্টেটমেন্ট'}
    </div>
  </div>

  <!-- Wholesaler & Date Meta Block -->
  <div class="wholesaler-info-box">
    <div class="info-line">
      <span class="info-lbl print:[.kotiyan-print-info-cell-date_&]:text-[14.5px]! print:[.kotiyan-print-info-cell-date_&]:font-bold! print:[.kotiyan-print-info-cell-date_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:text-[#166534]! print:font-extrabold! print:whitespace-nowrap!">পাইকারের নাম:</span>
      <span class="info-val print:text-[#0f172a]! print:font-extrabold! print:whitespace-nowrap!">${escapeHtml(cust.name)}</span>
    </div>
    <div class="info-line">
      <span class="info-lbl print:[.kotiyan-print-info-cell-date_&]:text-[14.5px]! print:[.kotiyan-print-info-cell-date_&]:font-bold! print:[.kotiyan-print-info-cell-date_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:text-[#166534]! print:font-extrabold! print:whitespace-nowrap!">পার্টি কোড:</span>
      <span class="info-val print:text-[#0f172a]! print:font-extrabold! print:whitespace-nowrap!">${toBengaliNumber(formatCustomerCode(cust.customerCode))}</span>
    </div>
    <div class="info-line">
      <span class="info-lbl print:[.kotiyan-print-info-cell-date_&]:text-[14.5px]! print:[.kotiyan-print-info-cell-date_&]:font-bold! print:[.kotiyan-print-info-cell-date_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:text-[#166534]! print:font-extrabold! print:whitespace-nowrap!">ঠিকানা:</span>
      <span class="info-val print:text-[#0f172a]! print:font-extrabold! print:whitespace-nowrap!">${cust.address ? escapeHtml(cust.address) : 'উল্লেখ নেই'}</span>
    </div>
    <div class="info-line">
      <span class="info-lbl print:[.kotiyan-print-info-cell-date_&]:text-[14.5px]! print:[.kotiyan-print-info-cell-date_&]:font-bold! print:[.kotiyan-print-info-cell-date_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:text-[#166534]! print:font-extrabold! print:whitespace-nowrap!">মোবাইল নম্বর:</span>
      <span class="info-val print:text-[#0f172a]! print:font-extrabold! print:whitespace-nowrap!">${cust.mobile ? toBengaliNumber(escapeHtml(cust.mobile)) : 'উল্লেখ নেই'}</span>
    </div>
    <div class="info-line" style="grid-column: span 2; border-top: 1px dashed #bbf7d0; padding-top: 4px; margin-top: 2px;">
      <span class="info-lbl print:[.kotiyan-print-info-cell-date_&]:text-[14.5px]! print:[.kotiyan-print-info-cell-date_&]:font-bold! print:[.kotiyan-print-info-cell-date_&]:text-[#166534]! print:[#view-kotiyan.active_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:[body.is-printing-kotiyan_.kotiyan-print-container.paper-a3_.kotiyan-print-info-cell-date_&]:text-[15.5px]! print:text-[#166534]! print:font-extrabold! print:whitespace-nowrap!">স্টেটমেন্টের পরিধি:</span>
      <span class="info-val print:text-[#0f172a]! print:font-extrabold! print:whitespace-nowrap!" style="color: #14532d;">${escapeHtml(data.statementPeriodText)}</span>
      <span style="margin-left: auto; font-size: 11.5px; color: #64748b;">প্রিন্টের সময়: ${printDateStr}, ${printTimeStr}</span>
    </div>
  </div>

  <!-- Main Statement Content -->
  ${bodyContentHtml}

  <!-- Footer Signatures -->
  <div class="sign-row">
    <div>
      <div class="sign-line">হিসাব প্রস্তুতকারক</div>
    </div>
    <div>
      <div class="sign-line">পাইকারের স্বাক্ষর</div>
    </div>
    <div>
      <div class="sign-line">আড়ত পরিচালকের স্বাক্ষর</div>
    </div>
  </div>
</body>
</html>`;
}

export function handlePrintWholesalerStatement(): void {
  if (!storageService.canPerformAction('baki', 'print')) {
    toast.warning('আপনার অ্যাকাউন্টে স্টেটমেন্ট প্রিন্ট করার অনুমতি নেই।');
    return;
  }
  if (!statementActiveCustomerId) return;
  const dateInput = document.getElementById('statement-modal-date-input') as HTMLInputElement | null;
  const chosenDate = dateInput?.value || getFormattedToday(false);

  const data = generateStatementData(statementActiveCustomerId, currentStatementOption, chosenDate);
  const html = buildWholesalerStatementHtml(data);

  let printWindow: Window | null = null;
  try {
    printWindow = window.open('', '_blank');
  } catch (e) {
    console.error('window.open failed:', e);
  }

  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    setTimeout(() => {
      try {
        printWindow?.focus();
        printWindow?.print();
      } catch (err) {
        console.error('print failed:', err);
      }
    }, 300);
  } else {
    // Fallback: render into an invisible iframe or print page
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.top = '0';
    iframe.style.left = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.opacity = '0.01';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 2000);
      }, 400);
    }
  }

  closeWholesalerStatementModal();
}
