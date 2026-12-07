'use client';

import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '../../ui/button';

export function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="inline-flex items-center gap-1 print:hidden">
      <Button variant="ghost" size="icon" className="size-7 text-green-800 hover:bg-green-50" onClick={onEdit} title="সম্পাদনা" aria-label="সম্পাদনা">
        <Pencil className="size-4" aria-hidden />
      </Button>
      <Button variant="ghost" size="icon" className="size-7 text-red-500 hover:bg-red-50" onClick={onDelete} title="মুছে ফেলুন" aria-label="মুছে ফেলুন">
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
