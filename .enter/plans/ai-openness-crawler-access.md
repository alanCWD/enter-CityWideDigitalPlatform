# Fix the signals behind the BuiltWith AI Openness score

## Intended outcome

Every major AI crawler should be explicitly welcomed in `robots.txt` in a form all parsers read, with no public page — and no `robots.txt` itself — accidentally excluded. The edge "access challenge" BuiltWith reports is a Cloudflare hosting decision, not site code; it is identified below so the right person can switch it off.

## What the live site actually returns (checked 29 December 2026)

- `robots.txt` on `www.citywidedigital.ca` allows all AI crawlers and the `*` group on public paths, excludes the private app routes, and declares the sitemap. The response carries `Content-Signal: search=yes, ai-input=yes, ai-train=yes`.
- The homepage and `robots.txt` returned `200` with the full prerendered HTML to `GPTBot`, `ChatGPT-User`, `OAI-SearchBot`, `ClaudeBot`, `Claude-User`, `Claude-SearchBot`, `PerplexityBot`, `Perplexity-User`, `CCBot`, `Bytespider`, `meta-externalagent`, `Amazonbot`, `Applebot`, `Googlebot` and `bingbot` from here, with no challenge header.
- `llms.txt` lists all 19 public pages, each with a working Markdown twin (`/index.md`, `/about.md`, …), and canonicals point at `https://www.citywidedigital.ca`.
- BuiltWith's "AI bot access disallowed (9 signals)" and "homepage presents an access challenge" therefore do not reproduce from an ordinary request. Two real defects were found in our own `robots.txt`, plus two facts worth knowing:
  1. `Disallow: /r` (meant for the `/r?tok=…` review click redirect) is a prefix rule and also matches `/robots.txt` itself and any future public path starting with `/r`. Every crawler, including every AI bot, is currently told not to fetch `/robots.txt`.
  2. Every AI crawler shares a purpose group written as several `User-Agent:` lines inside one block. Standard parsers handle this, but simpler parsers read only the first name; and several commonly checked agents (`anthropic-ai`, `Claude-Web`, `Amazonbot`, `Applebot`, `cohere-ai`, `Diffbot`, `FacebookBot`, `ImagesiftBot`, `YouBot`, `Timpibot`, `MistralAI-User`) are not named individually at all.
  3. `robots.txt` and `sitemap.xml` are served from the custom domain but declare and list `5831877…prod.enter.pro` URLs. That is deliberate for Search Console verification and is left as is.
  4. The site already ships Markdown twins, `llms.txt`, structured data and prerendered HTML, so the "AI Maturity / AI Visibility" side has little left to add in code.

## What will change in the app

- **`robots.txt`** will be generated with one group per named AI crawler, so each bot's permission is unambiguous to any parser. The existing allowed set stays, and the missing major AI agents are added to the matching purpose group. Which agents are allowed still follows the `ai.search`, `ai.ai_input` and `ai.ai_train` switches in `seo.config.json`.
- The click-redirect exclusion becomes `/r?` (the actual `/r?tok=…` path) instead of `/r`, so `/robots.txt` and any public `/r…` path stay crawlable. All other private exclusions, the `*` group and the `Sitemap:` line remain unchanged.
- `llms.txt`, Markdown twins, the `Content-Signal` header, page metadata, canonicals and redirects are not touched.

## Outside the app: the Cloudflare challenge

The "homepage presents an access challenge" signal is produced at Cloudflare's edge, before the site's files are involved. If the zone for `citywidedigital.ca` has **AI Crawl Control / "Block AI bots"**, **Bot Fight Mode / Super Bot Fight Mode** set to block automated traffic, or a WAF rule issuing a managed challenge to AI user agents, BuiltWith's scanner (and real AI crawlers) can be challenged even though `robots.txt` allows them. That is the most likely reason a site which allows AI bots in `robots.txt` still scores 0 openness.

- Nothing in the application code can change this; it is a Cloudflare/hosting setting.
- If you own the Cloudflare zone: Security → Bots → turn off "Block AI bots" and Bot Fight Mode's AI blocking, and remove any WAF challenge rule matching AI user agents, then re-test with `curl -A 'GPTBot/1.2' https://www.citywidedigital.ca/` and ask BuiltWith to re-scan.
- If Enter's hosting manages the zone, that change has to be requested from the host; the app-side plan below is independent of it.

## Explicitly not changing

- Page content, copy, pricing, design, dashboard, portal, auth, CRM and stored data.
- Private routes stay excluded from crawling; nothing private becomes indexable.
- The sitemap host stays as the platform host (Search Console constraint); canonicals and redirects stay on `www.citywidedigital.ca`.
- No claim that the BuiltWith score will rise: BuiltWith caches results and scores other signals we do not control; a re-scan is needed after any change.

## Verification

- Inspect the built `robots.txt`: one group per AI agent, `Allow: /` for public paths, the same private exclusions, a `Sitemap:` line, and no rule matching `/robots.txt`.
- Parse the generated file with a standard robots parser and confirm every listed AI agent can fetch `/`, an article page and `/robots.txt`, and cannot fetch `/dashboard`, `/portal`, `/r?tok=…` and the other private prefixes.
- After publishing, fetch `/robots.txt` and the homepage with `GPTBot`, `ClaudeBot` and `PerplexityBot` user agents and confirm `200`, unchanged Content-Signal header, and no challenge response.

## Tasks

- [ ] `robots.txt` names each allowed AI crawler in its own group, including the missing major agents, with permissions still driven by `seo.config.json`.
- [ ] The `/r` exclusion targets only `/r?…` redirects; `/robots.txt` and every public path remain allowed for all crawlers, and private routes stay disallowed.
- [ ] Built `robots.txt` passes parser checks for allow/deny paths and keeps the sitemap declaration.
- [ ] A short note records the Cloudflare settings behind the "access challenge" and the re-scan steps, since they cannot be changed in the app.
