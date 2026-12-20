import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Manrope } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import './globals.css';

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  weight: ['400', '500', '600', '700', '800'],
});

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  variable: '--font-crest',
  weight: ['600', '700'],
});

export const metadata: Metadata = {
  title: 'Delos Project — Estrategia Mitológica Web',
  description:
    'Open-source Greek mythology browser strategy game inspired by XG Proyect, SpaceInvasion, and Age of Mythology.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#080a0f',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);

  return (
    <html lang={locale} className={`${manrope.variable} ${cormorant.variable}`}>
      <body className="min-h-screen bg-[var(--ds-canvas)] text-[var(--ds-ink)] font-sans selection:bg-[var(--ds-gold)]/30 selection:text-[var(--ds-ink)]">
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
