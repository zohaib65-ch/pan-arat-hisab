import type { KotiyanPaperSize, PaikarSummaryPaperSize } from '../kotiyanManager';

export const KOTIYAN_PAPER_SIZES: { id: string; size: KotiyanPaperSize; label: string }[] = [
  { id: 'kotiyan-paper-btn-a4', size: 'A4', label: 'সাইজ: A4' },
  { id: 'kotiyan-paper-btn-a3', size: 'A3', label: 'সাইজ: A3' },
];

export const KOTIYAN_SUMMARY_BUTTONS: {
  id: string;
  size: PaikarSummaryPaperSize;
  label: string;
  title: string;
  primary: boolean;
}[] = [
  {
    id: 'btn-print-kotiyan-summary-a3',
    size: 'A3',
    label: 'A3 প্রিন্ট (৩ কলাম)',
    title: 'পাইকারভিত্তিক মোট টাকার হিসাব — A3 পেপারে ৩ কলামে প্রিন্ট করুন',
    primary: true,
  },
  {
    id: 'btn-print-kotiyan-summary',
    size: 'A4',
    label: 'A4 প্রিন্ট (২ কলাম)',
    title: 'পাইকারভিত্তিক মোট টাকার হিসাব — A4 পেপারে ২ কলামে প্রিন্ট করুন',
    primary: false,
  },
];

export const STATUS_BADGE_STYLES: Record<'filtered' | 'finalized' | 'draft', string> = {
  filtered: 'border-green-300 bg-green-100 text-green-700',
  finalized: 'border-green-300 bg-green-50 text-green-800',
  draft: 'border-amber-200 bg-amber-100 text-amber-800',
};
