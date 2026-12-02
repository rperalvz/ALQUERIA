import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SiteHeader } from "@/components/site-header";
import { SITE_DESCRIPTION, buildPageTitle } from "@/lib/site";

import "./globals.css";

export const metadata: Metadata = {
  title: buildPageTitle(),
  description: SITE_DESCRIPTION,
};

type RootLayoutProps = Readonly<{
  children: ReactNode;
}>;

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-stone-50 font-sans text-stone-900">
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
