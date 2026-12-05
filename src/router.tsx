import Home from "./pages/Home";
import InboxLanding from "./pages/InboxLanding";
import BusinessOnlineHealthCheckout from "./pages/BusinessOnlineHealthCheckout";
import Services from "./pages/Services";
import Pricing from "./pages/Pricing";
import About from "./pages/About";
import Guides from "./pages/Guides";
import Tools from "./pages/Tools";
import GoogleBusinessProfileWebsiteSync from "./pages/GoogleBusinessProfileWebsiteSync";
import Crew from "./pages/Crew";
import Contact from "./pages/Contact";
import NotFound from "./pages/NotFound";
import { Dashboard } from "./pages/dashboard/Dashboard";
import { Builder } from "./pages/dashboard/Builder";
import { GBPIntegration } from "./pages/dashboard/GBPIntegration";
import { GbpCallback } from "./pages/dashboard/GbpCallback";
import { RestaurantHub } from "./pages/dashboard/RestaurantHub";
import { Analytics } from "./pages/dashboard/Analytics";
import { Leads } from "./pages/dashboard/Leads";
import PortalLogin from "./pages/portal/Login";
import PortalSignup from "./pages/portal/Signup";
import PortalOverview from "./pages/portal/Overview";
import PortalGBP from "./pages/portal/PortalGBP";
import PortalSocial from "./pages/portal/PortalSocial";
import PortalCrm from "./pages/portal/PortalCrm";
import PortalCoach from "./pages/portal/PortalCoach";
import PortalAnalytics from "./pages/portal/PortalAnalytics";
import PortalConnect from "./pages/portal/PortalConnect";
import PortalVault from "./pages/portal/PortalVault";
import PortalHealth from "./pages/portal/PortalHealth";
import PortalOnlineHealth from "./pages/portal/PortalOnlineHealth";
import PortalListings from "./pages/portal/PortalListings";
import PortalReviews from "./pages/portal/PortalReviews";
import PortalSEO from "./pages/portal/PortalSEO";
import { AdminUsers } from "./pages/admin/AdminUsers";
import { CrmIndex } from "./pages/dashboard/crm/CrmIndex";
import { ClientsList } from "./pages/dashboard/crm/ClientsList";
import { ClientDetail } from "./pages/dashboard/crm/ClientDetail";
import { Catalog } from "./pages/dashboard/crm/Catalog";
import { AppsDirectory } from "./pages/dashboard/crm/AppsDirectory";
import { LaunchResult } from "./pages/dashboard/crm/LaunchResult";
import { InvoicesList } from "./pages/dashboard/crm/InvoicesList";
import { ApiAccess } from "./pages/dashboard/crm/ApiAccess";
import { StudioAccount } from "./pages/dashboard/studio/Account";
import { ContentStudio } from "./pages/dashboard/crm/ContentStudio";
import { ContentStudioCompanyPage } from "./pages/dashboard/crm/ContentStudioCompanyPage";
import { ContentStudioSettings } from "./pages/dashboard/crm/ContentStudioSettings";
import SocialProfiles from "./pages/dashboard/social/profiles";
import ContentCalendar from "./pages/dashboard/social/calendar";
import SocialInbox from "./pages/dashboard/social/inbox";
import { SmartCampaigns } from "./pages/dashboard/social/campaigns";
import BillingAffiliates from "./pages/dashboard/billing/affiliates";
import InboxPage from "./pages/dashboard/inbox/InboxPage";
import { RequirePortalAuth } from "./components/portal/RequirePortalAuth";
import GbpSourceOfTruth from "./pages/GbpSourceOfTruth";
import GbpLocalListing from "./pages/GbpLocalListing";
import GooglePostsAndLocalSeo from "./pages/GooglePostsAndLocalSeo";
import AiSearchLocalBusinesses from "./pages/AiSearchLocalBusinesses";
import GoogleWebsiteBestPractices from "./pages/GoogleWebsiteBestPractices";
import GoogleBusinessProfileContent from "./pages/GoogleBusinessProfileContent";
import { QboCallback } from "./pages/QboCallback";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import { ReviewRequestsDashboard } from "./pages/dashboard/ReviewRequests";
import { KimiConsole } from "./pages/dashboard/KimiConsole";
import PartnerChannels from "./pages/dashboard/partner-channels";
import { ReviewClickRedirect } from "./pages/ReviewClickRedirect";
import LinkedInCallback from "./pages/auth/linkedinCallback";
import MetaCallback from "./pages/auth/metaCallback";

/** Wrap an element so unauthenticated users are redirected to /portal/login */
function Auth({ children }: { children: React.ReactNode }) {
  return <RequirePortalAuth>{children}</RequirePortalAuth>;
}

