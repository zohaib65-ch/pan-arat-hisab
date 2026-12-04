'use client';

import { Card } from '../ui/card';

export function AuthScreen() {
  return (
    <div
      id="auth-screen-root"
      className="no-print flex min-h-[calc(100vh-40px)] items-center justify-center p-3 sm:p-4 print:hidden!"
    >
      <Card className="auth-card w-full max-w-[440px] p-6 sm:p-8 shadow-sm">
        <div className="text-center text-sm sm:text-[15px] font-semibold text-slate-600">
          সিস্টেম চালু হচ্ছে...
        </div>
      </Card>
    </div>
  );
}
