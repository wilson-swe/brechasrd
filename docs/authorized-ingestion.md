# Future authorized-source ingestion

Status: private lead discovery and manual editorial publication. No schedule, webhook, upload endpoint or automatic publication path is deployed in phase 1. On 2026-12-26 the maintainer authorized private source grants in `.ingest/sources.json` (`cncs-rd` and `indotel-rd` for private lead discovery, `editorial-research` for manually researched cases); `npm run ingest` contacts only the RSS sources within their daily limits, and `src/data/incidents.json` contains only editorially approved, entity/authority-confirmed cases (9 published on 2026-12-26).

## Prepared validation layer (phase 1.5, inactive)

These pure, build-time modules validate the private workflow above and never fetch, activate a source, write files or deploy:

- `src/lib/sources.ts` — `parseSources(input)` validates source grants fail-closed: unique kebab-case `id`, `name`, `owner`, https `endpoint` without credentials, `license`, `terms`, non-empty `approvedFields` (subset of `organization`, `organizationKind`, `incidentDate`, `sourceUrls`), positive integer `maxRequestsPerDay`, ISO dates `reviewedAt`/`reReviewAt` with `reReviewAt >= reviewedAt`, and an optional boolean `ingestible` (defaults to true; `false` marks a manual source that ingest must not fetch). `isSourceActive(source, today)` is true only from `reviewedAt` through `reReviewAt` inclusive; unknown, inactive, expired or malformed grants are refused.
- `src/lib/ingestion.ts` — `parseCandidates(input, sources, today)` accepts only organization-level candidates from active approved sources: `sourceId`, `externalId`, `organization`, optional `organizationKind`, `incidentDate` and safe public `sourceUrls` (absolute http/https, no credentials). Unknown keys, unapproved fields and duplicate `(sourceId, externalId)` pairs are rejected. `candidateKey(candidate)` is `"<sourceId>:<externalId>"`.
- `parseProposals(input)` and `parseApprovals(input)` validate private editorial records. Each approval requires `reviewMode` (`"independent"` or `"solo"`), `editor`, `reviewer`, `evidence`, `expiresAt`, exact `approvedIncident` and a `verificado` incident, and is bound to its exact wording; any later change invalidates it. In `independent` mode `reviewer` must differ from `editor` and `selfCheck` is forbidden. In `solo` mode `reviewer` must equal `editor` and `selfCheck` must contain exactly the five `SELF_CHECK_ITEMS` (`fuente-primaria`, `fechas-verificadas`, `sin-datos-personales`, `derecho-de-respuesta`, `titular-proporcional`) with no duplicates or unknown values, in any order.
- `publishReviewedCandidates({ sources, candidates, proposals, approvals, existing?, today })` returns a validated `Incident[]` ready for review as a release candidate. It refuses unreviewed or expired proposals, altered wording, incident sources outside the candidate's approved URLs, inactive sources and duplicate incidents (same organization and `incidentDate`, or duplicate slugs). The function stays pure and never writes `src/data/incidents.json`; the local review panel writes the validated result after approval.
- Tests: `tests/ingestion.test.ts`, executed by `npm test`.

## Private local review panel (solo mode)

`npm run review` (`node scripts/review-panel.ts`) starts a private HTTP panel bound only to `127.0.0.1` on an ephemeral port, protected by a random per-session token printed as `Panel privado: http://127.0.0.1:<port>/?token=<token>`. Requests without the correct token (query parameter or form field) receive `403`. The panel serves no static files and loads no remote resources; HTML and CSS are inline.

`GET /` shows the private queue from `.ingest/leads.json` and the source grants from `.ingest/sources.json`. `POST /approve` builds a `solo` review approval from the form: editor and reviewer are the same person, `selfCheck` records the five checked items in `SELF_CHECK_ITEMS` order, and `expiresAt` is 30 days from today. It calls `publishReviewedCandidates` with today's UTC date and writes nothing if validation fails, returning the escaped error with HTTP 400. On success it atomically writes the validated `src/data/incidents.json`, appends the approval to `.ingest/approvals.json` (mode `0600`, failing closed if the history is corrupt), removes the used lead from `.ingest/leads.json` (mode `0600`), and returns HTTP 200. It never runs the build, commits or deploys; the maintainer still runs `npm run build` and reviews/commits/deploys manually.

