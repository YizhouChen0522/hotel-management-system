import type { Metadata } from "next";
import { getTranslations } from 'next-intl/server';
import { NextIntlClientProvider } from 'next-intl';
import { AuthProvider } from "@/features/auth/AuthProvider";
import { serverLocale } from "@/i18n/server-locale";
import "./globals.css";
import "./dynamic.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common');
  return {
    title: {
      default: 'Hotel Retreat',
      template: '%s | Hotel Retreat',
    },
    description: t('metadata.description'),
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await serverLocale();
  return (
    <html lang={locale} data-scroll-behavior="smooth">
      <body>
        <NextIntlClientProvider>
          <AuthProvider>{children}</AuthProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
