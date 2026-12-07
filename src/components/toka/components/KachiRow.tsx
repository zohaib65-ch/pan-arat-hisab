'use client';

import { CircleAlert, X } from 'lucide-react';
import { K } from '../data/kachiClasses';
import { useTokaAutocomplete } from '../data/useTokaData';
import {
  addRowAfter,
  handleBiraTokaBlur,
  handleBiraTokaDblClick,
  handleBiraTokaInput,
  handleBiraTokaTouchEnd,
  handleCustomerInput,
  handleCustomerInputBlur,
  handleCustomerInputClick,
  handleCustomerInputFocus,
  handleCustomerInputKeyDown,
  handleNumericInput,
  handleQtyBlur,
  handleQtyKeyDown,
  handleRateBlur,
  handleRateKeyDown,
  handleRowNoteBlur,
  handleRowNoteInput,
  handleSaveNewWholesaler,
  handleTokaCellKeyDown,
  handleUnauthorizedVoidAttempt,
  requestDeleteRow,
  selectCustomerForTokaRow,
  type TokaRowViewModel,
} from '../tokaManager';

interface KachiRowProps {
  kachiId: string;
  vm: TokaRowViewModel;
  readOnly: boolean;
  canDelete: boolean;
}

/**
 * One editable toka row. Inputs are uncontrolled on purpose: the manager's live handlers
 * read/write them by id (`cust-input-…`, `qty-input-…`, …) while typing.
 */
export function KachiRow({ kachiId, vm, readOnly, canDelete }: KachiRowProps) {
  const { row } = vm;
  const rowId = row.id;

  return (
    <tr id={`row-${rowId}`} className={vm.rowClass || undefined}>
      <td className={K.colSn}>
        <input
          type="text"
          className={`input-bira-toka${vm.isBiraFound ? ' is-found' : ''} ${K.biraInput}`}
          id={`bira-toka-${rowId}`}
          defaultValue={vm.biraTokaVal}
          readOnly={readOnly}
          onInput={(e) => handleBiraTokaInput(e.currentTarget, kachiId, rowId)}
          onBlur={(e) => handleBiraTokaBlur(e.currentTarget, kachiId, rowId)}
          onDoubleClick={(e) => handleBiraTokaDblClick(e.currentTarget, kachiId, rowId)}
          onTouchEnd={(e) => handleBiraTokaTouchEnd(e.currentTarget, kachiId, rowId)}
          onKeyDown={(e) => handleTokaCellKeyDown(e.nativeEvent, kachiId, rowId, 0)}
          title={vm.isBiraFound ? 'চিহ্নিত বিরা (Found)' : 'বিরা নম্বর লিখুন (ডাবল ক্লিকে সবুজ হবে)'}
        />
      </td>
      <td className={K.colName}>
        <div className="flex w-full min-w-60 flex-col">
          <div className="flex w-full flex-nowrap items-center gap-1.25">
            <div className="autocomplete-container relative w-full min-w-36 flex-auto" id={`ac-wrap-${rowId}`}>
              <input
                type="text"
                id={`cust-input-${rowId}`}
                className={K.custInput}
                placeholder="পাইকারের নাম বা কোড..."
                defaultValue={vm.displayCustomerVal}
                readOnly={readOnly}
                autoComplete="off"
                onFocus={() => handleCustomerInputFocus(kachiId, rowId)}
                onClick={() => handleCustomerInputClick(kachiId, rowId)}
                onInput={(e) => handleCustomerInput(kachiId, rowId, e.currentTarget.value)}
                onBlur={(e) => handleCustomerInputBlur(kachiId, rowId, e.currentTarget.value)}
                onKeyDown={(e) => handleCustomerInputKeyDown(e.nativeEvent, kachiId, rowId, e.currentTarget.value)}
              />
              <AutocompleteDropdown kachiId={kachiId} rowId={rowId} />
            </div>
            <button
              type="button"
              className={`${K.saveWholesalerBtn} shrink-0`}
              id={`btn-save-cust-${rowId}`}
              style={{ display: vm.showSaveBtn ? 'inline-flex' : 'none' }}
              title="নতুন পাইকার হিসেবে সংরক্ষণ করুন"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => handleSaveNewWholesaler(kachiId, rowId, e.nativeEvent)}
            >
              সংরক্ষণ
            </button>
          </div>
          <div className="cust-info-badge" id={`cust-info-badge-${rowId}`} style={{ display: 'none' }} />
        </div>
      </td>
      <td className={K.colQty}>
        <input
          type="text"
          inputMode="decimal"
          id={`qty-input-${rowId}`}
          className={K.qtyRateInput}
          placeholder="০০"
          defaultValue={vm.qtyVal}
          readOnly={readOnly}
          onInput={(e) => handleNumericInput(e.currentTarget, kachiId, rowId, 'quantity')}
          onBlur={(e) => handleQtyBlur(e.currentTarget, kachiId, rowId)}
          onKeyDown={(e) => handleQtyKeyDown(e.nativeEvent, kachiId, rowId)}
        />
      </td>
      <td className={K.colRate}>
        <input
          type="text"
          inputMode="decimal"
          id={`rate-input-${rowId}`}
          className={K.qtyRateInput}
          placeholder="দর"
          defaultValue={vm.rateVal}
          readOnly={readOnly}
          onInput={(e) => handleNumericInput(e.currentTarget, kachiId, rowId, 'rate')}
          onBlur={(e) => handleRateBlur(e.currentTarget, kachiId, rowId)}
          onKeyDown={(e) => handleRateKeyDown(e.nativeEvent, kachiId, rowId)}
        />
      </td>
      <td className={K.colTotal} id={`row-total-${rowId}`}>
        {vm.totalText}
      </td>
      <td className={K.colNote}>
        <input
          type="text"
          id={`note-input-${rowId}`}
          className={K.noteInput}
          defaultValue={row.note || ''}
          readOnly={readOnly}
          onInput={(e) => handleRowNoteInput(e.currentTarget, kachiId, rowId)}
          onBlur={(e) => handleRowNoteBlur(e.currentTarget, kachiId, rowId)}
          onKeyDown={(e) => handleTokaCellKeyDown(e.nativeEvent, kachiId, rowId, 4)}
          title="মন্তব্য"
        />
      </td>
      <td className={K.colAddRow}>
        <button
          type="button"
          tabIndex={-1}
          className={K.addBelowBtn}
          title="ঠিক এই সারির নিচে নতুন খালি সারি তৈরি করুন"
          onClick={(e) => addRowAfter(kachiId, rowId, e.nativeEvent)}
        >
          +
        </button>
      </td>
      <td className={K.colAction}>
        {canDelete ? (
          <button
            type="button"
            tabIndex={-1}
            className={K.deleteBtn}
            title="বাতিল করুন"
            onClick={() => requestDeleteRow(kachiId, rowId)}
          >
            <X className="size-[1em]" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            className={`${K.deleteBtn} cursor-not-allowed opacity-35`}
            title="মুছে ফেলার অনুমতি নেই"
            disabled
            onClick={handleUnauthorizedVoidAttempt}
          >
            <X className="size-[1em]" aria-hidden />
          </button>
        )}
      </td>
    </tr>
  );
}

