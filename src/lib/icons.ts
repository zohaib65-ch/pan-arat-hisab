/**
 * Lucide icons for HTML-string templates (innerHTML). TSX code should use lucide-react directly.
 * Icons size to the surrounding font-size (1em) and inherit text color.
 */
import {
  Archive, ArrowDown, ArrowRight, BookOpen, Building2, Calendar, Camera, ChartColumn, Check, Circle,
  CircleCheck, CircleX, ClipboardList, Cloud, Download, Eye, FileText, Folder, FolderOpen, Hourglass,
  Inbox, Leaf, Lock, LockKeyhole, MapPin, MoveHorizontal, MoveVertical, NotebookPen, PartyPopper,
  Pencil, Phone, Pin, Printer, Receipt, RefreshCw, RotateCcw, Ruler, Save, Scissors, Search, Settings,
  ShieldCheck, Trash2, TriangleAlert, Truck, Upload, User, Users, Wallet, Banknote, Files, X, Zap,
  type IconNode,
} from 'lucide';

const ICONS = {
  archive: Archive, arrowDown: ArrowDown, arrowRight: ArrowRight, bookOpen: BookOpen, building: Building2,
  calendar: Calendar, camera: Camera, chart: ChartColumn, check: Check, circle: Circle, circleCheck: CircleCheck,
  circleX: CircleX, clipboard: ClipboardList, cloud: Cloud, download: Download, eye: Eye, fileText: FileText,
  files: Files, folder: Folder, folderOpen: FolderOpen, hourglass: Hourglass, inbox: Inbox, leaf: Leaf, lock: Lock,
  lockKeyhole: LockKeyhole, mapPin: MapPin, moveH: MoveHorizontal, moveV: MoveVertical, notebook: NotebookPen,
  party: PartyPopper, pencil: Pencil, phone: Phone, pin: Pin, printer: Printer, receipt: Receipt,
  refresh: RefreshCw, restore: RotateCcw, ruler: Ruler, save: Save, scissors: Scissors, search: Search,
  settings: Settings, shield: ShieldCheck, trash: Trash2, alert: TriangleAlert, truck: Truck, upload: Upload,
  user: User, users: Users, wallet: Wallet, banknote: Banknote, x: X, zap: Zap,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS | 'dotRed' | 'dotGreen';

const esc = (v: unknown) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function icon(name: IconName, opts: { size?: string; className?: string; color?: string } = {}): string {
  const size = opts.size ?? '1em';
  if (name === 'dotRed' || name === 'dotGreen') {
    const c = name === 'dotRed' ? '#dc2626' : '#16a34a';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="0.7em" height="0.7em" viewBox="0 0 24 24" aria-hidden="true" style="display:inline-block;vertical-align:middle;flex-shrink:0"><circle cx="12" cy="12" r="10" fill="${c}"/></svg>`;
  }
  const body = ICONS[name]
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(' ')}/>`)
    .join('');
  const color = opts.color ? `color:${opts.color};` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide ${esc(opts.className ?? '')}" aria-hidden="true" style="display:inline-block;vertical-align:-0.125em;flex-shrink:0;${color}">${body}</svg>`;
}
