'use client';

import { Button } from '../../ui/button';
import { Card } from '../../ui/card';
import { handleAuthBootstrapSubmit, toggleBootstrapPrimaryAdminFields } from '../authViewManager';
import { useAuthScreenData } from '../data/useAuthScreenData';
import { AuthBrand, AuthError, AuthField } from './AuthParts';

export function FirstRunSetupForm() {
  const { primaryArotName, includePrimaryArotAdmin, error, submitting } = useAuthScreenData();
  return (
    <Card className="auth-card w-full max-w-[560px] border-slate-300 px-8 py-7 shadow-lg">
      <AuthBrand
        title="সিস্টেম প্রথম সেটআপ — প্ল্যাটফর্ম সুপার অ্যাডমিন"
        subtitle="নিরাপদ মাল্টি-আড়ত অ্যাক্সেস চালু করতে প্রাথমিক অ্যাকাউন্ট তৈরি করুন"
      />

      <form id="auth-bootstrap-form" noValidate onSubmit={(e) => void handleAuthBootstrapSubmit(e.nativeEvent)}>
        <div className="mb-4">
          <div className="mb-2.5 text-sm font-extrabold text-green-900">১. প্ল্যাটফর্ম সুপার অ্যাডমিন অ্যাকাউন্ট (সফটওয়্যার মালিক)</div>
          <div className="grid grid-cols-2 gap-2.5">
            <AuthField id="boot-sa-name" name="saName" label="পূর্ণ নাম" required defaultValue="প্ল্যাটফর্ম সুপার অ্যাডমিন" />
            <AuthField id="boot-sa-username" name="saUsername" label="সুপার অ্যাডমিন ইউজারনেম" required placeholder="যেমন: superadmin" />
            <AuthField
              id="boot-sa-password"
              name="saPassword"
              type="password"
              minLength={8}
              label="পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)"
              required
              placeholder="শক্তিশালী পাসওয়ার্ড দিন"
            />
            <AuthField
              id="boot-sa-password-confirm"
              name="saPasswordConfirm"
              type="password"
              minLength={8}
              label="পাসওয়ার্ড নিশ্চিত করুন"
              required
              placeholder="পুনরায় পাসওয়ার্ড দিন"
            />
          </div>
        </div>

        <div className="mb-4 border-t border-slate-200 pt-3.5">
          <label className="mb-2.5 flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              id="boot-create-primary-arot-admin"
              checked={includePrimaryArotAdmin}
              onChange={(e) => toggleBootstrapPrimaryAdminFields(e.target.checked)}
            />
            <span className="text-[13.5px] font-extrabold text-slate-900">২. প্রাথমিক আড়ত ({primaryArotName})-এর অ্যাডমিনও একসাথে তৈরি করুন</span>
          </label>
          {/* Hidden (not unmounted) so typed values survive toggling, like before. */}
          <div id="boot-primary-arot-fields" className={includePrimaryArotAdmin ? 'grid grid-cols-2 gap-2.5' : 'hidden'}>
            <AuthField id="boot-aa-name" name="aaName" label="আড়ত অ্যাডমিনের নাম" defaultValue="হাজী মোহাম্মদ হারুন সওদাগর" />
            <AuthField id="boot-aa-mobile" name="aaMobile" label="মোবাইল নম্বর" defaultValue="01819642527" />
            <AuthField id="boot-aa-username" name="aaUsername" label="আড়ত অ্যাডমিন ইউজারনেম" placeholder="যেমন: harun_admin" />
            <AuthField id="boot-aa-password" name="aaPassword" type="password" minLength={6} label="আড়ত অ্যাডমিন পাসওয়ার্ড" placeholder="কমপক্ষে ৬ অক্ষর" />
          </div>
        </div>

        <AuthError id="auth-bootstrap-error" message={error} />

        <Button type="submit" id="auth-bootstrap-submit" size="lg" className="h-11 w-full text-[15px] font-extrabold" disabled={submitting}>
          {submitting ? 'সেটআপ সংরক্ষণ হচ্ছে...' : 'সেটআপ সম্পন্ন করে শুরু করুন'}
        </Button>
      </form>
    </Card>
  );
}
