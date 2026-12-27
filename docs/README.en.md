# BrechasRD

<p align="center">
  <img src="../public/huella.svg" width="72" height="90" alt="BrechasRD official fingerprint logo">
</p>

**Public registry of data breaches and cybersecurity incidents documented in
the Dominican Republic.**

[Read the Spanish README](../README.md) · [Contribute](../CONTRIBUTING.md) ·
[Data policy](../DATA_POLICY.md) · [Security](../SECURITY.md)

BrechasRD is an independent civic editorial project focused on phishing,
scams, data breaches and digital threats affecting the Dominican Republic. It
includes only incidents supported by verifiable public sources in its verified
registry and may show unverified signals separately in «En verificación». It
avoids exposing personal data and keeps registry data clearly separate from
the source code license.

> **Phase 1 (MVP), published at [brechasrd.com](https://brechasrd.com).** The
> evidence for verified incident records is documented in
> [`incident-verification.md`](./incident-verification.md).
> If no verified records exist, verified-record views show an intentional empty
> state. The site never fabricates incidents, statistics or affected organizations.

## Features

- Public registry with **Brechas**, **Empresas** and **Instituciones** views.
- Search and filters by date, sector, incident type and verification status.
- Recent severe incidents block based only on real records.
- Individual incident pages when published records are available.
- **Alertas** page for documented digital threats.
- Homepage charts distinguish verified records from pending or unverified
  signals by color and label, and show the combined total of records and signals.
  The standalone **Estadísticas** page (`/estadisticas/`) counts only verified records.
- **Metodología** describing verification, correction and removal criteria.
- **Reportar** email channel to aviso@brechasrd.com; warns that the email is not anonymous or encrypted and provides no automatic form.
- Mobile-first responsive interface with dark and light themes, accessible
  shadcn/ui controls built as React islands, animated state transitions and
  `prefers-reduced-motion` support.
- Editorial footer with site navigation, country links and an accessible brand
  intro shown once per session.
- Public RSS feed at [`/rss.xml`](https://brechasrd.com/rss.xml), sitemap,
  Open Graph metadata, `robots.txt` and defensive headers.
- Private editorial workflow for source discovery and review, plus offline
  synthetic labs; neither publishes or deploys automatically.

## Screenshots

Screenshots show the current interface with the verified registry and footer.

| Desktop · dark theme | Mobile · dark theme |
| --- | --- |
| ![BrechasRD desktop dark theme](./media/home-desktop-dark.png) | ![BrechasRD mobile dark theme](./media/home-mobile-dark.png) |

Light theme: [desktop screenshot](./media/home-desktop-light.png). A 1280 × 640
GitHub Social Preview image is available at
[`./media/social-preview.png`](./media/social-preview.png).

## Architecture and stack

The project is a static [Astro](https://astro.build/) site. There is no
database or application server in this phase.

| Layer | Implementation |
| --- | --- |
| Data | `src/data/incidents.json`, validated with strict schemas in `src/lib/incidents.ts`. |
| UI | Astro components in `src/components/` and token-based CSS in `src/styles/`. |
| Output | Static build in `dist/`. Once the production environment is configured, GitHub Actions uploads the validated artifact to Cloudflare Pages. |
| Quality | Unit tests with `node --test` and browser tests with Playwright + axe-core. |
| CI | GitHub Actions runs type checks, tests, build and E2E with read-only permissions. |

Main technologies: Astro 7, React 19 islands with shadcn/ui components,
TypeScript (strict), Tailwind CSS 4 through the Vite plugin, JSON-schema
validation, Playwright, Node.js 24, Cloudflare Pages and GitHub Actions.

## Quick start

Requirements: Node.js 24 (`>=24 <25`) and npm.

```bash
npm ci
npm run dev
```

Verification commands:

```bash
npm run check
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

### Optional build-time variables

Both variables are optional public URLs. If they are missing, the site does not
invent a URL or contact channel.

| Variable | Purpose |
| --- | --- |
| `PUBLIC_GITHUB_URL` | Public repository URL when available. |
| `PUBLIC_REPORT_URL` | Reserved for a future phase; the current channel is email only and is not anonymous or encrypted. |

Never store secrets or credentials in these variables.

## CI

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on pushes to
`main`, pull requests and manual dispatch. It uses Node.js 24 and read-only
permissions, then runs `npm run check`, `npm test`, `npm run build` and
`npm run test:e2e`. Pull requests and manual runs only verify; they do not
receive Cloudflare secrets or deploy. Only a push to `main` that GitHub confirms
is the result of a merged PR can publish. Record written operator authorization
before merging. The workflow runs the release preflight and, if all checks pass,
uploads that same validated `dist/` to the existing `brechasrd` Pages project.
Automatic deployment
is not active until the maintainer configures the GitHub production environment
and its secrets. See the [setup and manual fallback](deploy-cloudflare.md).

## Contributing

Contributions are welcome, especially accessibility fixes, tests,
documentation improvements and verifiable public-interest records that follow
the project's data policy.

- Read [`CONTRIBUTING.md`](../CONTRIBUTING.md) (currently in Spanish) before
  opening a pull request.
- Follow [`CODE_OF_CONDUCT.md`](../CODE_OF_CONDUCT.md).
- Report vulnerabilities privately as described in [`SECURITY.md`](../SECURITY.md).
- For corrections, privacy or editorial contact, email
  [contacto@brechasrd.com](mailto:contacto@brechasrd.com).
- Send new tips and non-public allegations only to the private reporting email
  listed in [`DATA_POLICY.md`](../DATA_POLICY.md), never through public GitHub
  issues, pull requests or discussions.
- A public pull request may propose an unverified signal only for the separate
  «En verificación» section, and only if the allegation is already public, has
  passed editorial review and is written without sensitive material. A pull
  request does not add the signal to the verified registry, replace required
  approvals or authorize publication.
- Do not share sensitive evidence or personal data in public GitHub spaces.
  Never submit leaked personal data, credentials, breached database dumps or
  links to those dumps, even through private channels.

## Data, brand and license

- **Source code:** MIT license. See [`LICENSE`](../LICENSE).
- **Public records, statistics and datasets:** not covered by MIT; no open
  reuse license is granted. See [`DATA_POLICY.md`](../DATA_POLICY.md).
- **Brand and visual identity:** not covered by MIT; no reuse license is
  assumed.

BrechasRD is an independent editorial registry and is not affiliated with
Brechas.es, government authorities or mentioned organizations.
