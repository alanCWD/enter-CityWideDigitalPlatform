# CityWide Digital Newsroom page

## Intended outcome

Add a public Newsroom page to citywidedigital.ca that gives visitors the latest CityWide Digital news, shows media coverage when any is featured, and leads clearly to the full hosted newsroom at https://news.citywidedigital.ca/. In the footer, replace the Company-column “Book a Demo” link with “Newsroom”.

## Scope

- **New public page at `/newsroom`** using the existing dark glass marketing layout. The page has a Newsroom hero and a prominent link to the full hosted newsroom at https://news.citywidedigital.ca/.
- **Latest news widget:** use the supplied E-WIREPRESS embed with the `citywide-digital` newsroom slug so recent published stories appear with their titles, dates, summaries and links to the articles. The embed’s existing link to all news also takes visitors to the hosted newsroom.
- **“As seen in” logo wall:** use the supplied coverage embed with the same slug. It lists only outlets whose coverage is marked **Feature** in E-WIREPRESS and links each outlet to its article. The wall stays completely absent while no coverage is featured; no public “Nothing featured yet” message is shown.
- **Footer:** in the Company column, replace “Book a Demo” with “Newsroom”, linking to the new page. The public footer and signed-in app footer share the same Company links, so both are updated, along with the footer standard document. Other “Book a Demo” calls to action in the header, hero and pricing areas are unchanged.
- **Page metadata and discovery:** give the page its own title and description and include it in the public sitemap like the other marketing pages. The public page is indexable.

## Behaviour, access and limitations

- Story and coverage content is fetched live in the visitor’s browser from E-WIREPRESS, so newly published stories and newly featured coverage appear without rebuilding the site.
- Featuring a pickup remains an E-WIREPRESS editorial action. This change adds no admin screen, database table or login.
- If the newsroom embed service is unavailable, the page still shows its own heading and direct link to the hosted newsroom instead of an empty or broken area. If the coverage service is unavailable or has no featured outlets, the logo wall remains hidden.
- The widgets render inside isolated containers with their own styling. They are presented using the embed’s supported dark-theme and brand-accent options so they sit naturally on the page, without changing what the widgets display.
- Loading the widgets makes the visitor’s browser contact E-WIREPRESS services. No visitor data is stored by CityWide Digital.

## Success

- [ ] `/newsroom` loads as a complete public page with its own title, description and share metadata.
- [ ] The latest-news widget shows the current published CityWide Digital stories, with working article and full-newsroom links.
- [ ] The “As seen in” wall is visible only when at least one outlet is marked Feature, and every outlet links to its coverage article.
- [ ] The Company column of the footer shows “Newsroom” instead of “Book a Demo”, linking to the Newsroom page; all other demo links remain.
- [ ] `/newsroom` is included in the sitemap and the project’s lint, type and SEO checks pass.
