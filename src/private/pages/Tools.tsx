import {
  ArrowUpRight,
  Check,
  Globe,
  LockKeyhole,
  MapPin,
  QrCode,
  ScanSearch,
  Search,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import PublicLayout from "@/components/layout/PublicLayout";
import { GlassHero } from "@/components/marketing/glass/GlassHero";
import { GlassCTA } from "@/components/marketing/glass/GlassCTA";

/**
 * Free tools hub — lists the free tools CityWide Digital builds for small
 * businesses. Each tool keeps its own hostname and canonical URL; this page
 * describes the tools and links out rather than embedding them.
 */
type Tool = {
  number: string;
  category: string;
  title: string;
  tagline: string;
  description: string;
  facts: string[];
  href: string;
  action: string;
  panelTitle: string;
  areas: { label: string; detail: string }[];
  note?: string;
  icon: LucideIcon;
};

const TOOLS: Tool[] = [
  {
    number: "01",
    category: "Google profile",
    title: "Google Business Profile Analysis",
    tagline: "See your Google page as a customer.",
    description:
      "A 100-point public-data check of the listing customers actually see. Pick your business, confirm an email on the business domain, and get the score with the gaps to fix. One free check per business each month.",
    facts: [
      "100-point score",
      "Public listing only",
      "9-point local check",
      "Reviews sampled",
      "Report emailed",
      "Free · no login",
    ],
    href: "https://google-coach.citywidedigital.ca/page-check?utm_source=citywidedigital&utm_medium=tools&utm_campaign=free-tool-panel",
    action: "Check your business",
    panelTitle: "What it checks",
    areas: [
      { label: "Profile completeness", detail: "40 of the 100 points" },
      { label: "Reviews", detail: "30 points, from sampled public reviews" },
      { label: "Near-me visibility", detail: "30 points across 9 near-me samples" },
      { label: "Public listing only", detail: "Hours, photos, category and rating" },
      { label: "Sample area", detail: "3×3 points around the address" },
      { label: "Report", detail: "Emailed, public link kept 90 days" },
    ],
    note: "A public-data scorecard for the listing customers actually see. Not a ranking guarantee. Not affiliated with Google.",
    icon: MapPin,
  },
  {
    number: "02",
    category: "Domain health",
    title: "Domain DNS Health Checker",
    tagline: "See what your domain is really telling the internet.",
    description:
      "One free check of the records behind your website and email — delegation, delivery, sender authentication, certificate authority and DNSSEC — with the evidence and the fix, in plain language.",
    facts: ["19 checks", "2 resolvers compared", "No account", "Read-only"],
    href: "https://domain-dns-health-checker.citywidedigital.ca/",
    action: "Run a free check",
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
    number: "03",
    category: "SEO health",
    title: "SEO Health Check",
    tagline: "See what Google sees before your customers do.",
    description:
      "A free, read-only SEO check of your homepage — what search engines can read, what is blocking them, and the three changes worth making first. Every point shows the evidence.",
    facts: ["About 30 checks", "Coverage shown", "No account", "Read-only"],
    href: "https://seo-health.citywidedigital.ca/",
    action: "Run a free check",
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
  {
    number: "04",
    category: "Website security",
    title: "Website Security Check",
    tagline: "See what an attacker would see before they do.",
    description:
      "One free, read-only check of your homepage: the protections it sends, whether HTTPS is enforced, and the risky files it leaves exposed. Confirm you control the domain and every finding arrives with its evidence and the fix.",
    facts: ["Header, cookie and file checks", "Ownership required", "No account", "Read-only"],
    href: "https://website-security.citywidedigital.ca/?utm_source=citywidedigital&utm_medium=tools&utm_campaign=free-tool-panel",
    action: "Run a free check",
    panelTitle: "What it checks",
    areas: [
      { label: "Transport", detail: "HTTPS, HSTS and the HTTP→HTTPS redirect" },
      { label: "Security headers", detail: "CSP, framing, referrer and permissions" },
      { label: "Cookies", detail: "Secure, HttpOnly and SameSite flags" },
      { label: "Exposed files", detail: ".env, .git/HEAD and config, signature-confirmed" },
      { label: "Page hygiene", detail: "Mixed content, form posts and opener leaks" },
      { label: "Discovery", detail: "robots.txt, sitemap.xml and security.txt" },
    ],
    icon: ShieldCheck,
  },
  {
    number: "05",
    category: "Review cards",
    title: "QR Studio",
    tagline: "A review card people actually scan.",
    description:
      "Your business name, your review link and a QR code that goes straight there. Design the counter card or the wall screen, then take a print-ready file — no account, and nothing uploaded.",
    facts: ["Print-ready PDF", "1920 × 1080 screen", "Nothing uploaded", "No account"],
    href: "https://qr-studio.citywidedigital.ca/",
    action: "Design your card",
    panelTitle: "What it makes",
    areas: [
      { label: "Review QR", detail: "Google, Trustpilot or CityWide" },
      { label: "Counter card", detail: "A5 print PDF at 300 dpi" },
      { label: "Table tent", detail: "PNG for the table" },
      { label: "Wall screen", detail: "1920 × 1080 PNG" },
      { label: "Live preview", detail: "A real, scannable code" },
      { label: "Accent colours", detail: "Five card styles" },
    ],
    icon: QrCode,
  },
];

const STEPS = [
  {
    title: "Start with a business, a domain, a page or a link",
    body: "Your Google listing for the profile check, the domain for the DNS check, the homepage for the SEO check, or the review link for the card studio. Private and local addresses are refused.",
  },
  {
    title: "It runs from public data or in your browser",
    body: "The checks read public listing data, DNS and HTML; the card studio draws the QR and the card in your browser. No login, no provider connection and no writes.",
  },
  {
    title: "Leave with something usable",
    body: "A 100-point scorecard with the gaps to fix, a scored report with its evidence, or a print-ready card — in plain language, without an account.",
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
              {tool.action}
              <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
            </a>
            <span className="gp-kicker">No account required</span>
          </div>
          {tool.note ? (
            <p className="mt-4 max-w-md text-xs leading-relaxed text-[var(--gp-ink-55)]">{tool.note}</p>
          ) : null}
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
    <PublicLayout variant="glass">
      <GlassHero
        kicker="CityWide Digital · Free tools"
        starman
        title="Free tools for small businesses"
        lede="Free, practical tools CityWide Digital provides for local businesses: a public-data check of your Google listing, checks that show what the internet already says about you, and a studio that turns your review link into a scannable card. No account and no install."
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
              Check your Google page, run a check as a technician would, or make a card from your
              review link.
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
              Nothing on your site or Google listing is changed. The checks only read public records
              and public listing data, and the card studio keeps your details in the browser. The
              profile check emails its report only to the confirmed address on the business domain —
              fixes happen in your own accounts.{" "}
              <Link
                href="/contact"
                className="text-[var(--gp-ice)] underline underline-offset-4 transition-colors hover:text-[var(--gp-ink)]"
              >
                Talk to CityWide if you want a hand
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <GlassCTA />
    </PublicLayout>
  );
}
