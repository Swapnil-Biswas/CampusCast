"use client";
import Script from "next/script";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { PUBLIC_PATHS } from "../../lib/site";

const ID = process.env.NEXT_PUBLIC_GA_ID;

// Google Analytics for the public pages only. Nothing is sent from the dashboard, verification or
// password pages. Does nothing until NEXT_PUBLIC_GA_ID is set.
export default function Analytics() {
  const path = usePathname();
  const counted = PUBLIC_PATHS.includes(path);
  // Google's own off switch, set while rendering so it is in place before the address changes.
  if (ID && typeof window !== "undefined") window[`ga-disable-${ID}`] = !counted;

  useEffect(() => {
    if (!ID || !counted) return;
    window.dataLayer = window.dataLayer || [];
    if (!window.gtag) {
      window.gtag = function gtag() { window.dataLayer.push(arguments); };
      window.gtag("js", new Date());
      window.gtag("config", ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
    }
    window.gtag("event", "page_view", { page_location: window.location.origin + path, page_title: document.title });
  }, [path, counted]);

  return ID && counted ? <Script src={`https://www.googletagmanager.com/gtag/js?id=${ID}`} strategy="afterInteractive" /> : null;
}
