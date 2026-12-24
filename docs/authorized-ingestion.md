# Future authorized-source ingestion

Status: disabled. No fetcher, schedule, webhook, upload endpoint or direct publication path is deployed in phase 1.

1. **Approve a source.** Record the owner, public API/RSS endpoint, permission or license, terms, approved fields, frequency limits, and re-review date. Review privacy and potential access restrictions. An unknown or expired grant fails closed. Never use dumps, attacker announcements containing leaked information, paywalls, evasion or private systems.
2. **Propose a candidate.** A future server-side adapter returns only organization-level metadata, date and safe public source URLs. Separate intake from production. Keep descriptions and links untrusted; normalize and redact before queueing. Do not retain raw news bodies, HTML, files, personal data, or credentials.
3. **Review privately.** A designated editor records verification, provenance, corroboration, scope, right-of-reply efforts and corrections under `legal-research.md`. An independent reviewer approves the evidence and exact public wording. Approvals are version-bound; changes invalidate them.
4. **Publish separately.** An authorized editor proposes sanitized validated JSON for review in a release candidate. Adapters and their service identities cannot write to the public dataset or trigger deployment. Draft and rejected material never enters the code repository or browser bundle. Prefer stable IDs and deduplication by source and incident; do not invent missing values.

Keep provider secrets out of the public repository. Add tests for unapproved sources, unsafe URLs, expired approvals and attempts to publish unreviewed data before activation. Start only after explicit authorization and review of the relevant terms, retention and provider setup.
