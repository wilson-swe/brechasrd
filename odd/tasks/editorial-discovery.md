# BrechasRD: actualización editorial bajo demanda y visibilidad
Rama `feat/editorial-discovery` desde `5a4fbbb` · entrega local `ask-on-risk` · previsión: 350 líneas; separar flujo, búsqueda y datos.
Node 24: `npm run check`, `npm test`, `npm run build`, `node scripts/check-release.mjs`, `npm run test:e2e`.

## Specs
S1. «yo no quiero automatizar nuevas brechas quiero es un sistema con un agente de ia como tu que cuando yo te diga actualiza la pagina ya tu cambies noticias y busques cosas nuevas y las agregues y todo lo de la automatizacion por codigo quedo atras»
S2. «si y que vayas quitando de la web cosas que hayan sido desmentida o ponerle la etiqueta desmintido»
S3. «tambien que siempre vayas actualizando la seccion 'en verificacion'»
S4. «y que mantengas vivo las brechas de arriba lo primero de home y la seccion en verifacion el que esta cerca del final»
S5. «las brechas de arriba deben ser los verificados sabes»
S6. «si ya me entiendes ponte a trabajar en eso y tambien quiero que mejores el seo, geo y aeo de la pagina»

## Tasks
- T1 · S1–S5 · Hecho · workers parciales, integrado por coordinador; portada, guía y pruebas aprobadas · `7d61cbe`.
- T2 · S5–S6 · Hecho · worker parcial, integrado por coordinador; microdatos y pruebas aprobadas · `7d61cbe`.
- T3 · S1–S5 · Hecho · coordinador, fuentes y fichas VIVA e ITLA · `d5dc37e`.
- T4 · S1–S6 · Hecho · coordinador, comprobación integrada y revisión visual; cierre en este documento.

## Log
L1. si ya me entiendes ponte a trabajar en eso y tambien quiero que mejores el seo, geo y aeo de la pagina
L2. 2026-12-27: copia de trabajo separada para preservar la rama local antigua. `npm ci` y preparación de Chromium correctos. Sin publicación ni procesos periódicos. Desmentir exige pruebas; una negativa se atribuye. SEO/GEO/AEO: texto visible que responde a preguntas y datos estructurados acordes, sin promesas de posicionamiento.
L3. 2026-12-27: ambos workers dejaron cambios parciales y agotaron su conexión; coordinador integró y verificó. RED del HTML anterior: 8 fallos nuevos esperados; 131 pruebas anteriores pasan, 7 omitidas. RED de datos: VIVA e ITLA sin las nuevas fuentes/atribuciones. GREEN: `npm run check`, `npm test`, `npm run build`, `node scripts/check-release.mjs`, `npm run test:e2e` exitosos; navegador 139 pasan y 7 se omiten, suite 31 s. La búsqueda externa tuvo límites y se conserva la incertidumbre; sin despliegue.
L4. 2026-12-27: revisión de portada y señales en navegador local; se corrigieron espacios ausentes y se repitió la suite completa en 37 s, con 139 E2E aprobadas y 7 omitidas. Gitleaks staged limpio en ambos commits; primer intento bloqueado por variables Git, corregido al retirar solo esas variables. RDD: `7d61cbe` y el rango hasta `d5dc37e`, riesgo medio, `reviewDue: false`, `under_budget`. Sin push ni despliegue.
