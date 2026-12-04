/**
 * Math and calculation utilities for Toka, Kachi, Kotiyan, and Chalan
 */

import { toBengaliNumber, parseBengaliOrEnglishNumber } from './bengali';
import type { Kachi, KachiRow, ChalanDeductions } from '../types/index';

/**
 * Standard Chalan commission rate: default 12%
 */
export const DEFAULT_CHALAN_COMMISSION_PERCENT = 12;
export const CHALAN_COMMISSION_RATE = 0.12;

/**
 * Calculate commission: পণ্যমূল্য × কমিশন %
 */
export function calculateChalanCommission(
  productPrice: number,
  ratePercent: number = DEFAULT_CHALAN_COMMISSION_PERCENT
): number {
  const price = Number(productPrice) || 0;
  const pct = typeof ratePercent === 'number' && !isNaN(ratePercent) && ratePercent >= 0
    ? ratePercent
    : DEFAULT_CHALAN_COMMISSION_PERCENT;
  const rawCommission = price * (pct / 100);
  // Round to nearest whole Taka: >= 0.50 rounds up, < 0.50 rounds down
  return Math.round(rawCommission + Number.EPSILON);
}

/**
 * Calculate total deductions = কমিশন + পানি + হাসিল + কুলি + ভাড়া + বেচাল
 */
export function calculateTotalChalanDeductions(
  commission: number,
  deductions: Partial<ChalanDeductions>
): number {
  const com = Number(commission) || 0;
  const p = Number(parseBengaliOrEnglishNumber(deductions.pani)) || 0;
  const h = Number(parseBengaliOrEnglishNumber(deductions.hasil)) || 0;
  const b = Number(parseBengaliOrEnglishNumber(deductions.bhara)) || 0;
  const be = Number(parseBengaliOrEnglishNumber(deductions.bechal)) || 0;
  // Kuli amount (using kuli or onnano, whichever is provided, without double counting)
  const ku = (deductions.kuli !== undefined && deductions.kuli !== null && String(deductions.kuli).trim() !== '')
    ? (Number(parseBengaliOrEnglishNumber(deductions.kuli)) || 0)
    : (Number(parseBengaliOrEnglishNumber(deductions.onnano)) || 0);
  const ka = Number(parseBengaliOrEnglishNumber(deductions.kata)) || 0;
  return com + p + h + ku + ka + b + be;
}

/**
 * Calculate intermediate: কর্তন বাদে (পণ্যমূল্য - মোট কর্তন)
 */
export function calculateChalanAfterKorton(productPrice: number, totalDeductions: number): number {
  const price = Number(productPrice) || 0;
  const deduct = Number(totalDeductions) || 0;
  return Math.round((price - deduct) * 100) / 100;
}

/**
 * Calculate intermediate: (-) হাওলাদ বাদ দেওয়ার পরের টাকা (কর্তন বাদে - হাওলাদ)
 */
export function calculateChalanAfterHowlad(afterKorton: number, howlad: number | string): number {
  const base = Number(afterKorton) || 0;
  const loan = Number(parseBengaliOrEnglishNumber(howlad)) || 0;
  return Math.round((base - loan) * 100) / 100;
}

/**
 * Calculate intermediate: বৃদ্ধি সহ (legacy / alternative)
 */
export function calculateChalanWithBriddhi(afterKorton: number, briddhi: number | string): number {
  const base = Number(afterKorton) || 0;
  const inc = Number(parseBengaliOrEnglishNumber(briddhi)) || 0;
  return Math.round((base + inc) * 100) / 100;
}

/**
 * Calculate final total: সর্বমোট টাকা = (হাওলাদ বাদে মোট + বৃদ্ধি)
 * সঠিক সূত্র:
 * ১. পণ্যমূল্য/কাঁচামূল্য − মোট কর্তন = কর্তন বাদে
 * ২. কর্তন বাদে − হাওলাদ = হাওলাদ বাদে মোট
 * ৩. হাওলাদ বাদে মোট + বৃদ্ধি = সর্বমোট
 */
export function calculateChalanFinalGrandTotal(
  afterHowlad: number,
  briddhi: number | string
): number {
  const base = Number(afterHowlad) || 0;
  const inc = Number(parseBengaliOrEnglishNumber(briddhi)) || 0;
  return Math.round((base + inc) * 100) / 100;
}

