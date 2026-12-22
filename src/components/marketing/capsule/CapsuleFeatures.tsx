const capabilities = [
  {
    title: "Sites that update on their own",
    description:
      "Your site syncs with Google Business Profile. Menus, hours, posts and products update for you.",
  },
  {
    title: "One-click social sync",
    description:
      "Post once on Google. It goes out to the social apps your clients use.",
  },
  {
    title: "Listings kept right",
    description:
      "Your name, address and phone are fixed and kept the same on all the main listing sites.",
  },
  {
    title: "Review engine",
    description:
      "Ask for reviews by text or email. Approved ones show on your site for you.",
  },
  {
    title: "Templates made for your trade",
    description:
      "Restaurant, contractor, retail and more. Each one shows only what your clients need.",
  },
  {
    title: "Hands-on support",
    description:
      "A real person helps you start, checks in each month and is there when you call.",
  },
];

export function CapsuleFeatures() {
  return (
    <section className="cap-section" aria-labelledby="capsule-features-title">
      <div className="cap-shell">
        <div className="grid gap-6 md:grid-cols-[minmax(0,0.35fr)_minmax(0,1fr)] md:gap-12">
          <p className="cap-kicker">04 / Everything included</p>
          <div>
            <h2 id="capsule-features-title" className="cap-display text-[clamp(1.8rem,3.4vw,2.9rem)]">
              One platform. Every tool that counts.
            </h2>
            <p className="cap-lede mt-5 max-w-xl">
              Stop juggling tools. CityWide Digital runs your whole online presence from one
              dashboard, for you.
            </p>

            <div className="mt-12 grid gap-x-12 gap-y-0 md:grid-cols-2">
              {capabilities.map((item, index) => (
                <article key={item.title} className="cap-row group">
                  <span className="cap-index pt-1">{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <h3 className="text-base font-normal tracking-tight text-[var(--cap-ink)]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm font-light leading-relaxed text-[var(--cap-ink-55)]">
                      {item.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
