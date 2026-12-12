"use client";
import { useEffect } from "react";

/** Static preview only (NEXT_PUBLIC_PREVIEW=1): turn internal links into plain
 *  relative page loads (./page.html) so the export works from any sub-path. */
export const isPreview = process.env.NEXT_PUBLIC_PREVIEW === "1";
export const previewHref = (href: string) => {
  const [rest, hash] = href.split("#");
  const [path, query] = rest.split("?");
  const file = path === "/" || path === "" ? "index" : path.replace(/^\/|\/$/g, "");
  return `./${file}.html${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
};
export function go(href: string, push: (h: string) => void) {
  if (isPreview) location.href = previewHref(href); else push(href);
}

export function PreviewNav() {
  useEffect(() => {
    if (!isPreview) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.("a");
      const href = a?.getAttribute("href");
      if (!a || !href || !href.startsWith("/") || a.target === "_blank") return;
      e.preventDefault(); e.stopPropagation();
      location.href = previewHref(href);
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
