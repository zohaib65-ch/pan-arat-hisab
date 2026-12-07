'use client';

import { Card } from '../ui/card';
import { useAuthScreenData } from './data/useAuthScreenData';
import { LoginForm } from './components/LoginForm';
import { FirstRunSetupForm } from './components/FirstRunSetupForm';

export function AuthScreen() {
  const { mode } = useAuthScreenData();
  return (
    <div id="auth-screen-root" className="no-print flex min-h-[calc(100vh-40px)] items-center justify-center p-3 sm:p-4 print:hidden!">
      {mode === 'login' ? (
        <LoginForm />
      ) : mode === 'setup' ? (
        <FirstRunSetupForm />
      ) : (
        <Card className="auth-card w-full max-w-[440px] p-6 shadow-sm sm:p-8">
          <div className="text-center text-sm font-semibold text-slate-600 sm:text-[15px]">
            {mode === 'checking' ? 'সিস্টেম স্থিতি যাচাই করা হচ্ছে...' : 'সিস্টেম চালু হচ্ছে...'}
          </div>
        </Card>
      )}
    </div>
  );
}
