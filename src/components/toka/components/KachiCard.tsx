'use client';

import { Check, MoveHorizontal, MoveVertical } from 'lucide-react';
import { toast } from 'sonner';
import { formatCurrency } from '../../../utils/calculations';
import { toBengaliNumber } from '../../../utils/bengali';
import { openChalanView } from '../../chalan/chalanManager';
import { K } from '../data/kachiClasses';
import {
  addRow,
  closeAllKachiMenus,
  handleKachiBechalNameInput,
  handleKachiHeaderClick,
  openEditKachiModal,
  requestDeleteKachi,
  toggleCollapseKachi,
  toggleKachiHorizontalExpand,
  toggleKachiMenu,
  toggleKachiRowsExpand,
  type TokaKachiViewModel,
  type TokaPermissions,
} from '../tokaManager';
import { KachiRow } from './KachiRow';

const TABLE_HEADERS: Array<{ className: string; label: string; title?: string }> = [
  { className: K.thSn, label: 'নং', title: 'বিরা টোকা দাগ' },
  { className: K.thName, label: 'পাইকারের নাম' },
  { className: K.thQty, label: 'বিরা' },
  { className: K.thRate, label: 'দর' },
  { className: K.thTotal, label: 'মোট টাকা' },
  { className: K.thNote, label: 'মন্তব্য' },
  { className: K.thAddRow, label: '+', title: 'নতুন খালি সারি যোগ করুন' },
  { className: K.thAction, label: 'অ্যাকশন' },
];

interface KachiCardProps {
  vm: TokaKachiViewModel;
  perms: TokaPermissions;
  /** Render epoch: rows/inputs are re-created from data on every full renderToka(). */
  epoch: number;
}

