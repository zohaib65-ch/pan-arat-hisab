/**
 * Bengali language and number formatting utilities
 */

export const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export const BENGALI_MONTHS = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
] as const;

export const BENGALI_DAYS = [
  'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'
] as const;

const BENGALI_TO_EN_CACHE = new Map<string, string>();
const EN_TO_BENGALI_CACHE = new Map<string, string>();
const PARSE_NUM_CACHE = new Map<string, number | ''>();
const DATE_TS_CACHE = new Map<string, number | null>();
const CANONICAL_DATE_CACHE = new Map<string, string>();
const MAX_CACHE_SIZE = 4096;

function setBoundedCache<K, V>(cache: Map<K, V>, key: K, value: V): void {
  if (cache.size >= MAX_CACHE_SIZE) {
    cache.clear();
  }
  cache.set(key, value);
}

/**
 * Fast O(1) digit converter from ASCII 0-9 to Bengali ০-৯
 */
function fastEnglishToBengaliString(str: string): string {
  let out = '';
  let changed = false;
  let lastIdx = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      if (!changed) changed = true;
      if (i > lastIdx) out += str.slice(lastIdx, i);
      out += BENGALI_DIGITS[code - 48];
      lastIdx = i + 1;
    }
  }
  if (!changed) return str;
  return lastIdx < str.length ? out + str.slice(lastIdx) : out;
}

/**
 * Fast O(1) digit converter from Bengali ০-৯ (U+09E6..U+09EF) to ASCII 0-9
 */
function fastBengaliToEnglishString(str: string): string {
  let out = '';
  let changed = false;
  let lastIdx = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0x09e6 && code <= 0x09ef) {
      if (!changed) changed = true;
      if (i > lastIdx) out += str.slice(lastIdx, i);
      out += String(code - 0x09e6);
      lastIdx = i + 1;
    }
  }
  if (!changed) return str;
  return lastIdx < str.length ? out + str.slice(lastIdx) : out;
}

/**
 * Convert numbers or English digit strings to Bengali digits
 */
export function toBengaliNumber(num: number | string | null | undefined): string {
  if (num === null || num === undefined || num === '') return '';
  const str = typeof num === 'string' ? num : String(num);
  if (str.length <= 32) {
    const cached = EN_TO_BENGALI_CACHE.get(str);
    if (cached !== undefined) return cached;
    const res = fastEnglishToBengaliString(str);
    setBoundedCache(EN_TO_BENGALI_CACHE, str, res);
    return res;
  }
  return fastEnglishToBengaliString(str);
}

/**
 * Convert any Bengali digits to English digits for internal calculations
 */
export function bengaliToEnglishDigits(str: string | number | null | undefined): string {
  if (str === null || str === undefined) return '';
  const raw = typeof str === 'string' ? str : String(str);
  if (!raw) return '';
  if (raw.length <= 48) {
    const cached = BENGALI_TO_EN_CACHE.get(raw);
    if (cached !== undefined) return cached;
    const res = fastBengaliToEnglishString(raw);
    setBoundedCache(BENGALI_TO_EN_CACHE, raw, res);
    return res;
  }
  return fastBengaliToEnglishString(raw);
}

/**
 * Convert any English digits to Bengali digits for display
 */
export function englishToBengaliDigits(str: string | number | null | undefined): string {
  if (str === null || str === undefined) return '';
  const raw = typeof str === 'string' ? str : String(str);
  if (!raw) return '';
  if (raw.length <= 48) {
    const cached = EN_TO_BENGALI_CACHE.get(raw);
    if (cached !== undefined) return cached;
    const res = fastEnglishToBengaliString(raw);
    setBoundedCache(EN_TO_BENGALI_CACHE, raw, res);
    return res;
  }
  return fastEnglishToBengaliString(raw);
}

/**
 * Parse any Bengali or English input to standard JavaScript number
 */
export function parseBengaliOrEnglishNumber(val: string | number | null | undefined): number | '' {
  if (val === '' || val === null || val === undefined) return '';
  if (typeof val === 'number') {
    return isNaN(val) ? 0 : val;
  }
  const cacheable = val.length <= 36;
  if (cacheable) {
    const cached = PARSE_NUM_CACHE.get(val);
    if (cached !== undefined) return cached;
  }
  const engStr = bengaliToEnglishDigits(val).replace(/,/g, '').replace(/[^0-9.-]/g, '');
  let res: number | '';
  if (engStr === '' || engStr === '.' || engStr === '-') {
    res = '';
  } else {
    const num = parseFloat(engStr);
    res = isNaN(num) ? 0 : num;
  }
  if (cacheable) {
    setBoundedCache(PARSE_NUM_CACHE, val, res);
  }
  return res;
}

