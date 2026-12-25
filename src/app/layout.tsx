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

const SCAN_DIAG = '(function(){if(location.pathname.indexOf("/scan")!==0)return;var m=[];function show(t){m.push(t);var d=document.getElementById("jsdiag");if(!d){d=document.createElement("div");d.id="jsdiag";d.dir="ltr";d.style.cssText="position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#7f1d1d;color:#fff;font:11px monospace;padding:6px 8px;word-break:break-all;max-height:30vh;overflow:auto";document.body.appendChild(d);}d.textContent=m.slice(-6).join(" | ");}\naddEventListener("error",function(e){var t=e.target;if(t&&t!==window&&(t.src||t.href)){show("load failed: "+(t.src||t.href).split("/").pop());}else{show("error: "+(e.message||"?"));}},true);\naddEventListener("unhandledrejection",function(e){show("rejection: "+((e.reason&&e.reason.message)||e.reason));});\nsetTimeout(function(){if(!document.documentElement.getAttribute("data-ready"))show("page not ready after 10s (JS did not start) · "+((navigator.userAgent.match(/(SamsungBrowser|Chrome|Version)\\/[\\d.]+/g)||[]).join(" ")));},10000);})();';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} antialiased`}>
      <body className="min-h-dvh flex flex-col">
        {/* scan page only: shows load errors at the bottom of the screen, so a customer's screenshot tells us why buttons don't work */}
        <script dangerouslySetInnerHTML={{ __html: SCAN_DIAG }} />
        <Providers>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
