import Link from "next/link";
import Faq from "@/components/landing/Faq";
import Features from "@/components/landing/Features";
import HeroPhone from "@/components/landing/HeroPhone";
import HeroSky from "@/components/landing/HeroSky";
import IntegrationsStrip from "@/components/landing/IntegrationsStrip";
import { HeroSteps, HeroSync, SceneDots } from "@/components/landing/HeroSync";
import Pricing from "@/components/landing/Pricing";
import SiteFooter from "@/components/landing/SiteFooter";
import SiteNav from "@/components/SiteNav";
import { site } from "@/lib/site";

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: site.name, url: site.url, logo: `${site.url}/images/logo.png` },
    { "@type": "WebSite", name: site.name, url: site.url, description: site.description },
  ],
};

const step = (i: number) => ({ "--i": i }) as React.CSSProperties;

export default function Home() {
  return (
    <>
      <div id="top" className="relative flex min-h-svh flex-col overflow-hidden">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />

        <SiteNav />

        {/* Split screen: the pitch on the left, a live call with Vardaan on the right. Stacks below lg. */}
        <HeroSync>
        <main className="grid flex-1 grid-cols-1 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col px-[calc(max(1rem,6vw)+1rem)] pb-10 pt-10 sm:px-[calc(max(1rem,6vw)+1.75rem)] sm:pb-14 sm:pt-16 lg:justify-center lg:py-[clamp(28px,6vh,80px)] lg:pr-12">
            <div className="max-w-[620px] min-[1800px]:max-w-[760px] min-[2200px]:[zoom:1.22]">
              <a
                href="#join"
                className="reveal group inline-flex items-center gap-2.5 rounded-full border border-white/[0.1] bg-white/[0.03] py-1 pl-1 pr-3 text-[13px] text-ink/80 transition hover:border-white/20 hover:text-ink"
                style={step(0)}
              >
                <span className="new-glow">New</span>
                Private beta is now open
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-3.5 w-3.5 text-ink/50 transition group-hover:translate-x-0.5 group-hover:text-ink">
                  <path d="M6 3.5 10.5 8 6 12.5" />
                </svg>
              </a>

              <h1
                className="reveal mt-6 text-balance text-[clamp(38px,10.5vw,56px)] font-medium leading-[1.04] tracking-[-0.035em] text-ink sm:mt-8 sm:text-[clamp(52px,8vw,68px)] lg:mt-[clamp(18px,3.5vh,32px)] lg:text-[clamp(44px,min(4.5vw,7.6vh),76px)] min-[1800px]:text-[clamp(76px,min(4.6vw,7.8vh),96px)]"
                style={step(1)}
              >
                The AI agent you can call{" "}
                <span className="bg-[linear-gradient(100deg,#cfe9ff_0%,#8ccbff_45%,#b9b4ff_100%)] bg-clip-text text-transparent">for anything.</span>
              </h1>

              <p
                className="reveal mt-5 max-w-[500px] text-pretty text-[16px] leading-[26px] text-ink/70 sm:mt-6 sm:text-[17px] sm:leading-[28px] lg:mt-[clamp(14px,2.6vh,24px)] 2xl:text-[18px] 2xl:leading-[30px] min-[1800px]:max-w-[580px] min-[1800px]:text-[20px] min-[1800px]:leading-[33px]"
                style={step(2)}
              >
                Call, say what you need in your own language, and Vardaan gets it done: quietly in the
                background, or live with you on the line. No apps, no screens, no typing.
              </p>

              <div className="reveal mt-8 flex max-w-[500px] flex-col gap-3 min-[420px]:flex-row min-[420px]:items-center sm:mt-10 lg:mt-[clamp(20px,4.2vh,40px)] min-[1800px]:max-w-[580px]" style={step(3)}>
                <Link
                  href="/signup"
                  className="waitlist-button group flex h-12 items-center min-[420px]:flex-1 whitespace-nowrap justify-center gap-2 rounded-[12px] px-6 text-[15px] min-[1800px]:h-14 min-[1800px]:px-8 min-[1800px]:text-[17px] font-medium tracking-[-0.01em]"
                >
                  Get started free
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-4 w-4 transition group-hover:translate-x-0.5">
                    <path d="M3 8h9.5M8.5 4l4 4-4 4" />
                  </svg>
                </Link>
                <Link
                  href="/how-it-works"
                  className="flex h-12 items-center justify-center gap-2.5 min-[420px]:flex-1 whitespace-nowrap rounded-[12px] border border-white/[0.12] min-[1800px]:h-14 min-[1800px]:px-8 min-[1800px]:text-[17px] bg-[linear-gradient(180deg,rgba(255,255,255,0.07)_0%,rgba(255,255,255,0.02)_100%)] px-6 text-[15px] font-medium tracking-[-0.01em] text-ink/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:border-white/25 hover:text-ink"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10">
                    <svg viewBox="0 0 16 16" aria-hidden className="ml-px h-2.5 w-2.5 fill-current">
                      <path d="M4.5 2.8v10.4a.8.8 0 0 0 1.2.7l8.3-5.2a.8.8 0 0 0 0-1.4L5.7 2.1a.8.8 0 0 0-1.2.7z" />
                    </svg>
                  </span>
                  See how it works
                </Link>
              </div>

              <ul className="reveal mt-5 flex max-w-[500px] flex-wrap gap-x-5 sm:justify-between gap-y-2 text-[13px] min-[1800px]:max-w-[580px] text-ink/55 lg:mt-[clamp(14px,2.6vh,24px)] min-[1800px]:text-[15px]" style={step(4)}>
                {["Free during the beta", "Works on any phone", "No app to install"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-3.5 w-3.5 text-accent">
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                    {t}
                  </li>
                ))}
              </ul>

              {/* What the phone on the right is doing right now, in step with it. */}
              <div className="reveal mt-10 sm:mt-12 lg:mt-[clamp(28px,6vh,64px)]" style={step(5)}>
                <p className="text-[13px] text-ink/45 min-[1800px]:text-[14px]">Things you can ask</p>
                <HeroSteps />
              </div>
            </div>
          </div>

          {/* The right panel: a moving WebGL sky with grain, and the phone playing a live call. */}
          <figure className="poster-art-in nav-grid hero-panel relative h-[480px] overflow-hidden border-t sm:h-[620px] lg:h-auto lg:min-h-[600px] lg:border-l lg:border-t-0">
            <HeroSky />
            <div aria-hidden="true" className="poster-grain pointer-events-none absolute inset-0" />
            <HeroPhone />
            <SceneDots />
            <figcaption className="sr-only">A call with Vardaan: you ask for something and it gets it done.</figcaption>
          </figure>
        </main>
        </HeroSync>
      </div>

      <IntegrationsStrip />
      <Features />
      <Pricing />
      <Faq />
      <SiteFooter />
    </>
  );
}
