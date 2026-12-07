import type { DataTableColumn } from '../../ui/data-table';
import { ACTION_DEFINITIONS, type ArotUserPublic, type ModuleDefinition, type RolePermissionMatrix } from '../../../types/auth';
import { isMatrixCellLockedForStaff, toggleMatrixCell } from '../userPermissionManager';

/** Rows are modules, one checkbox column per permission action. */
export function getMatrixColumns(role: ArotUserPublic['role'], matrix: RolePermissionMatrix): DataTableColumn<ModuleDefinition>[] {
  return [
    {
      id: 'module',
      header: 'মডিউল',
      width: 'min-w-[210px]',
      cell: (mod) => (
        <>
          <div className="font-extrabold text-slate-900">{mod.label}</div>
          <div className="text-[11.5px] text-slate-500">{mod.description}</div>
        </>
      ),
    },
    ...ACTION_DEFINITIONS.map<DataTableColumn<ModuleDefinition>>((act) => ({
      id: act.id,
      header: act.shortLabel,
      align: 'center',
      cell: (mod) => {
        if (!mod.relevantActions.includes(act.id)) return <span className="text-slate-300">—</span>;
        const locked = isMatrixCellLockedForStaff(role, mod.id, act.id);
        return (
          <input
            type="checkbox"
            className="size-4.25 accent-[#15803d] disabled:cursor-not-allowed"
            checked={locked ? false : Boolean(matrix[mod.id]?.[act.id])}
            disabled={locked}
            title={locked ? 'স্টাফের জন্য খতিয়ান ফাইনাল বা বাকি এন্ট্রি সর্বদা বন্ধ' : undefined}
            onChange={(e) => toggleMatrixCell(mod.id, act.id, e.target.checked)}
            aria-label={`${mod.label} - ${act.label}`}
          />
        );
      },
    })),
  ];
}
