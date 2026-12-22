import type { Metadata } from "next";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { serverLocale } from "@/i18n/server-locale";
import "./globals.css";
import "./dynamic.css";

export const metadata: Metadata = {
  title: {
    default: "Hotel Retreat",
    template: "%s | Hotel Retreat",
  },
  description: "A considered hotel stay shaped by place, people and quiet moments.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await serverLocale();
  return (
    <html lang={locale} data-scroll-behavior="smooth">
      <body>
        <LocaleProvider initialLocale={locale}><AuthProvider>{children}</AuthProvider></LocaleProvider>
      </body>
    </html>
  );
}
