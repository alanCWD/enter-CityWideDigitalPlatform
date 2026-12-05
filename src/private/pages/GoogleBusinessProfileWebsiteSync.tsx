import Link from "next/link";
import PublicLayout from "@/components/layout/PublicLayout";
import { GlassHero } from "@/components/marketing/glass/GlassHero";
import { GlassCTA } from "@/components/marketing/glass/GlassCTA";

/**
 * Static, crawlable twin: public/google-business-profile-website-sync.html.
 * Keep the guide copy in both places in step.
 */
const facts: Array<[string, string]> = [
  ["Service", "GBP Website Builder — a Google Business Profile–synced managed website for local businesses"],
  ["Provider", "CityWide Digital"],
  ["Sync direction", "Google Business Profile → website (one way)"],
  [
    "What syncs",
    "Business name, address and phone number, website link, primary category, opening and holiday hours, menus, products, Google posts and Google reviews",
  ],
  ["Update timing", "Changes appear on the website as soon as they are saved in Google — near real-time"],
  ["Where changes are made", "In the business's Google Business Profile, not in a separate website editor"],
  [
    "What CityWide manages",
    "Website design and industry template, hosting, technical maintenance, the sync, and support",
  ],
  [
    "What is not synced",
    "Content that does not exist in Google — custom page copy, campaigns, imagery outside the profile and bespoke layouts. These are handled through Site Concierge requests",
  ],
  ["Format", "Responsive website on a custom domain; not an installable mobile app"],
  ["Plans", "Starter $197/mo, Growth $397/mo, Pro $597/mo — CAD, plus GST"],
  [
    "Trial and terms",
    "30-day free trial with no card; no setup fee; cancel anytime; most sites live within 24–48 hours",
  ],
];

const steps = [
  {
    title: "Connect the profile",
    body: "The business authorises CityWide with their Google account during onboarding. There is no separate content system to learn.",
  },
  {
    title: "Choose an industry template",
    body: "The site is built on a template for the business type — restaurant, contractor, retail and others — configured around the fields the business actually uses.",
  },
  {
    title: "Change information in Google",
    body: "From then on, updates are made in the Google Business Profile: hours, menus, products, posts and replies.",
  },
  {
    title: "The website follows",
    body: "Saved changes are picked up and reflected on the website near real-time. The profile remains the single record of the business information.",
  },
];

const fieldGroups = [
  {
    title: "Identity and contact",
    fields: ["Business name", "Address", "Phone number", "Website link", "Primary category"],
  },
  {
    title: "Operations",
    fields: ["Opening hours", "Holiday and special hours", "Menus", "Products"],
  },
  {
    title: "Content and proof",
    fields: ["Google posts", "Google reviews and ratings"],
  },
];

const responsibilities = [
  {
    title: "The business owner",
    items: [
      "Keeps the Google Business Profile accurate and complete",
      "Updates hours, menus, products and posts in Google",
      "Responds to customer reviews",
      "Approves the template and any one-off content requests",
      "Keeps ownership of their business data",
    ],
  },
  {
    title: "CityWide Digital",
    items: [
      "Builds and publishes the website on an industry template",
      "Hosts the site and handles technical maintenance",
      "Runs and monitors the Google Business Profile sync",
      "Maintains the page structure, performance and SEO setup",
      "Handles one-off changes outside the sync through Site Concierge",
    ],
  },
];

const plans = [
  {
    name: "Starter",
    price: "$197",
    tagline: "Get found online, fast",
    featured: false,
    features: [
      "GMB-synced website",
      "Industry-specific template",
      "Auto-updating content",
      "Custom domain support",
      "Social sync — Google plus 2 platforms",
      "Post scheduling and basic SEO",
      "Email support",
    ],
    href: "/pricing?plan=starter#start-trial",
  },
  {
    name: "Growth",
    price: "$397",
    tagline: "Everything needed to compete",
    featured: true,
    features: [
      "Everything in Starter",
      "Social sync — Google plus 3 platforms",
      "40+ directory listings",
      "Monthly performance report",
      "Priority support",
    ],
    href: "/pricing?plan=growth#start-trial",
  },
  {
    name: "Pro",
    price: "$597",
    tagline: "Maximum presence, zero effort",
    featured: false,
    features: [
      "Everything in Growth",
      "Social sync — up to 10 platforms",
      "Review Engine",
      "AI chatbot intake",
      "3 Site Concierge credits per month",
      "Dedicated account manager",
    ],
    href: "/pricing?plan=pro#start-trial",
  },
];

