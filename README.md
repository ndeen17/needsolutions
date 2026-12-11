# Need Solutions website

The production website for Need Solutions, built from the approved design.

## How it works

`npm run build` reads the approved page designs in `src/pages/` (with their CSS, fonts and images in `src/assets/`) and writes the live site to `dist/`. The copy, layout and styles come straight from those files, so to change a page you edit it in `src/pages/` and rebuild. The build:

- swaps in the shared nav (with the mobile menu) and footer
- gives pages clean URLs (`/services`, `/work#software`, …)
- turns the design's container queries into media queries and inlines the CSS
- converts images to WebP in several sizes and makes the favicons and the share image
- wires up the contact form
- adds SEO and AI-discovery files: page titles and descriptions, Open Graph tags, schema.org data (organisation, services, FAQs, breadcrumbs), `sitemap.xml`, `robots.txt`, `llms.txt` and `llms-full.txt`
- checks that every internal link and anchor works, and lists any placeholders still to fill

## Before launch

Fill in `site.config.mjs`: domain, email, WhatsApp number, city, privacy date, contact-form endpoint, the About page story and names, and photos if you have them. `npm run build` lists anything still missing.

## Commands

```
npm install
npm run build      # build into dist/
npm run preview    # build, then serve at http://localhost:8080
```

## Deploying on Vercel

Import the GitHub repo into Vercel. `vercel.json` already sets the build command, the `dist` output folder, clean URLs and cache headers. After the first deploy:

1. Add your domain in Vercel and set `url` in `site.config.mjs` (or set a `SITE_URL` environment variable in Vercel).
2. Add the site to [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters), and submit `https://YOUR-DOMAIN/sitemap.xml`. Bing also feeds ChatGPT search and Copilot.
3. Link to the site from the X profile (@NSolutions01), a Google Business Profile and any directories. Links like these are what make a new brand rank for its own name.