Solo mode was authorized by the project's sole maintainer because no second reviewer exists today. Independent review remains available (`reviewMode: "independent"`) whenever a second reviewer joins, and its approval rules are unchanged.

## Automated lead discovery (private, inactive without approved sources)

A manual, private discovery step can inspect approved RSS/Atom feeds and queue metadata-only leads for editorial review. It never publishes, never writes `src/data/incidents.json` and writes nothing into the repository or the public bundle.

- `src/lib/discovery.ts` — `parseFeed(xml)` extracts only minimal metadata from RSS `<item>` or Atom `<entry>`: `externalId`, `title` (plain text, entities decoded, HTML/CDATA stripped, max 300 characters), `url` (absolute http/https only; `javascript:` and relative URLs discarded) and optional ISO `YYYY-MM-DD` `publishedDate`. It rejects non-RSS/Atom content (`Invalid feed: content is not RSS or Atom`) and bodies over 512 KiB (`MAX_FEED_BYTES`); it never stores `description` or bodies. `selectBreachLeads(items, sourceId, keywords?)` filters by accent- and case-insensitive keywords (`BREACH_KEYWORDS`: filtracion, brecha, ciberataque, ataque cibernetico, ataque informatico, ransomware, secuestro de informacion, acceso no autorizado, acceso indebido, incidente de seguridad, incidente cibernetico, phishing, hackeo, hackers, fuga de datos, robo de datos, robo de informacion, robo de identidad, suplantacion de identidad, datos personales expuestos, datos filtrados, informacion comprometida, vulnerabilidad, vulnerabilidad critica, malware, spyware, troyano, estafa digital, fraude digital, ciberdelincuencia, cibercrimen, denegacion de servicio, ddos). `parseLeads(input)` validates the private queue (allowed keys: `sourceId`, `externalId`, `title`, `url`, `publishedDate`; unknown keys and invalid URLs/data are rejected). `mergeLeads(existing, incoming)` deduplicates by `(sourceId, externalId)` and by `(sourceId, url)` without mutating. `parseRequestState`, `canRequestSource` and `recordSourceRequest` enforce the per-source daily limit `maxRequestsPerDay` with state `{ "requests": { "<date>": { "<sourceId>": n } } }`, resetting by date. `fetchSourceLeads(source, fetchImpl, today, keywords?)` fails closed: inactive/expired grants, non-https endpoints, redirects (`redirect: "error"`), non-ok HTTP responses and oversized responses are refused; it sends `accept: application/rss+xml, application/atom+xml, application/xml, text/xml`.
- `scripts/ingest.ts` and `npm run ingest` (`node scripts/ingest.ts`) — read the private grant list `.ingest/sources.json` (`SourceGrant[]` as defined in `src/lib/sources.ts`), the request state `.ingest/request-state.json` and the queue `.ingest/leads.json`. If `.ingest/sources.json` is missing it fails with a clear message without requesting any URL. It only queries active sources with `ingestible !== false` within the daily limit, persists queue and state atomically with `0600` permissions, and prints only counters and sanitized errors (never titles or content). It accepts `--today=YYYY-MM-DD`. `.ingest/` is gitignored. It never writes `src/data/incidents.json` and never deploys; leads still require editorial review and approvals/publication continue through `src/lib/sources.ts` and `src/lib/ingestion.ts`.
- `scripts/add-lead.ts` and `npm run lead` (`npm run lead -- --source=editorial-research --title="..." --url="https://..." [--published=YYYY-MM-DD] [--today=YYYY-MM-DD]`) — appends one validated manual lead to `.ingest/leads.json` atomically with `0600` permissions. It accepts only active sources marked `ingestible: false`, uses the canonical URL as `externalId`, rejects duplicates and invalid URLs/dates, and never contacts the network or publishes. While the maintainer is present, an assistant may search public web content and X pages accessible without authentication, verify candidates against official or entity sources, and then queue the confirmed link with this command under `editorial-research`; no unattended scraping or X login is performed.
- Tests: `tests/discovery.test.ts` and `tests/add-lead.test.ts`, executed by `npm test`, using fictional `example.org` fixtures and no network.

