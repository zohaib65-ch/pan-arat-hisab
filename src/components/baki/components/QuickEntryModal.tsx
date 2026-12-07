'use client';

import { formatCustomerCode } from '../../../utils/calculations';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { NativeSelect } from '../../ui/native-select';
import {
  closeAddPaymentModal,
  closeManualDueModal,
  confirmAddManualDue,
  confirmAddPayment,
  updateQuickEntryForm,
  type QuickEntryKind,
} from '../bakiManager';
import { useBakiModalData } from '../data/useBakiData';
import { ModalShell } from './ModalShell';

/** Static config for the two quick-entry modals (ids are used by the manager for focus). */
const CONFIG: Record<
  QuickEntryKind,
  {
    modalId: string;
    idPrefix: string;
    title: string;
    amountLabel: string;
    amountPlaceholder: string;
    descLabel: string;
    descPlaceholder: string;
    submitLabel: string;
    close: () => void;
    confirm: () => void;
  }
> = {
  due: {
    modalId: 'add-manual-due-modal',
    idPrefix: 'manual-due',
    title: 'নতুন ম্যানুয়াল বাকি এন্ট্রি',
    amountLabel: 'টাকার পরিমাণ (৳)',
    amountPlaceholder: 'যেমন: ৫০০০',
    descLabel: 'বিবরণ / কারণ',
    descPlaceholder: 'যেমন: পূর্বের বকেয়া জের / বিশেষ ধারের বাকি',
    submitLabel: 'বাকি যোগ করুন',
    close: closeManualDueModal,
    confirm: confirmAddManualDue,
  },
  payment: {
    modalId: 'add-payment-modal',
    idPrefix: 'payment',
    title: 'টাকা জমা / আদায় গ্রহণ',
    amountLabel: 'জমার পরিমাণ (৳)',
    amountPlaceholder: 'যেমন: ৩০০০',
    descLabel: 'জমার মাধ্যম / বিবরণ',
    descPlaceholder: 'যেমন: নগদ ক্যাশ জমা / বিকাশ / ব্যাংক',
    submitLabel: 'জমা সম্পন্ন করুন',
    close: closeAddPaymentModal,
    confirm: confirmAddPayment,
  },
};

const Required = () => <span className="text-red-500">*</span>;

export function QuickEntryModal({ kind }: { kind: QuickEntryKind }) {
  const { customers, forms } = useBakiModalData();
  const form = forms[kind];
  const cfg = CONFIG[kind];
  const id = (field: string) => `${cfg.idPrefix}-${field}`;
  const set = (patch: Parameters<typeof updateQuickEntryForm>[1]) => updateQuickEntryForm(kind, patch);

  return (
    <ModalShell
      id={cfg.modalId}
      title={<span className={kind === 'payment' ? 'text-green-800' : undefined}>{cfg.title}</span>}
      onClose={() => cfg.close()}
      className="max-w-[440px]"
      footer={
        <>
          <Button variant="outline" onClick={() => cfg.close()}>বাতিল</Button>
          <Button className="font-bold" onClick={() => cfg.confirm()}>{cfg.submitLabel}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor={id('cust-select')}>পাইকার নির্বাচন করুন <Required /></Label>
          <NativeSelect id={id('cust-select')} value={form.customerId} onChange={(e) => set({ customerId: e.target.value })}>
            {customers.map((c) => (
              <option key={c.customerId} value={c.customerId}>
                {c.name} ({formatCustomerCode(c.customerCode)})
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <Label htmlFor={id('date-input')}>তারিখ <Required /></Label>
          <Input id={id('date-input')} placeholder="তারিখ" value={form.date} onChange={(e) => set({ date: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={id('amount-input')}>{cfg.amountLabel} <Required /></Label>
          <Input
            id={id('amount-input')}
            inputMode="decimal"
            className="text-base font-extrabold"
            placeholder={cfg.amountPlaceholder}
            value={form.amount}
            onChange={(e) => set({ amount: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={id('desc-input')}>{cfg.descLabel}</Label>
          <Input id={id('desc-input')} placeholder={cfg.descPlaceholder} value={form.description} onChange={(e) => set({ description: e.target.value })} />
        </div>
      </div>
    </ModalShell>
  );
}
