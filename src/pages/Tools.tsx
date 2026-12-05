import { ArrowUpRight, Check, Globe, LockKeyhole, ScanSearch, Search, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import { GlassHero } from "@/components/marketing/glass/GlassHero";
import { GlassCTA } from "@/components/marketing/glass/GlassCTA";

/**
 * Free tools hub — lists the free, read-only tools CityWide Digital builds for
 * small businesses. Each tool keeps its own hostname and canonical URL; this
 * page describes the tools and links out rather than embedding them.
 */
type Tool = {
  number: string;
  category: string;
  title: string;
  tagline: string;
  description: string;
  facts: string[];
  href: string;
  panelTitle: string;
  areas: { label: string; detail: string }[];
  icon: LucideIcon;
};

const TOOLS: Tool[] = [
  {
    number: "01",
    category: "Domain health",
    title: "Domain DNS Health Checker",
    tagline: "See what your domain is really telling the internet.",
    description:
      "One free check of the records behind your website and email — delegation, delivery, sender authentication, certificate authority and DNSSEC — with the evidence and the fix, in plain language.",
    facts: ["19 checks", "2 resolvers compared", "No account", "Read-only"],
    href: "https://domain-dns-health-checker.citywidedigital.ca/",
    panelTitle: "What it reads",
    areas: [
      { label: "Delegation", detail: "Nameservers and SOA" },
      { label: "Web address", detail: "Apex, IPv6 and www" },
      { label: "Mail routing", detail: "MX and the receiving inbox" },
      { label: "Sender authentication", detail: "SPF and DMARC policy" },
      { label: "Issuance guard", detail: "CAA records" },
      { label: "DNSSEC", detail: "Signed and validated" },
      { label: "Record TTLs", detail: "Caching and migrations" },
      { label: "Resolver agreement", detail: "Google and Cloudflare compared" },
    ],
    icon: ScanSearch,
  },
  {
    number: "02",
    category: "SEO health",
    title: "SEO Health Check",
    tagline: "See what Google sees before your customers do.",
    description:
      "A free, read-only SEO check of your homepage — what search engines can read, what is blocking them, and the three changes worth making first. Every point shows the evidence.",
    facts: ["About 30 checks", "Coverage shown", "No account", "Read-only"],
    href: "https://seo-health.citywidedigital.ca/",
    panelTitle: "What it checks",
    areas: [
      { label: "Indexability", detail: "Robots, canonical and sitemap" },
      { label: "Titles and content", detail: "Title, description and headings" },
      { label: "Links and images", detail: "Link count, alt text and anchors" },
      { label: "Structured data", detail: "JSON-LD present and valid" },
      { label: "Technology and mobile", detail: "Headers, viewport and page weight" },
      { label: "Performance", detail: "Lighthouse when Google answers" },
    ],
    icon: Search,
  },
];

const STEPS = [
  {
    title: "Enter the domain or page",
    body: "A domain for the DNS check, or a homepage address for the SEO check. Private and local addresses are refused.",
  },
  {
    title: "The public record is read",
    body: "DNS resolvers answer the record queries; the SEO check reads the public HTML, headers and files. No login, no provider connection and no writes.",
  },
  {
    title: "Get the evidence and the fix",
    body: "A score with its coverage, exactly what was observed, what is wrong, and what to change first — in plain language.",
  },
];

function ToolCard({ tool }: { tool: Tool }) {
  const Icon = tool.icon;

  return (
    <article className="gp-panel gp-panel--hover mt-6 overflow-hidden">
      <div className="grid gap-10 p-7 md:p-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14">
        <div>
          <div className="flex items-center gap-4">
            <span className="gp-icon-tile flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.07]">
              <Icon aria-hidden="true" strokeWidth={1.5} className="h-5 w-5 text-[var(--gp-ice)]" />
            </span>
            <span className="gp-kicker">
              Tool {tool.number} / {tool.category}
            </span>
          </div>

          <h3 className="gp-display mt-7 text-[clamp(1.7rem,3.2vw,2.5rem)]">{tool.title}</h3>
          <p className="mt-3 text-base font-light text-[var(--gp-ink)]">{tool.tagline}</p>
          <p className="gp-body mt-4 text-[15px]">{tool.description}</p>

          <ul className="mt-7 grid grid-cols-2 gap-3">
            {tool.facts.map((fact) => (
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
            <a href={tool.href} target="_blank" rel="noopener noreferrer" className="gp-btn">
              Run a free check
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
            </a>
            <span className="gp-kicker">No account required</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 md:p-8">
          <p className="gp-kicker">{tool.panelTitle}</p>
          <ul className="mt-5 flex flex-col gap-3.5">
            {tool.areas.map((area) => (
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
  );
}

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
            <span className="gp-kicker">
              {String(TOOLS.length).padStart(2, "0")} tools · Free to use
            </span>
          </div>

          {TOOLS.map((tool) => (
            <ToolCard key={tool.href} tool={tool} />
          ))}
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
              No account needed.
            </h2>
            <p className="gp-lede mt-5 text-base">
              Check your site as a technician would, and what it means for the business.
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
              Nothing is changed. These are assessments — fixes happen in your own accounts.{" "}
              <Link
                to="/contact"
                className="text-[var(--gp-ice)] underline underline-offset-4 transition-colors hover:text-[var(--gp-ink)]"
              >
                Talk to CityWide about what they find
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