export function KachiCard({ vm, perms, epoch }: KachiCardProps) {
  const { kachi, isCollapsed, isExpanded, isHorizFull } = vm;
  const readOnly = !perms.canEditToka;
  const cardClass = [
    'kachi-card',
    isCollapsed && 'is-collapsed',
    isExpanded && 'is-vertically-full',
    isHorizFull && 'is-horizontally-full',
    K.card,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cardClass} id={`kachi-card-${kachi.id}`}>
      <div
        className={K.header}
        title="ক্লিক করে কাঁচি ভাঁজ বা প্রসারিত করুন"
        onClick={(e) => handleKachiHeaderClick(e.nativeEvent, kachi.id)}
      >
        <div className={K.headerMain}>
          <div className={K.titleWrap}>
            <div className={K.title}>
              <span className={K.prefix}>কাঁচি -</span>
              <span className={K.nameVal}>{kachi.name}</span>
              <span className={K.titleSep}>|</span>
              <span className={K.inlineCount} id={`kachi-inline-count-${kachi.id}`}>
                {`${toBengaliNumber(vm.rowCount)} জন`}
              </span>
              <span className={K.titleSep}>|</span>
              <span className={K.bechalWrap} onClick={(e) => e.stopPropagation()}>
                <span className={K.bechalLbl}>বেচাল:</span>
                <input
                  key={epoch}
                  type="text"
                  className={K.bechalInput}
                  id={`kachi-bechal-name-${kachi.id}`}
                  defaultValue={kachi.bechalName || ''}
                  readOnly={readOnly}
                  onClick={(e) => e.stopPropagation()}
                  onInput={(e) => handleKachiBechalNameInput(e.currentTarget, kachi.id)}
                />
              </span>
            </div>
          </div>
          <div className="kachi-header-right flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <div className={K.subtotalPill} id={`kachi-header-pill-${kachi.id}`}>
              মোট: <span id={`kachi-header-subtotal-${kachi.id}`}>{formatCurrency(vm.kachiTotal)}</span>
            </div>
            {perms.canViewChalan && (
              <button
                type="button"
                className={K.chalanBtn}
                id={`kachi-chalan-btn-${kachi.id}`}
                title="এই কাঁচির বিক্রয় চালান দেখুন"
                onClick={() => openChalanView(kachi.id)}
              >
                চালান
              </button>
            )}
            <KachiMenu kachiId={kachi.id} perms={perms} />
            <button
              type="button"
              className={K.collapseBtn}
              title={isCollapsed ? 'প্রসারিত করুন' : 'সংকুচিত করুন'}
              onClick={() => toggleCollapseKachi(kachi.id)}
            >
              <span className={K.collapseArrow}>▼</span>
            </button>
          </div>
        </div>
      </div>

      <div className={K.body}>
        <div
          className={`table-wrapper toka-table-scroll-wrapper${isExpanded ? ' expanded-all-rows' : ''} ${K.tableWrap}`}
          id={`toka-table-wrap-${kachi.id}`}
        >
          <table className={K.table}>
            <thead>
              <tr>
                {TABLE_HEADERS.map((h) => (
                  <th key={h.label} className={h.className} title={h.title}>
                    {h.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody id={`tbody-${kachi.id}`}>
              {vm.rows.length === 0 ? (
                <tr data-empty-row="true">
                  <td colSpan={8} className="px-3 py-4 text-center text-[15px] font-semibold text-slate-500">
                    কোনো এন্ট্রি নেই। নিচে &quot;+ রো যোগ করুন&quot; বাটনে ক্লিক করুন।
                  </td>
                </tr>
              ) : (
                vm.rows.map((rowVm) => (
                  <KachiRow
                    key={`${rowVm.row.id}:${epoch}`}
                    kachiId={kachi.id}
                    vm={rowVm}
                    readOnly={readOnly}
                    canDelete={perms.canDeleteToka}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className={K.addRowArea}>
          <div className={K.footerControls} id={`kachi-footer-controls-${kachi.id}`}>
            <div className={K.layoutToggleGroup}>
              <button
                type="button"
                className={`btn-toggle-kachi-rows${isExpanded ? ' is-active' : ''} ${K.toggleRowsBtn}`}
                id={`btn-toggle-rows-${kachi.id}`}
                onClick={() => toggleKachiRowsExpand(kachi.id)}
                title={isExpanded ? 'স্বাভাবিক উচ্চতায় ফিরিয়ে আনুন' : 'সব এন্ট্রি লম্বালম্বিভাবে (Vertically Full) দেখুন'}
              >
                {isExpanded ? <Check className="size-[1em]" aria-hidden /> : <MoveVertical className="size-[1em]" aria-hidden />}
                Vertically Full
              </button>
              <button
                type="button"
                className={`btn-toggle-kachi-horiz${isHorizFull ? ' is-active' : ''} ${K.toggleHorizBtn}`}
                id={`btn-toggle-horiz-${kachi.id}`}
                onClick={() => toggleKachiHorizontalExpand(kachi.id)}
                title={isHorizFull ? 'সাধারণ প্রস্থে ফিরিয়ে আনুন' : 'আড়াআড়িভাবে সম্পূর্ণ স্ক্রিনে (Horizontally Full) দেখুন'}
              >
                {isHorizFull ? <Check className="size-[1em]" aria-hidden /> : <MoveHorizontal className="size-[1em]" aria-hidden />}
                Horizontally Full
              </button>
            </div>
            {perms.canCreateToka && (
              <button type="button" className={K.addRowFullBtn} onClick={() => addRow(kachi.id)}>
                + নতুন রো যোগ করুন
              </button>
            )}
          </div>
        </div>

        <div className={K.totalSummary}>
          <div className={K.totalSummaryLine}>
            <span className={K.summaryItem}>
              <span className={K.totalLabel}>মোট বিরা:</span>{' '}
              <strong className={K.totalVal} id={`kachi-qty-${kachi.id}`}>
                {toBengaliNumber(vm.kachiQty)}
              </strong>
            </span>
            <span className={K.summarySep}>|</span>
            <span className={K.summaryItem}>
              <span className={K.totalLabel}>মোট এন্ট্রি:</span>{' '}
              <strong className={K.totalVal} id={`kachi-rows-count-${kachi.id}`}>
                {toBengaliNumber(vm.rowCount)}
              </strong>
            </span>
            <span className={K.summarySep}>|</span>
            <span className={K.summaryItem}>
              <span className={K.totalLabel}>মোট টাকা:</span>{' '}
              <strong className={K.totalValHighlight} id={`kachi-total-${kachi.id}`}>
                {formatCurrency(vm.kachiTotal)}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** "⋮" menu. Open state (`.active`) is toggled by tokaManager so the global outside-click handler can close it. */
function KachiMenu({ kachiId, perms }: { kachiId: string; perms: TokaPermissions }) {
  const items: Array<{ label: string; danger?: boolean; disabled?: boolean; run: () => void }> = [];
  if (perms.canViewChalan) items.push({ label: 'চালান প্রস্তুত করুন', run: () => openChalanView(kachiId) });
  if (perms.canEditKachi) items.push({ label: 'কাঁচির নাম পরিবর্তন', run: () => openEditKachiModal(kachiId) });
  items.push(
    perms.canDeleteKachi
      ? { label: 'কাঁচি বাতিল (Void)', danger: true, run: () => requestDeleteKachi(kachiId) }
      : {
          label: 'কাঁচি বাতিল (অনুমতি নেই)',
          danger: true,
          disabled: true,
          run: () => toast.warning('আপনার অ্যাকাউন্টে কাঁচি মোছার অনুমতি নেই'),
        }
  );

  return (
    <div className={K.menuWrap}>
      <button
        type="button"
        className={K.menuBtn}
        id={`kachi-menu-btn-${kachiId}`}
        title="মেনু"
        onClick={(e) => toggleKachiMenu(kachiId, e.nativeEvent)}
      >
        ⋮
      </button>
      <div className={K.menuDropdown} id={`kachi-menu-${kachiId}`}>
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            className={`${item.danger ? K.menuItemDanger : K.menuItem}${item.disabled ? ' cursor-not-allowed opacity-40' : ''}`}
            onClick={() => {
              closeAllKachiMenus();
              item.run();
            }}
          >
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
