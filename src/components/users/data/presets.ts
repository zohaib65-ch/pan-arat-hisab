import type { PermissionPresetId } from '../../../types/auth';

export const PERMISSION_PRESETS: Array<{ id: PermissionPresetId; label: string }> = [
  { id: 'toka_only', label: 'শুধুমাত্র টোকা' },
  { id: 'toka_chalan', label: 'টোকা ও চালান' },
  { id: 'kotiyan_only', label: 'শুধুমাত্র খতিয়ান' },
  { id: 'baki_cash', label: 'বাকি ও ক্যাশ' },
  { id: 'moderator_standard', label: 'মডারেটর স্ট্যান্ডার্ড' },
  { id: 'clear_all', label: 'সব বাতিল' },
];

export function roleLabel(role: string, long = false): string {
  if (role === 'moderator') return long ? 'মডারেটর (Moderator)' : 'মডারেটর';
  return long ? 'স্টাফ / কর্মচারী (Staff)' : 'স্টাফ';
}