Example fictional grant (store in the private, gitignored `.ingest/sources.json`):

```json
[
  {
    "id": "example-feed",
    "name": "Example Feed",
    "owner": "Example Org",
    "endpoint": "https://example.org/feed.xml",
    "license": "CC0",
    "terms": "https://example.org/terms",
    "approvedFields": ["organization", "organizationKind", "incidentDate", "sourceUrls"],
    "maxRequestsPerDay": 4,
    "reviewedAt": "2026-01-01",
    "reReviewAt": "2026-12-31"
  }
]
```

Approved private grants (2026-12-26, re-review 2027-03-26): `cncs-rd` (`https://cncs.gob.do/feed/`) and `indotel-rd` (`https://indotel.gob.do/feed/`). Both are public institutional RSS feeds with no restricting robots signal or accessible terms clauses; the grant is limited to minimal private lead metadata with links to the original notice, 2 requests per day, and no republication. OGTIC was excluded (intermittent HTTP 525 and terms denying content licenses); `sb.gob.do` was excluded because its robots.txt disallows AI bots. See `docs/ingestion-research.md` for evidence. `npm run ingest` never writes `src/data/incidents.json`.

Discovering private leads from those two feeds is authorized; editorial approval storage and publication through the private local panel are authorized for the sole maintainer, while anything beyond minimal metadata, any additional source or scheduled server-side execution still requires explicit authorization. The `editorial-research` grant is marked `ingestible: false`: it supports manually researched cases (for example, candidates found and verified by an assistant while the maintainer is present) and is never contacted by `npm run ingest`. Until an incident is reviewed and approved, it must not enter the verified registry. Public, editorially reviewed signals may appear separately as unconfirmed under `DATA_POLICY.md`.

1. **Approve a source.** Record the owner, public API/RSS endpoint, permission or license, terms, approved fields, frequency limits, and re-review date (the `SourceGrant` fields in `src/lib/sources.ts`). Review privacy and potential access restrictions. An unknown or expired grant fails closed. Never use dumps, attacker announcements containing leaked information, paywalls, evasion or private systems.
2. **Propose a candidate.** A future server-side adapter returns only organization-level metadata, date and safe public source URLs. Separate intake from production. Keep descriptions and links untrusted; normalize and redact before queueing. Do not retain raw news bodies, HTML, files, personal data, or credentials.
3. **Review privately.** A designated editor records verification, provenance, corroboration, scope, right-of-reply efforts and corrections under `legal-research.md`. Either an independent reviewer approves the evidence and exact public wording (`reviewMode: "independent"`), or, while there is a single maintainer, the editor performs the five-point double check (`reviewMode: "solo"` with all `selfCheck` items). Approvals are version-bound; changes invalidate them.
4. **Publish separately.** An authorized editor proposes sanitized validated JSON for review in a release candidate. Adapters and their service identities cannot write to the public dataset or trigger deployment. Draft and rejected material never enters the code repository or browser bundle. Prefer stable IDs and deduplication by source and incident; do not invent missing values.

A public pull request is not a lead intake channel. Send new tips and nonpublic
claims only through the private reporting channel in [`DATA_POLICY.md`](../DATA_POLICY.md).
A public pull request may propose an already public, editorially reviewed and
sanitized unverified signal only for the separate «En verificación» section,
never for the verified registry. Do not include leaked personal data,
credentials, dumps or links to download them. This does not bypass any existing
approval or production gate or change the private ingestion workflow.

Keep provider secrets out of the public repository. Add tests for unapproved sources, unsafe URLs, expired approvals and attempts to publish unreviewed data before activation. Start only after explicit authorization and review of the relevant terms, retention and provider setup.
