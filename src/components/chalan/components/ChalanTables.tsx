'use client';

import { Pin } from 'lucide-react';
import { Button } from '../../ui/button';
import { DataTable } from '../../ui/data-table';
import { toBengaliNumber } from '../../../utils/bengali';
import { handleChalanAddRow, handleChalanResetFromToka } from '../chalanManager';
import { SOURCE_COLUMNS, WORKING_COLUMNS } from '../data/sheetColumns';
import { useChalanSheetData } from '../data/useChalanData';
import { taka } from '../data/format';

const TABLE_WRAP = 'min-h-[310px] max-h-[420px] overflow-auto rounded-lg border border-slate-300 bg-white';

/** Original toka (reference, read-only) next to the editable working rows used for printing. */
export function ChalanTables() {
  const vm = useChalanSheetData();
  if (!vm) return null;
  return (
    <div className="mb-5 grid gap-4 lg:grid-cols-2">
      <section className="flex flex-col rounded-lg border border-slate-300 bg-slate-50 p-3.5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 flex items-center gap-2 text-[15px] font-extrabold text-slate-800">
            <Pin className="size-4" aria-hidden /> মূল টোকা রেফারেন্স ({vm.kachi.name})
          </h3>
          <div className="text-[13px] font-bold text-slate-600">
            মোট বিরা: <strong className="text-sky-700">{toBengaliNumber(vm.sourceTotalBira)}</strong> | পণ্যমূল্য:{' '}
            <strong className="text-green-700">{taka(vm.sourceTotalAmount)}</strong>
          </div>
        </div>
        <DataTable
          columns={SOURCE_COLUMNS}
          data={vm.sourceRows}
          getRowKey={(r) => r.id}
          emptyText="টোকাতে কোনো এন্ট্রি নেই"
          headerClassName="sticky top-0 bg-slate-100"
          wrapperClassName={TABLE_WRAP}
        />
      </section>

      <section className="flex flex-col rounded-lg border-[1.5px] border-green-300 bg-white p-3.5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 text-[15px] font-extrabold text-green-950">চালান প্রস্তুতকরণ (প্রিন্টের জন্য)</h3>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Button variant="outline" className="font-bold" onClick={() => handleChalanResetFromToka()}>
              টোকা থেকে রিসেট
            </Button>
            <Button className="font-bold" onClick={() => handleChalanAddRow()}>
              + নতুন রো
            </Button>
          </div>
        </div>
        <div id="chalan-items-table">
          <DataTable
            columns={WORKING_COLUMNS}
            data={vm.workingRows}
            getRowKey={(r) => r.id}
            emptyText='কোনো রো নেই। "+ নতুন রো" বাটনে ক্লিক করুন।'
            headerClassName="sticky top-0 z-10 bg-green-50"
            wrapperClassName={TABLE_WRAP}
          />
        </div>
        <div className="mt-2 flex items-center justify-between rounded-md border border-green-200 bg-green-50 px-3 py-2 font-extrabold">
          <span className="text-green-900">
            মোট বিরা: <span className="text-sky-700">{toBengaliNumber(vm.totalBira)}</span>
          </span>
          <span className="text-green-800">মোট: {taka(vm.ponnoMulya)}</span>
        </div>
      </section>
    </div>
  );
}
