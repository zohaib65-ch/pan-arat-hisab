import { BookOpen, ChartColumn, FileText, Leaf, LockKeyhole, NotebookPen, RotateCcw, Truck, Users, Wallet, type LucideIcon } from 'lucide-react';

export interface NavTabItem {
  id: string;
  view: string;
  icon: LucideIcon;
  label: string;
  badgeId?: string;
  defaultActive?: boolean;
  hiddenByDefault?: boolean;
  dangerBadge?: boolean;
}

export const NAV_TABS: NavTabItem[] = [
  { id: 'tab-dashboard-btn', view: 'dashboard', icon: ChartColumn, label: 'লাইভ ড্যাশবোর্ড' },
  { id: 'tab-toka-btn', view: 'toka', icon: NotebookPen, label: 'দৈনিক টোকা', defaultActive: true },
  { id: 'tab-customer-btn', view: 'customer', icon: Users, label: 'পাইকারের লিস্ট', badgeId: 'nav-customer-count' },
  { id: 'tab-kotiyan-btn', view: 'kotiyan', icon: FileText, label: 'খতিয়ান' },
  { id: 'tab-chalan-btn', view: 'chalan', icon: Truck, label: 'চালান', badgeId: 'nav-chalan-count' },
  { id: 'tab-dag-somosti-btn', view: 'dag_somosti', icon: Leaf, label: 'পানের দাগ সমষ্টি' },
  { id: 'tab-baki-btn', view: 'baki', icon: Wallet, label: 'বাকি হিসাব', badgeId: 'nav-baki-count' },
  { id: 'tab-cash-btn', view: 'cash', icon: BookOpen, label: 'ক্যাশ খাতা', badgeId: 'nav-cash-count' },
  { id: 'tab-restore-btn', view: 'restore', icon: RotateCcw, label: 'Restore', badgeId: 'nav-restore-count', dangerBadge: true },
  { id: 'tab-users-btn', view: 'users', icon: LockKeyhole, label: 'ব্যবহারকারী ও অনুমতি', hiddenByDefault: true },
];
