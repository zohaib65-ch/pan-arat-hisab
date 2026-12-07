'use client';

import { Button } from '../../ui/button';
import { Card } from '../../ui/card';
import { Input } from '../../ui/input';
import { handleAuthLoginSubmit, toggleAuthPasswordVisibility } from '../authViewManager';
import { useAuthScreenData } from '../data/useAuthScreenData';
import { AuthBanner, AuthBrand, AuthError, AuthField } from './AuthParts';

export function LoginForm() {
  const { banner, passwordVisible, error, submitting } = useAuthScreenData();
  return (
    <Card className="auth-card w-full max-w-[440px] border-slate-300 p-8 shadow-lg">
      <AuthBrand title="টোকা হিসাব — আড়ত অ্যাকাউন্টিং" subtitle="মাল্টি-আড়ত নিরাপদ লগইন পোর্টাল" />
      {banner && <AuthBanner text={banner.text} type={banner.type} />}

      <form id="auth-login-form" noValidate onSubmit={(e) => void handleAuthLoginSubmit(e.nativeEvent)} className="flex flex-col gap-3.5">
        <AuthField
          id="auth-login-username"
          name="username"
          label="ইউজারনেম (Username)"
          required
          autoFocus
          autoComplete="username"
          placeholder="আপনার ইউজারনেম লিখুন"
        />
        <AuthField id="auth-login-password" label="পাসওয়ার্ড (Password)" required>
          <div className="relative flex items-center">
            <Input
              type={passwordVisible ? 'text' : 'password'}
              id="auth-login-password"
              name="password"
              autoComplete="current-password"
              placeholder="আপনার পাসওয়ার্ড লিখুন"
              required
              className="h-10.5 pr-18"
            />
            <Button
              id="auth-toggle-pwd-btn"
              size="sm"
              variant="outline"
              className="absolute right-2 h-7 px-2 font-bold"
              onClick={toggleAuthPasswordVisibility}
            >
              {passwordVisible ? 'লুকান' : 'দেখুন'}
            </Button>
          </div>
        </AuthField>

        <AuthError id="auth-login-error" message={error} />

        <Button type="submit" id="auth-login-submit" size="lg" className="h-11 w-full text-[15.5px] font-extrabold" disabled={submitting}>
          {submitting ? 'যাচাই করা হচ্ছে...' : 'লগইন করুন'}
        </Button>
      </form>

      <div className="mt-4.5 border-t border-slate-200 pt-3.5 text-[12.5px] leading-relaxed text-slate-500">
        সুপার অ্যাডমিন, আড়ত অ্যাডমিন, মডারেটর বা স্টাফ নিজ নিজ নির্ধারিত ইউজারনেম ও পাসওয়ার্ড ব্যবহার করে প্রবেশ করুন। আপনার অ্যাকাউন্ট না থাকলে আড়ত অ্যাডমিনের সাথে যোগাযোগ করুন।
      </div>
    </Card>
  );
}
