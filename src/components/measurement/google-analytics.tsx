import installation from "../../../enter.ga4.json";
import { readGA4Config } from "../../lib/measurement/config";
import type { AnalyticsConsentSource } from "../../lib/measurement/consent";
import type { GoogleTagOwner } from "../../lib/measurement/google-tag";
import { GoogleAnalyticsLoader } from "./google-analytics-loader";

export function GoogleAnalytics(props: { lang?: string; consent?: AnalyticsConsentSource; googleTag?: GoogleTagOwner; nonce?: string }) {
  return readGA4Config(installation) ? <GoogleAnalyticsLoader {...props} /> : null;
}
