import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import { GlassHero } from "@/components/marketing/glass/GlassHero";
import { GlassCTA } from "@/components/marketing/glass/GlassCTA";

/**
 * Static, crawlable twin: public/google-business-profile-content.html.
 * Keep the guide copy in both places in step.
 */
const capabilities = [
  {
    title: "1. Location information",
    body: "You can edit your location details — business name, address, phone number, opening hours and the other fields Google uses to describe the business. This is the core of the sync: update an address, a phone number or a holiday closure in Google or in CityWide, and the website built from that profile follows, while your directory listings keep the same record.",
    note: "Google still decides what is displayed publicly and when an edit takes effect, so the profile is your record, not direct control over every surface.",
  },
  {
    title: "2. Photos and video",
    body: "You can upload photos and video to the profile, and retrieve the photos customers have added. Current images of dishes, workmanship, the shopfront or the team give customers a reason to choose you, and in CityWide they can carry through to the website rather than sitting only on Google Maps.",
  },
  {
    title: "3. Reviews",
    body: "You can read reviews, reply to them, and receive notifications when new ones arrive. CityWide surfaces reviews in your dashboard and embeds them on your website, so the social proof you have earned supports trust on your own site as well as in Google Search and Maps.",
  },
  {
    title: "4. Posts",
    body: "You can create and update three kinds of Google post: Event, Call to Action and Offer. Events carry dates, offers carry promotions, and calls to action point customers to a next step. The same post can be syndicated to your connected social channels from the same dashboard, so one update reaches more than one place.",
    note: "Product posts are the exception: they cannot be created through the integration, so that post type has to be published directly in Google.",
  },
  {
    title: "5. Food menus",
    body: "You can retrieve and update menus, including sections, items, prices and photos. A menu that lives in Google can be brought into the website, so a price change or a new special does not need to be typed in twice — and customers do not see one menu on Google and an older one on your site.",
  },
  {
    title: "6. Services",
    body: "You can retrieve and update your service lists. For contractors, trades, clinics and professional services, that keeps the work you offer identical on Google, on your website and in your directory listings, which is exactly what customers and search engines need in order to understand the business.",
  },
  {
    title: "7. Q&A (discontinued)",
    body: "Google's My Business Q&A API was discontinued on 3 November 2025, so CityWide can no longer retrieve customer questions or post answers through the integration. Q&A is therefore not part of what the platform manages today, and any questions or answers still showing on a profile sit outside the sync.",
  },
];

const atAGlance = [
  ["Location information", "Edit business details, including name, address, phone and hours", "Google controls what appears publicly"],
  ["Photos and video", "Upload photos and video; retrieve customer photos", "—"],
  ["Reviews", "Read and reply to reviews; notifications for new reviews", "—"],
  ["Posts", "Create and update Event, Call to Action and Offer posts", "Product posts cannot be created through the integration"],
  ["Food menus", "Retrieve and update menus, sections, items, prices and photos", "—"],
  ["Services", "Retrieve and update service lists", "—"],
  ["Q&A", "Not available through the integration", "Google discontinued the Q&A API on 3 November 2025"],
];

const related = [
  {
    label: "Google Business Profile as your source of truth",
    to: "/gbp-source-of-truth",
    description: "Why the profile should be the master record for the whole online presence.",
  },
  {
    label: "Google Business Profile as your most important local listing",
    to: "/gbp-local-listing",
    description: "Why Google Business Profile drives Search, Maps and the Local Pack.",
  },
  {
    label: "Do Google posts and social media help SEO?",
    to: "/google-posts-and-local-seo",
    description: "What each channel contributes to local search visibility.",
  },
];

