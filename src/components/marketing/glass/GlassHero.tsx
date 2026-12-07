import { ReactNode } from "react";
import { OrbitHeroScene } from "./OrbitHeroScene";

interface GlassHeroProps {
  kicker: string;
  title: ReactNode;
  lede?: ReactNode;
  /** Optional row of actions or chips rendered under the lede. */
  children?: ReactNode;
  align?: "left" | "center";
  /** Extra classes for the display heading size. */
  titleClassName?: string;
  /** Renders the live orbit scene behind the hero. */
  scene?: boolean;
  /** Renders the Starman / Earth photograph behind the hero. */
  starman?: boolean;
  /** Holds a short hero to the deeper scene framing used on the story page. */
  deepScene?: boolean;
}

export function GlassHero({
  kicker,
  title,
  lede,
  children,
  align = "left",
  titleClassName = "text-[clamp(2.2rem,5.4vw,4.2rem)]",
  scene = false,
  starman = false,
  deepScene = false,
}: GlassHeroProps) {
  const centered = align === "center";

  return (
    <header
      className={`gp-hero${scene ? " gp-hero--scene" : ""}${scene && deepScene ? " gp-hero--deep" : ""}${starman ? " gp-hero--starman" : ""}`}
    >
      {scene && <OrbitHeroScene />}
      {starman && (
        <img
          className="gp-hero__car"
          src="/capsule/starman-car-forward.webp"
          width={1600}
          height={1000}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
        />
      )}

      <div className="gp-shell">
        <div className={centered ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
          <p className="gp-kicker">{kicker}</p>
          <h1 className={`gp-display mt-5 ${titleClassName}`}>{title}</h1>
          {lede && <p className="gp-lede mt-6 text-base md:text-lg">{lede}</p>}
          {children && (
            <div className={`mt-9 flex flex-wrap items-center gap-3 ${centered ? "justify-center" : ""}`}>
              {children}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
