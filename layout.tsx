import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

const cairo = Cairo({ variable: "--font-cairo", subsets: ["arabic", "latin"], weight: ["400", "600", "700", "800", "900"] });

export const metadata: Metadata = {
  title: "3D PLANET | انت بتخترع - ونحنا بنطبع",
  description: "3D printing, 3D scanning from your phone, 3D design, laser cutting and Bambu Lab printers in Abu Dhabi. You Invent It - We Print It.",
};
export const viewport: Viewport = { themeColor: "#070818", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} antialiased`}>
      <body className="min-h-dvh flex flex-col">
        <Providers>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
