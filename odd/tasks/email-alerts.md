# Email alerts
Objective: Integrate Follow.it subscription and alerts. Branch: chore/github-polish. Delivery: ask-on-risk. Runner: npm test, npm run check, npm run build.

## Specs
- S1: “me gustaria saber si puedes agregar una funcion de que la gente ponga su email para nuevas alertas por email sobre todas las brechas la verificadas y las que no”
- S2: “pero incluye todas las brechas joder”
- S3: “Sí, incluir esos registros” — “Difundir sus títulos y enlaces por correo, indicando claramente su estado.”
- S4: “Abrir el registro general” — “La alerta muestra título y estado, sin publicar la ficha completa; el registro actual no las enumera.”
- S5: Integrate the Follow.it subscription form supplied by the user. Assumption: preserve existing unrelated work and security boundaries.

## Tasks
- T1 [S1-S4] route: worker; status: pending independent verification; commit: pending.
- T2 [S1,S5] route: worker; status: in progress; live delivery verification and commit: pending.

## Log
- L1: “me gustaria saber si puedes agregar una funcion de que la gente ponga su email para nuevas alertas por email sobre todas las brechas la verificadas y las que no”
- L2: “pero incluye todas las brechas joder”
- L3: User selected “Sí, incluir esos registros” and “Abrir el registro general”.
- L4: Existing unrelated worktree changes must be preserved. Unverified details must not be published.
- L5: Workers reported npm test (165 passed), npm run check and npm run build successful. Browser suite initially failed; fixed mock encoding and outdated empty-state expectations; npm run test:e2e passed (113 passed, 5 skipped).
- L6: gentle-semgrep worktree passed with scanner coverage limits. Independent verifier could not run against the shared worktree with unrelated edits. Native assessment failed because untracked scope was not declared; no review was started. Live Follow.it subscription and delivery remain untested. No commits made.
- L7: Independent candidate verification reproduced unstable RSS identifiers when nonverified incidents share a title. A stable opaque identifier is needed without exposing private fields.
- L8: Implemented persisted opaque UUIDs; independent verification of matching source files passed duplicate-title and privacy probes. Original npm test 170 passed, check/build succeeded, browser tests 113 passed and 5 skipped, release check and Semgrep passed with coverage limits. Isolated CSP differs from original; original browser CSP tests passed.
- L9: Preview opened at http://127.0.0.1:4322/alertas/; user confirmed subscription and confirmation email. Live alert delivery, native review on the exact candidate, and commits remain pending.
- L10: User authorized completing review, publishing the update, and checking a real alert: “dale termina todo”.
