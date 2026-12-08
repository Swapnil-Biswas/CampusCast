import JsonLd from "../components/seo/JsonLd";
import SiteNav from "../components/SiteNav";
import Stage from "../components/landing/Stage";
import { Problem, Meet } from "../components/landing/Story";
import Ticker from "../components/landing/Ticker";
import Stats from "../components/landing/Stats";
import Faq from "../components/landing/Faq";
import Features from "../components/landing/Features";
import Steps from "../components/landing/Steps";
import Urgency from "../components/landing/Urgency";
import Engine from "../components/landing/Engine";
import Join from "../components/landing/Join";
import Motion from "../components/landing/Motion";
import Scroller from "../components/landing/Scroller";

export const metadata = { alternates: { canonical: "/" } };

export default function Page() {
  return (
    <>
      <JsonLd />
      <SiteNav />
      <div id="smooth-wrapper">
       <div id="smooth-content">
      <main className="lp">
        <Stage />
        <Problem />
        <Meet />
        <Ticker />
        <Stats />
        <Features />
        <Steps />
        <Urgency />
        <Engine />
        <Faq />
        <Join />
        <Motion />
      </main>
       </div>
      </div>
      <Scroller />
    </>
  );
}
