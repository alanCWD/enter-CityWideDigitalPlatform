# Signed-in app routing

The published site has two surfaces:

- **Public marketing pages** are a Next.js static export at the site root.
- **The signed-in app** is the existing Vite/React Router build, emitted under
  `/app/`. It stays client-rendered, noindex and behind the existing Supabase
  authentication.

The app keeps its original URLs when the host serves `/app/index.html` for
the private paths. The fixed sign-in entry `/portal/login` additionally ships as
`dist/portal/login.html`, copied from the app shell at build time, so the public
"Sign in" link resolves even before the rewrite is active. Add these rules in
Cloudflare (or the equivalent host rewrite) with a **200** status and the path
and query string preserved:

| Match | Serve |
| --- | --- |
| `/dashboard` and `/dashboard/*` | `/app/index.html` |
| `/portal` and `/portal/*` | `/app/index.html` |
| `/admin` and `/admin/*` | `/app/index.html` |
| `/builder` and `/builder/*` | `/app/index.html` |
| `/restaurant` and `/restaurant/*` | `/app/index.html` |
| `/analytics` and `/analytics/*` | `/app/index.html` |
| `/leads` and `/leads/*` | `/app/index.html` |
| `/channels` and `/channels/*` | `/app/index.html` |
| `/auth/*` | `/app/index.html` |
| `/qbo/*` | `/app/index.html` |
| exact `/gbp` and `/gbp/*` | `/app/index.html` |
| exact `/r` | `/app/index.html` |

Do **not** match `/gbp-source-of-truth` or `/gbp-local-listing`; those are
public guide pages. Leave `/app/*` asset requests alone. Do not redirect: the
browser URL must stay unchanged so the app's router and OAuth callbacks see
their real paths.

`/app/index.html` carries `noindex` and `X-Robots-Tag` is added by the build
headers for the app document. The public `robots.txt` disallows the same private
paths.

The Press SSO start URL `/portal/press` is also copied to
`dist/portal/press.html` and `dist/portal/press/index.html` from the same app
shell, so Press can send users there even while the `/portal/*` rewrite is
inactive.

## Verify after the rules are active

```bash
curl -sI https://www.citywidedigital.ca/portal/login | head -5
curl -s https://www.citywidedigital.ca/dashboard | grep -o '<title>[^<]*</title>'
curl -sI https://www.citywidedigital.ca/gbp-source-of-truth | head -5
```

The private paths should return 200 with the app document; the public guide
paths should still return the prerendered Next page. `/portal/login` is also
served directly from `dist/portal/login.html` as a static fallback, and the app
shell is copied to `dist/gbp.html` and `dist/gbp/callback.html` so the GBP page
and Google OAuth return path resolve on hosts where the `/gbp/*` rewrite is not
active. Then sign in and open a portal connection, a CRM client and a content
company from the app, including a hard refresh on each. Without the rewrite, the
dynamic private links still hit the public 404; the fixed login entry continues
to resolve from `dist/portal/login.html`, and the app is reachable at
`/app/index.html` for testing.
