import { ArrowUpRight } from "lucide-react";
import PublicLayout from "@/components/layout/PublicLayout";
import { GlassHero } from "@/components/marketing/glass/GlassHero";
import EwireflyEmbeds from "@/components/newsroom/EwireflyEmbeds";

const NEWSROOM_URL = "https://news.citywidedigital.ca/";

export default function Newsroom() {
  return (
    <PublicLayout variant="glass">
      <GlassHero
        kicker="Latest news · Announcements · Press coverage"
        title="CityWide Digital Newsroom"
        lede="Product announcements, company updates and media coverage from CityWide Digital, pulled live from our newsroom."
      >
        <a
          href={NEWSROOM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="gp-btn"
        >
          Visit the newsroom
          <ArrowUpRight aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
        </a>
        <span className="gp-kicker">news.citywidedigital.ca</span>
      </GlassHero>

      <section className="gp-section" aria-label="Latest news and coverage">
        <div className="gp-shell">
          <div className="mx-auto max-w-3xl space-y-6">
            <EwireflyEmbeds />
            <p className="gp-body text-sm">
              For the full archive, press kit and email updates, visit the{" "}
              <a
                href={NEWSROOM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--gp-ice)] underline decoration-white/25 underline-offset-4 transition-colors hover:text-white hover:decoration-white/60"
              >
                CityWide Digital Newsroom
              </a>
              .
            </p>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