/**
 * Calculate final total according to exact sequence:
 * ১. পণ্যমূল্য & মোট কর্তন
 * ২. কর্তন বাদে = পণ্যমূল্য - মোট কর্তন
 * ৩. (-) হাওলাদ = কর্তন বাদে - হাওলাদ
 * ৪. (+) বৃদ্ধি = অবশিষ্ট টাকা + বৃদ্ধি
 * ৫. সর্বমোট
 */
export function calculateChalanGrandTotal(
  productPrice: number,
  totalDeductions: number,
  briddhi?: number | string,
  howlad?: number | string
): number {
  const afterKorton = calculateChalanAfterKorton(productPrice, totalDeductions);
  const afterHowlad = calculateChalanAfterHowlad(afterKorton, howlad || 0);
  const numBriddhi = Number(parseBengaliOrEnglishNumber(briddhi)) || 0;
  return Math.round((afterHowlad + numBriddhi) * 100) / 100;
}

/**
 * Calculate row total = quantity × rate
 */
export function calculateRowTotal(quantity: number | string, rate: number | string): number {
  const qty = typeof quantity === 'number'
    ? (isNaN(quantity) ? 0 : quantity)
    : (Number(parseBengaliOrEnglishNumber(quantity)) || 0);
  const rt = typeof rate === 'number'
    ? (isNaN(rate) ? 0 : rate)
    : (Number(parseBengaliOrEnglishNumber(rate)) || 0);
  if (isNaN(qty) || isNaN(rt)) return 0;
  return Math.round(qty * rt * 100) / 100;
}

/**
 * Calculate total amount for all rows in a single Kachi
 */
export function calculateKachiTotal(kachi: { rows: Array<Pick<KachiRow, 'quantity' | 'rate'> & { isVoided?: boolean }> }): number {
  return kachi.rows.reduce((sum, row) => {
    if (row.isVoided) return sum;
    const rowTotal = calculateRowTotal(row.quantity, row.rate);
    return sum + (isNaN(rowTotal) ? 0 : rowTotal);
  }, 0);
}

/**
 * Calculate total quantity for all rows in a single Kachi
 */
export function calculateKachiQuantity(kachi: { rows: Array<Pick<KachiRow, 'quantity' | 'rate'> & { isVoided?: boolean }> }): number {
  return kachi.rows.reduce((sum, row) => {
    if (row.isVoided) return sum;
    const q = typeof row.quantity === 'number'
      ? (isNaN(row.quantity) ? 0 : row.quantity)
      : (Number(parseBengaliOrEnglishNumber(row.quantity)) || 0);
    return sum + (isNaN(q) ? 0 : q);
  }, 0);
}

/**
 * Calculate grand total across all Kachis
 */
export function calculateGrandTotal(kachis: Kachi[]): number {
  return kachis.reduce((sum, kachi) => {
    if (kachi.isVoided) return sum;
    const total = calculateKachiTotal(kachi);
    return sum + (isNaN(total) ? 0 : total);
  }, 0);
}

/**
 * Calculate grand quantity across all Kachis
 */
export function calculateGrandQuantity(kachis: Kachi[]): number {
  return kachis.reduce((sum, kachi) => {
    if (kachi.isVoided) return sum;
    const qty = calculateKachiQuantity(kachi);
    return sum + (isNaN(qty) ? 0 : qty);
  }, 0);
}

/**
 * Format currency with Bengali Taka symbol and two decimal places
 */
export function formatCurrency(amount: number | string): string {
  const parsed = typeof amount === 'number' ? amount : (parseBengaliOrEnglishNumber(amount) || 0);
  const val = typeof parsed === 'number' && !isNaN(parsed) ? parsed : 0;
  const formatted = val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return '৳ ' + toBengaliNumber(formatted);
}

/**
 * Format customer code without prefix, preserving leading zeroes: 001, 002, 003, etc.
 * Converts existing 'C0001' or 'C001' to pure numeric string with leading zeros intact.
 */
export function formatCustomerCode(code?: string): string {
  if (!code) return '';
  const trimmed = code.trim();
  const stripped = trimmed.replace(/^[Cc][-_]?/, '');
  if (!stripped) return trimmed;
  // Preserve exact characters and leading zeros intact
  return stripped;
}

/**
 * Generate formatted customer code as pure sequential numeric string: 001, 002, etc.
 */
export function generateCustomerCode(num: number): string {
  return String(num).padStart(3, '0');
}
