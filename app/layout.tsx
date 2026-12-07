import type { Metadata } from 'next';
import Script from 'next/script';
import { Toaster } from 'sonner';
import './globals.css';

export const metadata: Metadata = {
  title: 'বিসমিল্লাহ ও খাজা আজমির পান আড়ত - Toka Hisab',
  description:
    'বিসমিল্লাহ ও খাজা আজমির পান আড়ত - প্রোঃ হাজী মোহাম্মদ হারুন সওদাগর, প্রতিষ্ঠাতা: আলহাজ্ব নুরুল ইসলাম সওদাগর। দৈনিক টোকা ও খতিয়ান হিসাব।',
  openGraph: {
    title: 'বিসমিল্লাহ ও খাজা আজমির পান আড়ত - Toka Hisab',
    description:
      'বিসমিল্লাহ ও খাজা আজমির পান আড়ত - প্রোঃ হাজী মোহাম্মদ হারুন সওদাগর, প্রতিষ্ঠাতা: আলহাজ্ব নুরুল ইসলাম সওদাগর। দৈনিক টোকা ও খতিয়ান হিসাব।',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" translate="no" suppressHydrationWarning className="[&:root]:scheme-light! [&&]:bg-[#ffffff]! [&&]:text-[#1e293b]! [&&]:scheme-light! print:p-0! print:m-0! print:bg-[#ffffff]! print:text-[#000000]! print:min-h-0! print:h-auto! print:[font-family:Hind_Siliguri,-apple-system,BlinkMacSystemFont,sans-serif]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]! min-h-screen">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="py-5 px-4 [font-family:Hind_Siliguri,-apple-system,BlinkMacSystemFont,Segoe_UI,Roboto,Noto_Sans_Bengali,sans-serif] leading-normal min-h-screen [&&]:bg-[#ffffff]! [&&]:text-[#1e293b]! [&&]:scheme-light! print:p-0! print:m-0! print:bg-[#ffffff]! print:text-[#000000]! print:min-h-0! print:h-auto! print:[font-family:Hind_Siliguri,-apple-system,BlinkMacSystemFont,sans-serif]! print:[-webkit-print-color-adjust:exact]! print:[print-color-adjust:exact]! print:[&.is-printing-pos-memo.paper-58mm]:w-[58mm]! print:[&.is-printing-pos-memo.paper-58mm]:max-w-[58mm]! print:[&.is-printing-pos-memo.paper-80mm]:w-[80mm]! print:[&.is-printing-pos-memo.paper-80mm]:max-w-[80mm]!">
        <Script id="queue-switch-view" strategy="beforeInteractive">
          {`if (typeof window.switchView !== 'function') {
  window.__queuedSwitchView = null;
  window.switchView = function (viewName, optKachiId) {
    window.__queuedSwitchView = { viewName: viewName, optKachiId: optKachiId };
  };
}`}
        </Script>
        {children}
        <Toaster position="top-right" richColors closeButton duration={3500} />
      </body>
    </html>
  );
}
