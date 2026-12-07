import TokaHisabApp from '@/src/components/TokaHisabApp';
import { AppRouterBridge } from './AppRouterBridge';

/** The whole app stays mounted across routes; each page only selects the screen. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppRouterBridge />
      <TokaHisabApp />
      {children}
    </>
  );
}
