import { ArrowUpRight, Check, Globe, LockKeyhole, ScanSearch } from "lucide-react";
import { Link } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import { GlassHero } from "@/components/marketing/glass/GlassHero";
import { GlassCTA } from "@/components/marketing/glass/GlassCTA";

/**
 * Free tools hub — lists the free, read-only tools CityWide Digital builds for
 * small businesses. Each tool keeps its own hostname and canonical URL; this
 * page describes the tool and links out rather than embedding it.
 */
const TOOL_URL = "https://domain-dns-health-checker.citywidedigital.ca/";

const TOOL_FACTS = ["19 checks", "2 resolvers compared", "No account", "Read-only"];

const CHECK_AREAS = [
  { label: "Delegation", detail: "Nameservers and SOA" },
  { label: "Web address", detail: "Apex, IPv6 and www" },
  { label: "Mail routing", detail: "MX and the receiving inbox" },
  { label: "Sender authentication", detail: "SPF and DMARC policy" },
  { label: "Issuance guard", detail: "CAA records" },
  { label: "DNSSEC", detail: "Signed and validated" },
  { label: "Record TTLs", detail: "Caching and migrations" },
  { label: "Resolver agreement", detail: "Google and Cloudflare compared" },
];

const STEPS = [
  {
    title: "Enter the domain",
    body: "A bare name, a URL or the address on a business card. Everything except the domain is stripped before a query is sent.",
  },
  {
    title: "The public record is read",
    body: "Two independent public resolvers answer the queries directly from your browser. No login, no provider connection and no writes.",
  },
  {
    title: "Get the evidence and the fix",
    body: "A score with its coverage, the exact records observed, what is wrong, and what to change first — in plain language.",
  },
];

export default function Tools() {
  return (
    <Layout variant="glass">
      <GlassHero
        kicker="CityWide Digital · Free tools"
        title="Free tools for small businesses"
        lede="Practical, read-only checks CityWide Digital builds to help local businesses see what the internet already says about them. No account, no install, and nothing changed."
      />

      <section className="gp-section" aria-labelledby="free-tools-heading">
        <div className="gp-shell">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3 border-b border-white/10 pb-4">
            <h2 id="free-tools-heading" className="gp-display text-[clamp(1.5rem,3vw,2.1rem)]">
              Free tools
            </h2>
            <span className="gp-kicker">01 tool · Free to use</span>
          </div>

          <article className="gp-panel gp-panel--hover mt-6 overflow-hidden">
            <div className="grid gap-10 p-7 md:p-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14">
              <div>
                <div className="flex items-center gap-4">
                  <span className="gp-icon-tile flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.07]">
                    <ScanSearch
                      aria-hidden="true"
                      strokeWidth={1.5}
                      className="h-5 w-5 text-[var(--gp-ice)]"
                    />
                  </span>
                  <span className="gp-kicker">Tool 01 / Domain health</span>
                </div>

                <h3 className="gp-display mt-7 text-[clamp(1.7rem,3.2vw,2.5rem)]">
                  Domain DNS Health Checker
                </h3>
                <p className="mt-3 text-base font-light text-[var(--gp-ink)]">
                  See what your domain is really telling the internet.
                </p>
                <p className="gp-body mt-4 text-[15px]">
                  One free check of the records behind your website and email — delegation, delivery,
                  sender authentication, certificate authority and DNSSEC — with the evidence and the
                  fix, in plain language.
                </p>

                <ul className="mt-7 grid grid-cols-2 gap-3">
                  {TOOL_FACTS.map((fact) => (
                    <li
                      key={fact}
                      className="flex items-center gap-2 text-sm font-light text-[var(--gp-ink-72)]"
                    >
                      <Check
                        aria-hidden="true"
                        strokeWidth={2}
                        className="h-3.5 w-3.5 shrink-0 text-[var(--gp-ice)]"
                      />
                      {fact}
                    </li>
                  ))}
                </ul>

                <div className="mt-9 flex flex-wrap items-center gap-4">
                  <a
                    href={TOOL_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gp-btn"
                  >
                    Run a free check
                    <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </a>
                  <span className="gp-kicker">Opens in a new tab · No account</span>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 md:p-8">
                <p className="gp-kicker">What it reads</p>
                <ul className="mt-5 flex flex-col gap-3.5">
                  {CHECK_AREAS.map((area) => (
                    <li key={area.label} className="flex items-start gap-3">
                      <Globe
                        aria-hidden="true"
                        strokeWidth={1.5}
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gp-ink-38)]"
                      />
                      <span className="text-sm font-light leading-snug text-[var(--gp-ink)]">
                        {area.label}
                        <span className="block text-xs text-[var(--gp-ink-55)]">{area.detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section className="gp-section" aria-labelledby="how-it-works-heading">
        <div className="gp-shell">
          <div className="max-w-2xl">
            <p className="gp-kicker">How it works</p>
            <h2
              id="how-it-works-heading"
              className="gp-display mt-4 text-[clamp(1.6rem,3.4vw,2.6rem)]"
            >
              Three moves. No account, no waiting.
            </h2>
            <p className="gp-lede mt-5 text-base">
              The check is the same one a technician would run at a terminal, translated into what it
              means for the business.
            </p>
          </div>

          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="gp-panel gp-panel--soft p-7">
                <span className="gp-kicker">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="mt-5 text-lg font-light text-[var(--gp-ink)]">{step.title}</h3>
                <p className="gp-body mt-3 text-sm">{step.body}</p>
              </li>
            ))}
          </ol>

          <div className="mt-10 flex max-w-3xl items-start gap-3">
            <LockKeyhole
              aria-hidden="true"
              strokeWidth={1.5}
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gp-ink-38)]"
            />
            <p className="gp-body text-sm">
              Nothing is changed. The check is an assessment — fixes happen in your own registrar, DNS
              host or mail provider.{" "}
              <Link
                to="/contact"
                className="text-[var(--gp-ice)] underline underline-offset-4 transition-colors hover:text-[var(--gp-ink)]"
              >
                Talk to CityWide about what it finds
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <GlassCTA />
    </Layout>
  );
}
