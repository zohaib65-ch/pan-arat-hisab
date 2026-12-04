'use client';

interface RawHtmlSectionProps {
  html: string;
}

export function RawHtmlSection({ html }: RawHtmlSectionProps) {
  return (
    <div
      style={{ display: 'contents' }}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
