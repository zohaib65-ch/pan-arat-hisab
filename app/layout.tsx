import type { Metadata } from 'next';
import Script from 'next/script';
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
    <html lang="bn">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <Script id="queue-switch-view" strategy="beforeInteractive">
          {`if (typeof window.switchView !== 'function') {
  window.__queuedSwitchView = null;
  window.switchView = function (viewName, optKachiId) {
    window.__queuedSwitchView = { viewName: viewName, optKachiId: optKachiId };
  };
}`}
        </Script>
        {children}
      </body>
    </html>
  );
}
