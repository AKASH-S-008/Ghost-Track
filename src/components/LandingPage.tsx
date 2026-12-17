import { useState } from 'react';
import { ArrowRight, Compass, Map as MapIcon, ShieldCheck, Waves } from 'lucide-react';
import type { PageView } from '../types';

interface LandingPageProps {
  onNavigate: (page: PageView) => void;
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [heroImgError, setHeroImgError] = useState(false);
  const [sdgImgError, setSdgImgError] = useState(false);

  return (
    <div className="min-h-screen bg-[#070D17] text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070D17]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-xl font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            GhostTrack
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a
              href="#about"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              About
            </a>
            <a
              href="#how-it-works"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#sdg-14"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              SDG 14
            </a>
            <a
              href="#team"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Team
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split Section */}
        <section className="mx-auto max-w-[1440px] px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium tracking-wider text-cyan-400 mb-4">
                Team VISION AQUA · Maritime Surveillance Platform
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-semibold leading-[1.08] tracking-tight text-white max-w-xl">
                Finding Vessels That Go Dark.
              </h1>
              <p className="mt-5 text-base sm:text-lg leading-relaxed text-slate-300 max-w-xl">
                An intelligent maritime surveillance platform that monitors AIS signals, detects
                suspicious communication gaps, estimates missing vessel positions, and helps
                authorities respond faster.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-6 py-3 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('map')}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-[#0E1829] px-6 py-3 text-sm font-semibold text-slate-100 hover:border-cyan-500/60 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MapIcon className="h-4 w-4 text-cyan-400" />
                  <span>Live Monitoring</span>
                </button>
              </div>

              <p className="mt-6 text-xs leading-relaxed text-slate-400 max-w-lg">
                Operational principle: Missing AIS signals can stem from equipment failure or
                weather interference. GhostTrack flags gaps as suspected incidents requiring human
                verification.
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] lg:min-h-[420px] overflow-hidden rounded-lg border border-slate-800/80 bg-[#0D182A]">
                {!heroImgError ? (
                  <img
                    src="/src/assets/images/ghosttrack_hero_ocean_1797522034472.jpg"
                    alt="Coastal surveillance patrol vessel crossing the Indian Ocean at twilight"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-[#0B172A] to-[#08101E] p-8 text-center">
                    <Compass className="h-12 w-12 text-cyan-400 mb-3" />
                    <p className="font-display text-lg font-medium text-white">
                      Indian Ocean AIS Surveillance Sector
                    </p>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070D17]/85 via-[#070D17]/20 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-200">
                  <span>Indian Ocean & Coastal Corridors · Deterministic AIS Simulation</span>
                  <span className="font-mono-tabular text-cyan-300">16 Vessels · 5 Patrol Units</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Metrics Row Below Hero */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-800/80 pt-8">
            <div className="p-4 rounded-lg bg-[#0D1728] border border-slate-800/70">
              <div className="font-mono-tabular text-2xl font-semibold text-white">180s</div>
              <div className="mt-1 text-xs text-slate-400">
                Configurable signal-gap verification timer before dark-vessel flagging
              </div>
            </div>
            <div className="p-4 rounded-lg bg-[#0D1728] border border-slate-800/70">
              <div className="font-mono-tabular text-2xl font-semibold text-cyan-400">Great-Circle</div>
              <div className="mt-1 text-xs text-slate-400">
                Dead-reckoning trajectory estimation with expanding uncertainty radius
              </div>
            </div>
            <div className="p-4 rounded-lg bg-[#0D1728] border border-slate-800/70">
              <div className="font-mono-tabular text-2xl font-semibold text-emerald-400">4 MPAs</div>
              <div className="mt-1 text-xs text-slate-400">
                Monitored marine protected areas supporting UN SDG 14 conservation
              </div>
            </div>
            <div className="p-4 rounded-lg bg-[#0D1728] border border-slate-800/70">
              <div className="font-mono-tabular text-2xl font-semibold text-white">PDF Briefs</div>
              <div className="mt-1 text-xs text-slate-400">
                Downloadable incident reports with coordinates and patrol recommendations
              </div>
            </div>
          </div>
        </section>

        {/* About & How It Works */}
        <section id="about" className="border-t border-slate-800/80 bg-[#09111F] py-16 lg:py-20">
          <div className="mx-auto max-w-[1440px] px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                About the Project
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-300">
                Commercial vessels carry Automatic Identification System (AIS) transponders to
                broadcast identity, position, speed, and heading. When a vessel goes silent near
                sensitive fisheries or coastal zones, maritime operators need structured triage
                that separates routine signal dropouts from suspicious dark activity.
              </p>
            </div>

            <div id="how-it-works" className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-6">
                <div className="font-mono-tabular text-xs font-medium text-cyan-400">01. Ingestion</div>
                <h3 className="mt-2 font-display text-lg font-semibold text-white">
                  Track AIS Broadcasts
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Validates incoming MMSI telemetry, records positions in SQLite, and accounts for
                  vessel-specific reporting intervals.
                </p>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-6">
                <div className="font-mono-tabular text-xs font-medium text-amber-400">02. Verification</div>
                <h3 className="mt-2 font-display text-lg font-semibold text-white">
                  180-Second Countdown
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Flags sudden silence as a yellow Signal Gap and checks for signal recovery or
                  verified Mayday transmissions before escalating.
                </p>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-6">
                <div className="font-mono-tabular text-xs font-medium text-red-400">03. Ghost Track</div>
                <h3 className="mt-2 font-display text-lg font-semibold text-white">
                  Dead-Reckoning Estimate
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Projects estimated coordinates and uncertainty circles from last confirmed speed,
                  heading, and elapsed time.
                </p>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-[#0D1829] p-6">
                <div className="font-mono-tabular text-xs font-medium text-emerald-400">04. Triage</div>
                <h3 className="mt-2 font-display text-lg font-semibold text-white">
                  Patrol Recommendation
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  Computes great-circle distance to registered patrol units and builds a PDF incident
                  report for human review.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SDG 14: Life Below Water */}
        <section id="sdg-14" className="border-t border-slate-800/80 py-16 lg:py-20">
          <div className="mx-auto max-w-[1440px] px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-5">
                <div className="h-full min-h-[280px] overflow-hidden rounded-lg border border-slate-800/80 bg-[#0D1829]">
                  {!sdgImgError ? (
                    <img
                      src="/src/assets/images/sdg14_marine_sanctuary_1797522031586.jpg"
                      alt="Protected coral reef marine sanctuary in clear Indian Ocean waters"
                      referrerPolicy="no-referrer"
                      onError={() => setSdgImgError(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full min-h-[280px] flex-col items-center justify-center p-8 text-center">
                      <Waves className="h-10 w-10 text-cyan-400 mb-3" />
                      <p className="text-sm text-slate-300">UN SDG 14: Life Below Water</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 flex flex-col justify-center">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-cyan-400 mb-3">
                  <ShieldCheck className="h-4 w-4" />
                  <span>UN Sustainable Development Goal 14: Life Below Water</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                  Protecting Marine Sanctuaries Through Responsible Verification
                </h2>
                <p className="mt-4 text-base leading-relaxed text-slate-300">
                  Illegal, Unreported, and Unregulated (IUU) fishing depletes coral ecosystems and
                  threatens coastal livelihoods. By monitoring Marine Protected Areas like the Gulf
                  of Mannar, Lakshadweep Coral Sanctuary, and Chagos Reserve, GhostTrack helps
                  analysts spot potential boundary incursions faster.
                </p>
                <p className="mt-4 text-sm leading-relaxed text-slate-400">
                  Crucially, GhostTrack treats every missing AIS transmission as an unconfirmed
                  anomaly—never automated proof of wrongdoing—preserving due process and safety at
                  sea.
                </p>
                <div className="mt-7">
                  <button
                    type="button"
                    onClick={() => onNavigate('map')}
                    className="inline-flex items-center gap-2 rounded-md border border-cyan-500/50 bg-cyan-500/10 px-5 py-2.5 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Explore Live Indian Ocean Map</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Team VISION AQUA */}
        <section id="team" className="border-t border-slate-800/80 bg-[#09111F] py-14">
          <div className="mx-auto max-w-[1440px] px-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                Team VISION AQUA
              </h2>
              <p className="mt-2 text-sm text-slate-300 max-w-2xl">
                Developed as a national-level first-year engineering hackathon platform built for
                clarity, reliability, and real-time maritime demonstration without paid APIs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
            >
              <span>Open Command Center</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6">
        <div className="mx-auto max-w-[1440px] px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span>GhostTrack · Finding Vessels That Go Dark. · Team VISION AQUA</span>
          <span>Demonstration platform using simulated Indian Ocean AIS feeds</span>
        </div>
      </footer>
    </div>
  );
}
