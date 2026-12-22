import PublicLayout from "@/components/layout/PublicLayout";
import { GlassHero } from "@/components/marketing/glass/GlassHero";
import SiteSearch from "@/components/search/SiteSearch";
import { publicMetadata } from "@/lib/public-metadata";

export const generateMetadata = () => publicMetadata("search", "src/app/(glass)/search/page.tsx");

export default function Page() {
  return (
    <PublicLayout variant="glass">
      <GlassHero
        kicker="CityWide Digital · Search"
        title="Search CityWide Digital"
        lede="Find guides, pages and tools across CityWide Digital."
      />

      <section className="gp-section">
        <div className="gp-shell">
          <SiteSearch />
        </div>
      </section>
    </PublicLayout>
  );
}
