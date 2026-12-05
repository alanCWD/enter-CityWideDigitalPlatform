import type { EventDefinition } from "@enter-pro/analytics-sdk";

type EventDefinitionsPayload =
  | EventDefinition[]
  | {
      definitions?: EventDefinition[];
      events?: EventDefinition[];
      data?: {
        definitions?: EventDefinition[];
        events?: EventDefinition[];
      };
    };

declare global {
  interface Window {
    __ENTER_ANALYTICS_DEFINITIONS__?: EventDefinition[];
    __ENTER_ANALYTICS_ENV__?: Record<string, string | undefined>;
  }
}

// Values come from the project `.env` (VITE_* names kept for platform
// compatibility) and are inlined at build time by enter/next.mjs.
function analyticsEnv(): Record<string, string | undefined> {
  return {
    VITE_ENTER_ANALYTICS_ENABLED: process.env.VITE_ENTER_ANALYTICS_ENABLED,
    VITE_ENTER_ANALYTICS_TOKEN: process.env.VITE_ENTER_ANALYTICS_TOKEN,
    VITE_ENTER_PROJECT_ID: process.env.VITE_ENTER_PROJECT_ID,
    VITE_ENTER_ANALYTICS_ENDPOINT: process.env.VITE_ENTER_ANALYTICS_ENDPOINT,
    VITE_ENTER_ANALYTICS_DEFINITIONS_ENDPOINT: process.env.VITE_ENTER_ANALYTICS_DEFINITIONS_ENDPOINT,
    VITE_ENTER_ANALYTICS_DEBUG: process.env.VITE_ENTER_ANALYTICS_DEBUG,
  };
}

function normalizeEventDefinitions(payload: EventDefinitionsPayload): EventDefinition[] {
  if (Array.isArray(payload)) {
    return payload;
  }

  return payload.definitions ?? payload.events ?? payload.data?.definitions ?? payload.data?.events ?? [];
}

async function loadEventDefinitions(): Promise<EventDefinition[]> {
  if (Array.isArray(window.__ENTER_ANALYTICS_DEFINITIONS__)) {
    return window.__ENTER_ANALYTICS_DEFINITIONS__;
  }

  const endpoint = process.env.VITE_ENTER_ANALYTICS_DEFINITIONS_ENDPOINT;
  if (!endpoint) {
    return [];
  }

  try {
    const response = await fetch(endpoint, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      return [];
    }

    return normalizeEventDefinitions((await response.json()) as EventDefinitionsPayload);
  } catch {
    return [];
  }
}

/** Browser-only; called once after hydration by <EnterAnalytics />. */
export async function bootstrapGeneratedSiteAnalytics(): Promise<void> {
  if (typeof window === "undefined") return;

  window.__ENTER_ANALYTICS_ENV__ = { ...analyticsEnv(), ...window.__ENTER_ANALYTICS_ENV__ };
  const { bootstrapEnterAnalytics, replaceEventDefinitions } = await import("@enter-pro/analytics-sdk");
  bootstrapEnterAnalytics();

  const definitions = await loadEventDefinitions();
  if (definitions.length > 0) {
    replaceEventDefinitions(definitions);
  }
}
