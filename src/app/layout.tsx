import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { InstallPromptListener } from "@/components/install-prompt";
import { getAppSettings } from "@/lib/server-settings";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  await connection();
  const { pwaEnabled } = await getAppSettings();
  return {
    title: t("appName"),
    description: t("appDescription"),
    ...(pwaEnabled && {
      manifest: "/manifest.webmanifest",
      appleWebApp: { capable: true, title: t("appName") },
      icons: { apple: "/icons/apple-touch-icon.png" },
    }),
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <InstallPromptListener />
        <NextIntlClientProvider>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
            {children}
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