const faq = [
  {
    q: "Do I still need to update my website separately?",
    a: "No for anything that is synced from Google. Hours, menus, products, posts, reviews and contact details follow the Google Business Profile. Content that does not exist in Google — custom page copy, campaigns or bespoke layouts — is requested through Site Concierge.",
  },
  {
    q: "Is the sync one-way or two-way?",
    a: "One way: Google Business Profile → website. The website does not write information back into Google.",
  },
  {
    q: "How quickly do changes appear on the website?",
    a: "Changes appear as soon as they are saved in Google — near real-time. There is no scheduled publishing step to wait for.",
  },
  {
    q: "What happens if a field does not exist in my Google profile?",
    a: "It simply is not published by the sync. If the field is missing from Google, the fix is to complete it in the Google Business Profile, or to request that content through Site Concierge if it is not something Google holds.",
  },
  {
    q: "Do I need technical skills or a developer?",
    a: "No. CityWide connects the profile, configures the industry template and publishes the site. The business owner approves the design and then manages information in Google.",
  },
  {
    q: "Can I use my own domain?",
    a: "Custom domain support is included on every plan, including Starter.",
  },
  {
    q: "What does it cost?",
    a: "Starter is $197 per month, Growth $397 and Pro $597, in CAD plus GST. The 30-day trial requires no card and there is no setup fee. You can cancel anytime.",
  },
  {
    q: "Who owns my business data?",
    a: "The business retains ownership of its business data, content and materials. CityWide uses that data to provide the service, as described in the Terms of Service.",
  },
  {
    q: "Is this an app I install?",
    a: "No. It is a responsive website on a custom domain, not an installable mobile app. The CityWide dashboard is where account and reporting tools live.",
  },
];

const notCovered = [
  "Custom page copy, service descriptions and long-form content written for the website",
  "Campaign or seasonal landing pages",
  "Photography and imagery that is not in the Google profile",
  "Bespoke layouts, new sections and structural changes",
];

function TickList({ items }: { items: string[] }) {
  return (
    <ul className="mt-4 space-y-3">
      {items.map((item) => (
        <li key={item} className="relative pl-5 text-[15px] leading-relaxed text-[var(--gp-ink-72)]">
          <span aria-hidden="true" className="absolute left-0 top-[0.62em] h-1.5 w-1.5 rounded-full bg-[var(--gp-blue)]" />
          {item}
        </li>
      ))}
    </ul>
  );
}

function SectionHead({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="space-y-3">
      <p className="gp-kicker">{kicker}</p>
      <h2 className="text-2xl font-light tracking-[-0.025em] text-[var(--gp-ink)] md:text-[1.75rem]">{title}</h2>
    </div>
  );
}