export default function GoogleBusinessProfileContent() {
  return (
    <Layout variant="glass">
      <GlassHero
        kicker="Guide · Google Business Profile"
        title="What CityWide Digital Can Manage on Your Google Business Profile"
        lede="Your Google Business Profile holds more than a name and opening hours. Here is what CityWide can manage, what Google has changed, and what happens when you update your profile."
      />

      <section className="gp-section">
        <div className="gp-shell">
          <div className="gp-panel gp-article mx-auto max-w-[820px] px-6 py-10 md:px-10 md:py-12">
            <Link
              to="/about#faq"
              className="mb-10 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground group"
            >
              <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
              Back to FAQ
            </Link>

            <p className="gp-kicker">Guide · Reviewed 1 December 2026</p>

            <div className="mt-8 space-y-10">
              <p className="text-lg leading-relaxed text-muted-foreground">
                Google Business Profile is the most complete, Google-verified record of a local business. Alongside
                location details it can hold photos and video, reviews, posts, menus, services and Q&amp;A — though
                the Q&amp;A API was discontinued on 3 November 2025. CityWide connects to that content so it can be
                managed from one place, imported into your website, and pushed out to your other channels when it
                changes. This guide covers each content type, what you can do with it, and the two limits that apply
                today.
              </p>

              {capabilities.map((section) => (
                <div key={section.title} className="space-y-4 border-t border-border pt-6">
                  <h2 className="text-2xl font-bold text-foreground">{section.title}</h2>
                  <p className="leading-relaxed text-muted-foreground">{section.body}</p>
                  {section.note ? (
                    <p className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-relaxed text-muted-foreground">
                      {section.note}
                    </p>
                  ) : null}
                </div>
              ))}

              <div className="space-y-4 border-t border-border pt-6">
                <h2 className="text-2xl font-bold text-foreground">8. At a glance</h2>
                <p className="leading-relaxed text-muted-foreground">
                  Everything above in one place, including the points to keep in mind before promising a customer
                  something the integration does not do.
                </p>
                <div className="overflow-x-auto">
                  <table className="gp-table">
                    <thead>
                      <tr>
                        <th scope="col">Content</th>
                        <th scope="col">What you can do</th>
                        <th scope="col">Keep in mind</th>
                      </tr>
                    </thead>
                    <tbody>
                      {atAGlance.map(([content, can, limit]) => (
                        <tr key={content}>
                          <td className="font-medium text-foreground">{content}</td>
                          <td>{can}</td>
                          <td>{limit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-4 border-t border-border pt-6">
                <h2 className="text-2xl font-bold text-foreground">9. What this means in practice</h2>
                <p className="leading-relaxed text-muted-foreground">
                  The point of managing this content in one place is not that every field is identical on every
                  channel. It is that the work you already do on your profile goes further: a new set of photos appears
                  on the website, a menu change does not leave an old price behind, and a reply to a review supports
                  the same reputation a customer sees when they find you in Search or Maps.
                </p>
                <p className="leading-relaxed text-muted-foreground">
                  It also removes duplicate administration. Without a connection, the same hours, services, menu items
                  and photos have to be entered again on the website and in each directory. With one record feeding
                  the others, the details stay consistent because nobody has to remember to keep them consistent.
                </p>
              </div>

              <div className="space-y-4 border-t border-border pt-6">
                <h2 className="text-2xl font-bold text-foreground">10. What this guide does not claim</h2>
                <p className="leading-relaxed text-muted-foreground">
                  CityWide does not override what Google displays, and nothing here promises a ranking position.
                  Google controls its own surfaces, including when an edit appears and how a profile is ranked. Two
                  limits are specific to the integration:
                </p>
                <ul className="space-y-3 pl-1">
                  {[
                    "Product posts cannot be created through the integration — publish those in Google directly.",
                    "Q&A is no longer available: Google discontinued the My Business Q&A API on 3 November 2025.",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-3 leading-relaxed text-muted-foreground">
                      <span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p className="leading-relaxed text-muted-foreground">
                  There is also a practical precondition: content has to exist in Google, or be created through the
                  integration, before it can flow to the website. Custom page copy and campaign pages are separate
                  work, handled through Site Concierge rather than the sync.
                </p>
              </div>

              <div className="space-y-4 border-t border-border pt-6">
                <h2 className="text-2xl font-bold text-foreground">Related guides</h2>
                <ul className="space-y-3">
                  {related.map((item) => (
                    <li key={item.label}>
                      <Link
                        to={item.to}
                        className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2 transition-colors hover:text-primary/80"
                      >
                        {item.label}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
                    </li>
                  ))}
                  <li>
                    <a
                      href="/google-business-profile-website-sync.html"
                      className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2 transition-colors hover:text-primary/80"
                    >
                      Google Business Profile–synced websites
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      What syncs, how quickly, who maintains what, and what it costs.
                    </p>
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-[rgba(110,168,255,0.35)] bg-[rgba(110,168,255,0.08)] px-5 py-5">
                <p className="text-base font-medium leading-relaxed text-foreground">
                  The profile you already maintain stops being a dead end.
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Location details, media, reviews, posts, menus and services feed the website and your other channels
                  from one place — with the product-post limit and Google's discontinued Q&amp;A API stated plainly,
                  so nothing is promised that the integration cannot do.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <GlassCTA
        kicker="Next / Put the profile to work"
        title="Manage the profile once, publish everywhere"
        lede="Connect your Google Business Profile and CityWide keeps your website, listings and social channels aligned with it. 30-day free trial, no card required."
      />
    </Layout>
  );
}
