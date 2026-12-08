import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "../../lib/site";

// Tells search engines the site's name (both spellings), logo and what it is.
const DATA = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${SITE_URL}/#org`, name: SITE_NAME, alternateName: "Campus Cast", url: SITE_URL, logo: `${SITE_URL}/icon.png`, sameAs: ["https://github.com/Swapnil-Biswas/CampusCast"] },
    { "@type": "WebSite", "@id": `${SITE_URL}/#site`, name: SITE_NAME, alternateName: "Campus Cast", url: SITE_URL, description: SITE_DESCRIPTION, inLanguage: "en-IN", publisher: { "@id": `${SITE_URL}/#org` } },
    { "@type": "WebApplication", name: SITE_NAME, url: SITE_URL, applicationCategory: "EducationalApplication", operatingSystem: "Any", offers: { "@type": "Offer", price: "0", priceCurrency: "INR" } },
  ],
};

export default function JsonLd() {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(DATA).replace(/</g, "\\u003c") }} />;
}
