"use client";

import { useEffect } from "react";

const EMBED_SCRIPT_SRC = "https://app.ewirepress.com/embed.js";
const NEWSROOM_SLUG = "citywide-digital";
const EMBED_ACCENT = "#6ea8ff";
const EMBED_SCRIPT_SELECTOR = 'script[data-ewirepress-embed="true"]';

type EWireflyNamespace = { load: () => void };

function getEWirefly(): EWireflyNamespace | undefined {
  return (window as Window & { EWirefly?: EWireflyNamespace }).EWirefly;
}

/**
 * Renders the E-WIREPRESS newsroom and featured-coverage widgets.
 *
 * The provider's script scans the page once when it loads. This effect loads
 * it once per browser tab and runs the scan again after the component mounts,
 * so the widgets also appear after a client-side navigation back to the page.
 */
export default function EwireflyEmbeds() {
  useEffect(() => {
    let active = true;
    const scan = () => {
      if (active) getEWirefly()?.load();
    };

    const existing = document.querySelector<HTMLScriptElement>(EMBED_SCRIPT_SELECTOR);
    if (getEWirefly()) {
      scan();
    } else if (existing) {
      existing.addEventListener("load", scan);
      existing.addEventListener("error", scan);
    } else {
      const script = document.createElement("script");
      script.src = EMBED_SCRIPT_SRC;
      script.async = true;
      script.dataset.ewirepressEmbed = "true";
      script.addEventListener("load", scan, { once: true });
      script.addEventListener(
        "error",
        () => {
          // Drop a failed loader so a later visit can try again.
          script.remove();
        },
        { once: true },
      );
      document.body.appendChild(script);
    }

    return () => {
      active = false;
      existing?.removeEventListener("load", scan);
      existing?.removeEventListener("error", scan);
    };
  }, []);

  return (
    <>
      <div
        data-ewirefly-newsroom={NEWSROOM_SLUG}
        data-theme="dark"
        data-accent={EMBED_ACCENT}
      />
      <div
        data-ewirefly-coverage={NEWSROOM_SLUG}
        data-theme="dark"
        data-accent={EMBED_ACCENT}
      />
    </>
  );
}
