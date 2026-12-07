'use client';

import { Check, CircleX, CloudOff, Hourglass, LoaderCircle, TriangleAlert, WifiOff } from 'lucide-react';
import { useViewVersion } from '@/src/lib/viewStore';
import { saveStatusService } from './saveStatusService';

/** Current save/sync state; re-renders on every saveStatusService.render(). */
export function useSaveStatus() {
  const version = useViewVersion('save-status');
  return { ...saveStatusService.getState(), ready: version > 0 };
}

const SPIN = 'size-3 animate-[statusSpin_0.9s_linear_infinite]';

/** Icon for the header "Local Save" pill (host: #status-local-icon). */
export function LocalStatusIcon() {
  const { ready, localStatus } = useSaveStatus();
  if (!ready) return null;
  if (localStatus === 'saving') return <LoaderCircle className={SPIN} strokeWidth={2.5} aria-hidden />;
  if (localStatus === 'error') return <CircleX className="size-3.25" strokeWidth={2.5} aria-hidden />;
  return <Check className="size-3.25" strokeWidth={2.5} aria-hidden />;
}

/** Icon for the header "Cloud" pill (host: #status-cloud-icon). */
export function CloudStatusIcon() {
  const { ready, isOnline, isCloudConnected, cloudStatus } = useSaveStatus();
  if (!ready) return null;
  if (!isOnline) return <WifiOff className="size-3.25" aria-hidden />;
  if (!isCloudConnected) return <CloudOff className="size-3.25" aria-hidden />;
  if (cloudStatus === 'syncing') return <LoaderCircle className={SPIN} strokeWidth={2.5} aria-hidden />;
  if (cloudStatus === 'error') return <CircleX className="size-3.25" strokeWidth={2.5} aria-hidden />;
  return <Check className="size-3.25" strokeWidth={2.5} aria-hidden />;
}

/** Icon for the toka autosave indicator (host: #toka-autosave-icon). */
export function TokaAutosaveIcon() {
  const { ready, localStatus } = useSaveStatus();
  if (!ready) return null;
  if (localStatus === 'saving') return <Hourglass className="size-3.5" aria-hidden />;
  if (localStatus === 'error') return <TriangleAlert className="size-3.5" aria-hidden />;
  return <Check className="size-3.5" aria-hidden />;
}