/**
 * Customer suggestions for one row. Its open/close state (`.active`), keyboard focus (`.is-focused`)
 * and fixed positioning are driven by tokaManager; this only renders the content.
 */
function AutocompleteDropdown({ kachiId, rowId }: { kachiId: string; rowId: string }) {
  const state = useTokaAutocomplete(rowId);
  return (
    <div className={K.acDropdown} id={`ac-drop-${rowId}`}>
      {state?.matches.map(({ customer, codeBn }, idx) => (
        <div
          key={customer.customerId}
          className={K.acItem}
          data-index={idx}
          data-cust-id={customer.customerId}
          onMouseDown={(e) => {
            e.preventDefault();
            selectCustomerForTokaRow(kachiId, rowId, customer);
          }}
        >
          <div className={`${K.acItemName} whitespace-normal break-words py-0.5 text-[18px]! leading-[1.4] font-bold! text-slate-900`}>
            {customer.name}
            {codeBn && <span className="text-base font-extrabold text-green-700">, {codeBn}</span>}
          </div>
        </div>
      ))}
      {state?.notice?.kind === 'not-found' && (
        <div className={`${K.acNotFound} m-1 flex items-center gap-1.5 rounded border border-red-200 bg-red-50 px-3 py-2.5 text-[14.5px] font-bold text-red-700`}>
          <CircleAlert className="size-[1em] shrink-0" aria-hidden /> পাইকার পাওয়া যায়নি (কোড: <strong>{state.notice.text}</strong>)
        </div>
      )}
      {state?.notice?.kind === 'new-name' && (
        <div className={`${K.acNewNotice} m-1 flex items-center justify-between gap-1.5 rounded border border-blue-200 bg-blue-50 px-3 py-2.5 text-[14.5px] font-semibold text-blue-800`}>
          <span>
            নতুন নাম: &quot;<strong>{state.notice.text}</strong>&quot; (তালিকায় যোগ করতে পাশে <strong>&apos;সংরক্ষণ&apos;</strong> চাপুন)
          </span>
        </div>
      )}
    </div>
  );
}
