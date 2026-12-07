'use client';

import { useRegisterAppRouter } from '@/src/lib/routes';

export function AppRouterBridge() {
  useRegisterAppRouter();
  return null;
}
