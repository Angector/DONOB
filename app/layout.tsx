import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "ACADEMIA AI | دستیار پژوهش دانشگاهی",
  description: "محیط پژوهش علمی، جست‌وجوی منابع، تحلیل مقالات و مدیریت شواهد"
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