export const BENGALI_MONTH_MAP: Record<string, number> = {
  'জানুয়ারি': 0,
  'জানুয়ারি ': 0,
  'জানুয়ারি': 0,
  'ফেব্রুয়ারি': 1,
  'ফেব্রুয়ারি': 1,
  'মার্চ': 2,
  'এপ্রিল': 3,
  'মে': 4,
  'জুন': 5,
  'জুলাই': 6,
  'আগস্ট': 7,
  'সেপ্টেম্বর': 8,
  'অক্টোবর': 9,
  'নভেম্বর': 10,
  'ডিসেম্বর': 11
};
const BENGALI_MONTH_ENTRIES = Object.entries(BENGALI_MONTH_MAP);

function parseDateStringToTimestamp(rawStr: string): number | null {
  const cachedTs = DATE_TS_CACHE.get(rawStr);
  if (cachedTs !== undefined) return cachedTs;

  let ts: number | null = null;

  // 1. Check for Bengali month names, e.g. "২২ অক্টোবর ২০২৬" or "০১ জানুয়ারি ২০২৬"
  for (let i = 0; i < BENGALI_MONTH_ENTRIES.length; i++) {
    const [mName, mIdx] = BENGALI_MONTH_ENTRIES[i];
    if (rawStr.includes(mName)) {
      const eng = bengaliToEnglishDigits(rawStr).replace(/,/g, '');
      const parts = eng.split(/\s+/).filter(Boolean);
      const day = parseInt(parts[0], 10);
      const year = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(day) && !isNaN(year)) {
        ts = new Date(year, mIdx, day, 12, 0, 0, 0).getTime();
        break;
      }
    }
  }

  if (ts === null) {
    // Convert any Bengali digits to English
    const eng = bengaliToEnglishDigits(rawStr);

    // 2. Check for DD/MM/YYYY or DD-MM-YYYY (e.g. 23/03/2026 or 23-03-2026)
    const ddmmyyyyMatch = eng.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
    if (ddmmyyyyMatch) {
      const day = parseInt(ddmmyyyyMatch[1], 10);
      const month = parseInt(ddmmyyyyMatch[2], 10) - 1;
      const year = parseInt(ddmmyyyyMatch[3], 10);
      if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
        ts = new Date(year, month, day, 12, 0, 0, 0).getTime();
      }
    } else {
      // 3. Check for YYYY-MM-DD or YYYY/MM/DD
      const yyyymmddMatch = eng.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
      if (yyyymmddMatch) {
        const year = parseInt(yyyymmddMatch[1], 10);
        const month = parseInt(yyyymmddMatch[2], 10) - 1;
        const day = parseInt(yyyymmddMatch[3], 10);
        if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
          ts = new Date(year, month, day, 12, 0, 0, 0).getTime();
        }
      } else {
        // 4. ISO Date fallback
        const d = new Date(eng);
        if (!isNaN(d.getTime())) {
          ts = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0).getTime();
        }
      }
    }
  }

  setBoundedCache(DATE_TS_CACHE, rawStr, ts);
  return ts;
}

/**
 * Robust date parser supporting ISO strings, Bengali formatted strings, DD/MM/YYYY, and standard dates.
 * Always handles local dates without UTC timezone shift.
 */
export function parseDateStringToDate(input: string | Date | null | undefined): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return isNaN(input.getTime()) ? null : input;
  }
  const rawStr = String(input).trim();
  if (!rawStr) return null;
  const ts = parseDateStringToTimestamp(rawStr);
  return ts !== null ? new Date(ts) : null;
}

/**
 * Returns canonical key 'YYYY-MM-DD' for date comparisons without timezone shift.
 */
export function toCanonicalDateKey(input: string | Date | null | undefined): string {
  if (!input) return '';
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return '';
    if (
      trimmed.length === 10 &&
      trimmed.charCodeAt(4) === 45 &&
      trimmed.charCodeAt(7) === 45 &&
      /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ) {
      return trimmed;
    }
    const cached = CANONICAL_DATE_CACHE.get(trimmed);
    if (cached !== undefined) return cached;
    const ts = parseDateStringToTimestamp(trimmed);
    if (ts === null) {
      setBoundedCache(CANONICAL_DATE_CACHE, trimmed, '');
      return '';
    }
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const key = `${y}-${m}-${day}`;
    setBoundedCache(CANONICAL_DATE_CACHE, trimmed, key);
    return key;
  }

  const d = parseDateStringToDate(input);
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Format any date input to standardized DD/MM/YYYY format.
 * Supports both English digits (e.g. 23/03/2026) and Bengali digits (e.g. ২৩/০৩/২০২৬).
 */
