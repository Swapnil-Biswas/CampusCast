import Link from "next/link";
import SiteNav from "../SiteNav";

// Shared layout for the Terms and Privacy pages: plain, readable text with links to both.
export default function LegalPage({ title, updated, children }) {
  return (
    <>
      <SiteNav />
      <main className="legal">
        <p className="legal-eyebrow">CampusCast</p>
        <h1>{title}</h1>
        <p className="legal-updated">Last updated: {updated}</p>
        {children}
        <p className="legal-links">
          <Link href="/terms">Terms of Use</Link> · <Link href="/privacy">Privacy Policy</Link> · <Link href="/">Home</Link>
        </p>
      </main>
    </>
  );
}
