# Registro limpio de BrechasRD
Branch: feat/registro-limpio | Delivery: ask-on-risk | Checks: project npm scripts and browser verification

## Specs
- S1: «quite eso de casos graves en los ultimos 30 dias que esta vacio y mejoraras la UI de esa parte de la web»
- S2: «como no sabemos si es legal poner logos de empresas a cada caso le vamos a poner un logo segun su industria sabes si es empresa un edificio , si es gobierno svg limpio de gobierno y asi»
- S3: «y me gustaria que renovaras todo para que se viera asi de limpio esas cosas en mi web»
- S4: «Tomar en cuenta usuarios mobile»
- S5: Plan aprobado: hasta cuatro casos verificados de riesgo alto o muy alto sin límite de 30 días; si no hay ninguno, últimos verificados con título diferente; si no hay verificados, omitir bloque. No inventar riesgo ni alcance; mantener señales sin confirmar separadas.

## Tasks
- T1 [S1,S2,S5] Featured verified cards and generic sector icons; route worker; implemented and focused checks passed; commit pending.
- T2 [S3,S4,S5] Consistent evidence/risk labels across registry, detail and pending views; route worker; implemented and focused checks passed; commit pending.
- T3 [S1-S5] Mobile, accessibility and project verification; route verifier; in progress; final mobile independent verification timed out.

## Log
- L1: «me gustaria que armaras un plan para que quite eso de casos graves en los ultimos 30 dias que esta vacio y mejoraras la UI de esa parte de la web»
- L2: «mira me gustaria mejor una ui asi ... como no sabemos si es legal poner logos de empresas a cada caso le vamos a poner un logo segun su industria sabes si es empresa un edificio , si es gobierno svg limpio de gobierno y asi arma el plan»
- L3: «y me gustaria que renovaras todo para que se viera asi de limpio esas cosas en mi web»
- L4: «Tomar en cuenta usuarios mobile»; «ya ejecuta»; plan Run all.
- L5: Worktree created from origin/main 501989a; original dirty checkout preserved. Forecast: potentially >400 authored lines, delivery strategy ask-on-risk; no push or publication authorized.
- L6: Featured selection and pending/status presentations implemented. No structured scope field exists, so uncertain scope is not inferred. CSP exact inline style hash updated without broadening directives. Independent verification found pre-existing 320px tab overflow; fixed with a regression test.
- L7: Full project checks passed: npm run check, npm test, npm run build, node scripts/check-release.mjs, npm run test:e2e (156 passed, 8 skipped; 33 seconds total). Initial independent review passed all specs but found 320px overflow, subsequently fixed and tested by parent. Final independent follow-up timed out; final worktree Semgrep passed within scanner limits.