export const routers = [
  {
    path: "/",
    name: "home",
    element: <Home />,
  },
  {
    path: "/inbox",
    name: "inbox-landing",
    element: <InboxLanding />,
  },
  {
    path: "/services",
    name: "services",
    element: <Services />,
  },
  {
    path: "/pricing",
    name: "pricing",
    element: <Pricing />,
  },
  {
    path: "/business-online-health/checkout",
    name: "business-online-health-checkout",
    element: <BusinessOnlineHealthCheckout />,
  },
  {
    path: "/about",
    name: "about",
    element: <About />,
  },
  // Unlisted while the page is being reviewed — no nav or footer links yet.
  {
    path: "/crew",
    name: "crew",
    element: <Crew />,
  },
  {
    path: "/contact",
    name: "contact",
    element: <Contact />,
  },
  {
    path: "/guides",
    name: "guides",
    element: <Guides />,
  },
  {
    path: "/tools",
    name: "tools",
    element: <Tools />,
  },
  {
    path: "/google-business-profile-website-sync",
    name: "google-business-profile-website-sync",
    element: <GoogleBusinessProfileWebsiteSync />,
  },
  {
    path: "/gbp-source-of-truth",
    name: "gbp-source-of-truth",
    element: <GbpSourceOfTruth />,
  },
  {
    path: "/gbp-local-listing",
    name: "gbp-local-listing",
    element: <GbpLocalListing />,
  },
  {
    path: "/google-posts-and-local-seo",
    name: "google-posts-and-local-seo",
    element: <GooglePostsAndLocalSeo />,
  },
  {
    path: "/ai-search-local-businesses",
    name: "ai-search-local-businesses",
    element: <AiSearchLocalBusinesses />,
  },
  {
    path: "/google-website-best-practices",
    name: "google-website-best-practices",
    element: <GoogleWebsiteBestPractices />,
  },
  {
    path: "/google-business-profile-content",
    name: "google-business-profile-content",
    element: <GoogleBusinessProfileContent />,
  },
  {
    path: "/privacy",
    name: "privacy-policy",
    element: <PrivacyPolicy />,
  },
  {
    path: "/terms",
    name: "terms-of-service",
    element: <TermsOfService />,
  },
  // Agency Command Center — Dashboard Routes (require authentication)
  {
    path: "/dashboard",
    name: "dashboard",
    element: <Auth><Dashboard /></Auth>,
  },
  {
    path: "/builder",
    name: "builder",
    element: <Auth><Builder /></Auth>,
  },
  {
    path: "/gbp",
    name: "gbp",
    element: <Auth><GBPIntegration /></Auth>,
  },
  {
    path: "/gbp/callback",
    name: "gbp-callback",
    element: <Auth><GbpCallback /></Auth>,
  },
  {
    path: "/qbo/callback",
    name: "qbo-callback",
    element: <QboCallback />,
  },
  // Public landing page for the click-tracking links in review-request emails.
  {
    path: "/r",
    name: "review-click",
    element: <ReviewClickRedirect />,
  },
  {
    path: "/auth/linkedin/callback",
    name: "linkedin-callback",
    element: <LinkedInCallback />,
  },
  {
    path: "/auth/meta/callback",
    name: "meta-callback",
    element: <MetaCallback />,
  },
  {
    path: "/restaurant",
    name: "restaurant",
    element: <Auth><RestaurantHub /></Auth>,
  },
  {
    path: "/analytics",
    name: "analytics",
    element: <Auth><Analytics /></Auth>,
  },
  {
    path: "/leads",
    name: "leads",
    element: <Auth><Leads /></Auth>,
  },
  // Client Portal — what the agency's clients see
  {
    path: "/portal/login",
    name: "portal-login",
    element: <PortalLogin />,
  },
  {
    path: "/portal/signup",
    name: "portal-signup",
    element: <PortalSignup />,
  },
  {
    path: "/portal/connect",
    name: "portal-connect",
    element: <PortalConnect />,
  },
  {
    path: "/portal",
    name: "portal-root",
    element: <PortalOverview />,
  },
  {
    path: "/portal/:clientId",
    name: "portal-overview",
    element: <PortalOverview />,
  },
  {
    path: "/portal/:clientId/gbp",
    name: "portal-gbp",
    element: <PortalGBP />,
  },
  {
    path: "/portal/:clientId/health",
    name: "portal-health",
    element: <PortalHealth />,
  },
  {
    path: "/portal/:clientId/online-health",
    name: "portal-online-health",
    element: <PortalOnlineHealth />,
  },
  {
    path: "/portal/:clientId/listings",
    name: "portal-listings",
    element: <PortalListings />,
  },
  {
    path: "/portal/:clientId/reviews",
    name: "portal-reviews",
    element: <PortalReviews />,
  },
  {
    path: "/portal/:clientId/seo",
    name: "portal-seo",
    element: <PortalSEO />,
  },
  {
    path: "/portal/:clientId/social",
    name: "portal-social",
    element: <PortalSocial />,
  },
  {
    path: "/portal/:clientId/coach",
    name: "portal-coach",
    element: <PortalCoach />,
  },
  {
    path: "/portal/:clientId/analytics",
    name: "portal-analytics",
    element: <PortalAnalytics />,
  },
  {
    path: "/portal/:clientId/vault",
    name: "portal-vault",
    element: <PortalVault />,
  },
  {
    path: "/portal/:clientId/crm",
    name: "portal-crm",
    element: <PortalCrm />,
  },
  // Admin (require authentication)
  {
    path: "/admin/users",
    name: "admin-users",
    element: <Auth><AdminUsers /></Auth>,
  },
  // CRM & Billing (require authentication)
  {
    path: "/dashboard/crm",
    name: "crm-index",
    element: <Auth><CrmIndex /></Auth>,
  },
  {
    path: "/dashboard/crm/clients",
    name: "crm-clients",
    element: <Auth><ClientsList /></Auth>,
  },
  {
    path: "/dashboard/crm/clients/:id",
    name: "crm-client-detail",
    element: <Auth><ClientDetail /></Auth>,
  },
  {
    path: "/dashboard/crm/apps",
    name: "crm-apps",
    element: <Auth><AppsDirectory /></Auth>,
  },
  {
    // Where Inbox Pro returns a refused handoff, e.g. ?code=409
    path: "/dashboard/crm/apps/launch",
    name: "crm-apps-launch-result",
    element: <Auth><LaunchResult /></Auth>,
  },
  {
    path: "/dashboard/crm/catalog",
    name: "crm-catalog",
    element: <Auth><Catalog /></Auth>,
  },
  {
    path: "/dashboard/crm/invoices",
    name: "crm-invoices",
    element: <Auth><InvoicesList /></Auth>,
  },
  {
    path: "/dashboard/crm/api",
    name: "crm-api",
    element: <Auth><ApiAccess /></Auth>,
  },
  {
    path: "/dashboard/studio/account",
    name: "studio-account",
    element: <Auth><StudioAccount /></Auth>,
  },
  {
    path: "/dashboard/crm/content",
    name: "crm-content",
    element: <Auth><ContentStudio /></Auth>,
  },
  {
    path: "/dashboard/crm/content/settings",
    name: "crm-content-settings",
    element: <Auth><ContentStudioSettings /></Auth>,
  },
  {
    path: "/dashboard/crm/content/:companyId",
    name: "crm-content-company",
    element: <Auth><ContentStudioCompanyPage /></Auth>,
  },
  {
    path: "/dashboard/social/profiles",
    name: "social-profiles",
    element: <Auth><SocialProfiles /></Auth>,
  },
  {
    path: "/dashboard/social/calendar",
    name: "social-calendar",
    element: <Auth><ContentCalendar /></Auth>,
  },
  {
    path: "/dashboard/social/inbox",
    name: "social-inbox",
    element: <Auth><SocialInbox /></Auth>,
  },
  {
    path: "/dashboard/social/campaigns",
    name: "social-campaigns",
    element: <Auth><SmartCampaigns /></Auth>,
  },
  {
    path: "/dashboard/billing/affiliates",
    name: "billing-affiliates",
    element: <Auth><BillingAffiliates /></Auth>,
  },
  {
    path: "/dashboard/inbox",
    name: "inbox",
    element: <Auth><InboxPage /></Auth>,
  },
  {
    path: "/dashboard/reviews",
    name: "review-requests",
    element: <Auth><ReviewRequestsDashboard /></Auth>,
  },
  {
    path: "/dashboard/kimi",
    name: "kimi-console",
    element: <Auth><KimiConsole /></Auth>,
  },
  // Client channel connect / reconnect for the agency publishing engine.
  // Served at /channels because the engine's revocation notices deep-link here.
  {
    path: "/channels",
    name: "partner-channels",
    element: <Auth><PartnerChannels /></Auth>,
  },
  /* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */
  {
    path: "*",
    name: "404",
    element: <NotFound />,
  },
];

declare global {
  interface Window {
    __routers__: typeof routers;
  }
}

window.__routers__ = routers;

declare global {
  interface Window {
    __routers__: typeof routers;
  }
}

window.__routers__ = routers;
