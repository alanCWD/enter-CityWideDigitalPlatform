# AI crawler access (BuiltWith AI Openness)

Checked against production on 29 December 2026.

## What the site itself does

- `robots.txt` names each allowed AI crawler in its own `User-Agent` group (training, AI search and on-demand user fetches), allows `/` on public pages, excludes the private app prefixes, and declares the sitemap. Which agents are allowed follows the `ai` switches in `seo.config.json`.
- The review click redirect is excluded as `/r?` only, so `/robots.txt` and any public path starting with `r` stay crawlable.
- Every public page has a Markdown twin (`/<page>.md`), listed in `/llms.txt`, and canonicals point at `https://www.citywidedigital.ca`.
- Responses carry `Content-Signal: search=yes, ai-input=yes, ai-train=yes`.

## What the site cannot change: the Cloudflare challenge

BuiltWith's report of a homepage "access challenge" and disallowed AI bots is produced at Cloudflare's edge, not by the site files. If `citywidedigital.ca`'s Cloudflare zone has any of the following, scanners and real AI crawlers can be challenged even though `robots.txt` allows them:

- Security → Bots → **AI Crawl Control / "Block AI bots"** enabled.
- **Bot Fight Mode** or **Super Bot Fight Mode** set to block automated traffic.
- A WAF custom rule issuing a managed challenge to AI user agents.

Turn those off (or ask whoever manages the zone / Enter hosting to), then re-test:

```bash
curl -sI -A 'Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)' https://www.citywidedigital.ca/
curl -s https://www.citywidedigital.ca/robots.txt
```

Expect `200`, the full HTML, no `cf-mitigated: challenge` header, and the per-crawler robots groups. BuiltWith caches results, so request a re-scan after the change.