export function toDisplayDate(
  input: string | Date | null | undefined,
  useBengaliDigits: boolean = true
): string {
  const d = parseDateStringToDate(input);
  if (!d) {
    if (!input) return '';
    const raw = String(input).trim();
    return useBengaliDigits ? englishToBengaliDigits(raw) : bengaliToEnglishDigits(raw);
  }
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = String(d.getFullYear());
  const formatted = `${day}/${month}/${year}`;
  return useBengaliDigits ? englishToBengaliDigits(formatted) : formatted;
}

/**
 * Format today's date in standardized DD/MM/YYYY format
 */
export function getFormattedToday(useBengaliDigits: boolean = true): string {
  return toDisplayDate(new Date(), useBengaliDigits);
}

/**
 * Format a Date object as standardized Bengali Date string (DD/MM/YYYY)
 */
export function getFormattedBengaliDate(date: Date = new Date()): string {
  return toDisplayDate(date, true);
}

/**
 * Dynamically resolve the full Bengali weekday name (e.g., বৃহস্পতিবার, সোমবার, রবিবার)
 * from any Date object or formatted date string without UTC day-shift.
 */
export function getBengaliWeekdayName(input: string | Date | null | undefined): string {
  const d = parseDateStringToDate(input);
  if (!d) return '';
  return BENGALI_DAYS[d.getDay()] || '';
}

/**
 * Long form date with month name for headers and titles
 */
export function getFormattedBengaliLongDate(date: Date = new Date()): string {
  const day = toBengaliNumber(date.getDate());
  const month = BENGALI_MONTHS[date.getMonth()];
  const year = toBengaliNumber(date.getFullYear());
  return `${day} ${month} ${year}`;
}

/**
 * Check if two dates represent the same calendar day
 */
export function isSameCalendarDay(
  date1: string | Date | null | undefined,
  date2: string | Date | null | undefined
): boolean {
  const k1 = toCanonicalDateKey(date1);
  const k2 = toCanonicalDateKey(date2);
  return Boolean(k1 && k2 && k1 === k2);
}

/**
 * Initialize and render Bengali date in the application header
 */
export function initDate(): void {
  const now = new Date();
  const dayName = BENGALI_DAYS[now.getDay()];
  const dateStr = `তারিখ: ${toDisplayDate(now, true)} (${dayName})`;
  const dateElem = document.getElementById('date-text');
  if (dateElem) {
    dateElem.textContent = dateStr;
  }
}

/**
 * Format time in Bengali (12-hour format with AM/PM in Bengali)
 */
export function getFormattedBengaliTime(date: Date = new Date()): string {
  let hours = date.getHours();
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? 'অপরাহ্ন' : 'পূর্বাহ্ন';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const hoursStr = toBengaliNumber(String(hours).padStart(2, '0'));
  const minutesStr = toBengaliNumber(String(minutes).padStart(2, '0'));
  return `${hoursStr}:${minutesStr} ${ampm}`;
}

const EN_US_INT_FORMATTER = new Intl.NumberFormat('en-US');
const EN_US_DEC_FORMATTER = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Format numbers for print documents
 * Preserves integer formatting when clean, shows decimals when present, converts to Bengali digits
 */
export function formatPrintNumberBengali(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') return '০';
  const parsed = typeof amount === 'number' ? amount : (parseBengaliOrEnglishNumber(amount) || 0);
  const num = typeof parsed === 'number' && !isNaN(parsed) ? parsed : 0;
  if (num === 0) return '০';
  const hasDecimals = num % 1 !== 0;
  const formatted = hasDecimals
    ? EN_US_DEC_FORMATTER.format(num)
    : EN_US_INT_FORMATTER.format(num);
  return toBengaliNumber(formatted);
}

/**
 * Escape HTML to prevent XSS injection
 */
export function escapeHtml(str: string | null | undefined): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Normalize Bengali/English text for reliable search & name matching
 * Handles Unicode NFC decomposition, zero-width characters, collapsed spaces, and lowercase.
 */
export function normalizeSearchText(str: string | number | null | undefined): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
