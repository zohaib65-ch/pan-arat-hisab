import type { CustomerStatusFilter } from '../../../types/index';

export const CUSTOMER_FILTERS: { status: CustomerStatusFilter; label: string }[] = [
  { status: 'all', label: 'সকল পাইকার' },
  { status: 'active', label: 'সক্রিয়' },
  { status: 'inactive', label: 'নিষ্ক্রিয়' },
];
