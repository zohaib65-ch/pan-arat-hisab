import Link from 'next/link';
import { FileQuestion, House } from 'lucide-react';

export const metadata = { title: 'পেজ পাওয়া যায়নি - টোকা হিসাব' };

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl bg-green-50 text-green-700">
          <FileQuestion className="size-8" aria-hidden />
        </div>
        <p className="text-5xl font-extrabold tracking-tight text-[#14532d]">৪০৪</p>
        <h1 className="mt-3 text-xl font-extrabold text-slate-900">পেজটি পাওয়া যায়নি</h1>
        <p className="mt-2 text-sm font-medium text-slate-500">
          আপনি যে ঠিকানাটি খুঁজছেন সেটি নেই অথবা সরিয়ে ফেলা হয়েছে।
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-[#15803d] px-5 text-sm font-bold text-white transition-colors hover:bg-[#166534]"
        >
          <House className="size-4" aria-hidden /> হোমে ফিরে যান
        </Link>
      </div>
    </main>
  );
}
