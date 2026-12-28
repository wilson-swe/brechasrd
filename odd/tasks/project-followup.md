# BrechasRD — seguimiento de pendientes
Rama `chore/project-followup` desde `2d122dc` · entrega local `ask-on-risk`.
Comprobaciones: `npm run check`, `npm test`, `npm run build`, `node scripts/check-release.mjs`, `npm run test:e2e` cuando corresponda.

## Specs
S1. «Revisión legal y de privacidad: verificar que las políticas, la retención de datos y el canal de rectificación estén completos y actualizados.»
S2. «Respaldos: comprobar que los datos editoriales privados tengan una copia recuperable y que se haya probado su restauración.»
S3. «Seguimiento de las 24 señales: siguen sin confirmar; necesitan investigación editorial, no automatización.»
S4. «Indexación: esperar y revisar en Google y Bing si detectan errores o páginas excluidas.»
S5. «Repositorio local: la copia principal está en una rama antigua con cambios sin confirmar; debemos revisarlos y sincronizarla sin perder nada.»
S6. «dale ponte a trabajar todo»
S7. «que es eso no lo entiendo y porque lo necesito»

## Tasks
- T1 · S1,S6 · Bloqueada · documentación histórica corregida en `8f9170c`, 174 pruebas aprobadas; revisión jurídica y retención requieren responsable y asesoría.
- T2 · S2,S6,S7 · Descartada parcialmente por decisión del usuario · recuperación pública comprobada; no se hará copia de las notas privadas.
- T3 · S3,S4,S6 · Bloqueada · búsqueda pública limitada por proveedor; indexación real espera lectura de cuentas del propietario.
- T4 · S5,S6 · Bloqueada · dos archivos únicos recuperados y comprobados; quedan diferencias históricas que requieren una decisión segura antes de mover o sustituir la copia original.
- T5 · S1–S6 · Hecho · documentación y verificaciones guardadas en `8f9170c`.

## Log
L1. dale ponte a trabajar todo
L2. 2026-12-27: «Ambos» para cobertura del sitio público y datos editoriales privados. Ante «que es eso no lo entiendo y porque lo necesito», se explicó el respaldo y que no se copiarían datos privados ni se elegiría destino sin decisión informada. Archivos privados: solo se comprobó su existencia, sin leer contenido.
L3. 2026-12-27: recuperación pública aislada del commit `2d122dc`: `npm ci`, `npm run check`, `npm test`, `npm run build`, `node scripts/check-release.mjs` completados; 21 páginas y `release-check: OK`. No demuestra recuperación de datos editoriales privados. La copia principal contiene cambios distintos de main; no se sobrescribió. Búsqueda pública limitada por cuota y error del proveedor.
L4. 2026-12-27: `docs/prelaunch.md` y `docs/legal-research.md` identifican el contexto histórico y los puntos jurídicos sin resolver; `docs/authorized-ingestion.md` distingue registro verificado y señales. `git diff --check`, `npm run check` y `npm test` (174/174) aprobaron. No es asesoría ni aprobación legal. Las 24 señales se revisaron el mismo día en PR #37, con limitación del proveedor y de una fuente; esta consulta no añadió evidencia suficiente para cambiar estados. El usuario indicó que verificó Google y añadió Bing; no se accedió a cuentas ni se verificó cobertura de indexación.
L5. 2026-12-27: correcciones documentales guardadas en `8f9170c`. Gitleaks staged limpio; evaluación nativa pasiva sin revisión requerida. Comparación de cambios locales iniciada; sin cambios en el árbol original.
L6. 2026-12-27: recuperados sin cambios `odd/tasks/dependabot-pr.md` y `tests/security-config.test.ts` desde el árbol antiguo; comparación `cmp`, `npm run check` y `npm test` (175/175) aprobados. El árbol original conserva diferencias, incluidas modificaciones de CI, CSP e interfaz, que no deben sobreescribirse sin conciliarlas. No se considera sincronizado el árbol original.
L7. pero es que no me interesa porque no saco mi laptop de la casa y no le pasara nada y para que quiero recuperar informacion si el repo esta en github disculpa la ignorancia