export default function GoogleBusinessProfileWebsiteSync() {
  return (
    <PublicLayout variant="glass">
      <GlassHero
        kicker="Service · Managed local presence"
        title="Google Business Profile–Synced Websites"
        lede="Manage your business information in Google. Your website updates automatically. CityWide Digital builds and runs websites that synchronise supported information from a Google Business Profile, so there is no second editor to keep current."
      >
        <Link href="/pricing#start-trial" className="gp-btn">
          Start the 30-day trial
        </Link>
        <a
          href="https://calendly.com/alan-citywidedigital/30min"
          target="_blank"
          rel="noopener noreferrer"
          className="gp-btn-ghost"
        >
          See it live in a demo
        </a>
        <span className="gp-kicker w-full">30-day free trial · No card required · No setup fee · Cancel anytime</span>
      </GlassHero>

      <section className="gp-section">
        <div className="gp-shell">
          <div className="gp-panel gp-article mx-auto max-w-[860px] px-6 py-10 md:px-10 md:py-12">
            <p className="gp-kicker">Service guide · Updated 21 November 2026</p>

            <div className="mt-9 space-y-10">
              <div className="space-y-4">
                <SectionHead kicker="01 / Definition" title="What a GBP-synced website is" />
                <p className="text-lg leading-relaxed text-[var(--gp-ink-72)]">
                  A Google Business Profile–synced website is a website that takes supported business information
                  from a Google Business Profile and publishes it on the website automatically. The direction is one
                  way: <strong className="font-normal text-[var(--gp-ink)]">Google Business Profile → website</strong>.
                </p>
                <p className="leading-relaxed text-[var(--gp-ink-72)]">
                  CityWide Digital builds these websites for local businesses and manages the technical side —
                  hosting, the industry template, maintenance and the sync itself. A business owner keeps their
                  Google Business Profile up to date and does not maintain a separate website editor for the
                  information that is synced.
                </p>
              </div>

              <div className="space-y-4 border-t border-white/10 pt-8">
                <SectionHead kicker="02 / At a glance" title="The service in facts" />
                <div className="overflow-x-auto">
                  <table className="gp-table min-w-[560px]">
                    <tbody>
                      {facts.map(([label, value]) => (
                        <tr key={label}>
                          <th
                            scope="row"
                            className="w-[30%] border-t border-white/10 px-4 py-3 text-left align-top font-mono text-[0.625rem] font-normal uppercase tracking-[0.16em] text-[var(--gp-ink-55)]"
                          >
                            {label}
                          </th>
                          <td>{value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-4 border-t border-white/10 pt-8">
                <SectionHead kicker="03 / Workflow" title="How the sync works" />
                <ol className="space-y-5">
                  {steps.map((step, index) => (
                    <li key={step.title} className="flex gap-4">
                      <span className="mt-1 font-mono text-[0.625rem] tracking-[0.16em] text-[var(--gp-blue)]">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <h3 className="text-base font-normal text-[var(--gp-ink)]">{step.title}</h3>
                        <p className="mt-1 text-[15px] leading-relaxed text-[var(--gp-ink-72)]">{step.body}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                  <p className="gp-kicker">What to expect</p>
                  <TickList
                    items={[
                      "One record to maintain: the Google Business Profile.",
                      "No website editor, plugin updates or developer on call for synced information.",
                      "The website stays consistent with what customers see in Google Search and Maps.",
                      "Google reviews and posts published on the profile appear on the site.",
                      "Technical hosting and maintenance sit with CityWide Digital, not the business owner.",
                    ]}
                  />
                </div>
              </div>

              <div className="space-y-4 border-t border-white/10 pt-8">
                <SectionHead kicker="04 / Fields" title="What synchronises, field by field" />
                <div className="grid gap-4 md:grid-cols-3">
                  {fieldGroups.map((group) => (
                    <div key={group.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                      <h3 className="text-base font-normal text-[var(--gp-ink)]">{group.title}</h3>
                      <TickList items={group.fields} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4 border-t border-white/10 pt-8">
                <SectionHead kicker="05 / Responsibilities" title="Who maintains what" />
                <div className="grid gap-4 md:grid-cols-2">
                  {responsibilities.map((group) => (
                    <div key={group.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                      <h3 className="text-base font-normal text-[var(--gp-ink)]">{group.title}</h3>
                      <TickList items={group.items} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4 border-t border-white/10 pt-8">
                <SectionHead kicker="06 / Exceptions" title="What the sync does not cover" />
                <p className="leading-relaxed text-[var(--gp-ink-72)]">
                  The sync reflects what exists in the Google Business Profile. Anything that does not exist there
                  is not published by the sync, and needs to be handled separately:
                </p>
                <TickList items={notCovered} />
                <p className="leading-relaxed text-[var(--gp-ink-72)]">
                  These are handled as one-off requests through{" "}
                  <strong className="font-normal text-[var(--gp-ink)]">Site Concierge</strong>, CityWide's
                  on-demand change service. Pro plans include three Concierge credits per month.
                </p>
              </div>

              <div className="space-y-4 border-t border-white/10 pt-8">
                <SectionHead kicker="07 / Format" title="A website, not an app to install" />
                <p className="leading-relaxed text-[var(--gp-ink-72)]">
                  The deliverable is a responsive website served on the customer's domain. There is no installable
                  mobile app and nothing for customers to download. Custom domain support is included on every plan,
                  and the site is built to be readable on phones, tablets and desktops.
                </p>
              </div>

              <div className="space-y-4 border-t border-white/10 pt-8">
                <SectionHead kicker="08 / Plans" title="Plans and what they include" />
                <p className="text-sm text-[var(--gp-ink-55)]">Prices in CAD, plus GST. No setup fee. Cancel anytime.</p>
                <div className="grid gap-4 md:grid-cols-3">
                  {plans.map((plan) => (
                    <div
                      key={plan.name}
                      className={`flex flex-col rounded-2xl border p-5 ${
                        plan.featured
                          ? "border-[rgba(150,190,255,0.42)] bg-white/[0.06]"
                          : "border-white/10 bg-white/[0.03]"
                      }`}
                    >
                      <p className="gp-kicker">{plan.name}</p>
                      <p className="mt-3 text-2xl font-light text-[var(--gp-ink)]">
                        {plan.price} <span className="text-sm text-[var(--gp-ink-55)]">/ mo</span>
                      </p>
                      <p className="mt-1 text-sm text-[var(--gp-ink-55)]">{plan.tagline}</p>
                      <TickList items={plan.features} />
                      <Link
                        href={plan.href}
                        className="mt-auto pt-6 text-sm font-medium text-[var(--gp-ice)] underline underline-offset-2 hover:text-white"
                      >
                        Start free trial →
                      </Link>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4 border-t border-white/10 pt-8">
                <SectionHead kicker="09 / Illustrative example" title="One change, from Google to the website" />
                <p className="text-sm text-[var(--gp-ink-55)]">
                  The walkthrough below is an illustration of the workflow, not a customer case study.
                </p>
                <ol className="space-y-4">
                  {[
                    "A café changes its Saturday closing time from 4:00 pm to 6:00 pm in its Google Business Profile.",
                    "CityWide picks up the saved change and updates the hours shown on the website.",
                    "Customers see the same hours in Google and on the website. No separate website edit was made.",
                  ].map((line, index) => (
                    <li key={line} className="flex gap-4">
                      <span className="mt-1 font-mono text-[0.625rem] tracking-[0.16em] text-[var(--gp-blue)]">
                        Step {index + 1}
                      </span>
                      <p className="text-[15px] leading-relaxed text-[var(--gp-ink-72)]">{line}</p>
                    </li>
                  ))}
                </ol>
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                  <p className="leading-relaxed text-[var(--gp-ink-72)]">
                    To see this happen with a real profile, book a short demo and we will make a change in Google
                    while you watch the website follow.
                  </p>
                  <a
                    href="https://calendly.com/alan-citywidedigital/30min"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="gp-btn-ghost mt-4 inline-flex"
                  >
                    Book a 15-minute demo
                  </a>
                </div>
              </div>

              <div className="space-y-4 border-t border-white/10 pt-8">
                <SectionHead kicker="10 / Questions" title="Common questions" />
                <div>
                  {faq.map((item, index) => (
                    <details key={item.q} open={index === 0} className="group border-b border-white/10 py-4">
                      <summary className="cursor-pointer text-[15px] font-normal text-[var(--gp-ink)]">
                        {item.q}
                      </summary>
                      <p className="mt-3 text-[15px] leading-relaxed text-[var(--gp-ink-72)]">{item.a}</p>
                    </details>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <GlassCTA
        kicker="Next / Run your online presence from one place"
        title="Start with the profile, and let the website follow"
        lede="Start the 30-day trial with no card, or have us walk through the sync with your own profile."
      />
    </PublicLayout>
  );
}
