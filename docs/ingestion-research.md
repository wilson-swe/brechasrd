# Investigación: cómo publican brechas.es, Brechas México y Brechas Uruguay

Fecha de consulta de las fuentes públicas: 25 de diciembre de 2026.

Este documento resume cómo los registros cívicos de referencia documentan
brechas de datos, compara sus modelos y explica el modelo de descubrimiento
automatizado implementado en BrechasRD. No cambia el registro público:
`src/data/incidents.json` permanece `[]` hasta que exista una fuente aprobada y
autorización explícita.

## Metodología de la investigación

Se revisaron los sitios públicos, las páginas de criterios y los repositorios
de código abierto de los tres proyectos. El objetivo fue entender dos cosas
separadas:

1. **De dónde salen los datos**: qué se automatiza y qué se cura a mano.
2. **Cómo se publica**: qué controles editoriales existen antes de que un caso
   sea visible.

## brechas.es

- Sitio: <https://brechas.es>
- Criterios: <https://brechas.es/criterios/> — indica que «El registro es
  parcial y se actualiza manualmente».
- Repositorio: <https://github.com/midudev/brechas.es> — licencia MIT,
  copyright 2026 Miguel Ángel Durán.

Arquitectura y procesos observados:

- Base de datos SQLite/Cloudflare D1 con el script de registro
  `scripts/registro.mjs`.
- Bandeja cifrada privada para avisos ciudadanos: `scripts/avisos.mjs` usa una
  clave privada local en `~/.config/brechas.es/avisos.pem`.
- Scripts de datasets oficiales agregados:
  - `scripts/cve.mjs` y `scripts/nvd.mjs` generan `src/data/cve.json` desde
    CVE/NVD.
  - `scripts/informes.mjs` incorpora informes de la AEPD.
- Descargas públicas de datos de la AEPD en CSV/JSON.
- No hace scraping masivo de prensa ni publica automáticamente casos redactados
  por terceros.

En resumen: la parte automatizada son **datasets oficiales ya publicados por la
autoridad** y el registro de casos es curado a mano; los avisos ciudadanos
entran por un canal privado y cifrado.

## Brechas México (brechasmexico.com)

- Sitio: <https://brechasmexico.com>
- Criterios: <https://brechasmexico.com/criterios/> («Cómo trabajamos»).
- Repositorio: <https://github.com/giovaniraym/brechasmexico> — licencia MIT.

Criterios y flujo observados:

- Estados de evidencia explícitos: **Confirmado**, **Con pruebas revisadas**,
  **Reportado**, **En disputa** y **Desmentido con pruebas**.
- Regla editorial: «Cada caso necesita una fuente pública».
- Recepción de reportes ciudadanos mediante el contacto publicado y una app
  PWA.
- Scripts de datos y publicación: `alertas.mjs`, `avisos.mjs`, `leyes.mjs`,
  `cve.mjs` y `publicar.mjs`.
- Dataset de fuentes oficiales en `src/data/oficiales.json`.
- Textos del sitio bajo licencia CC BY 4.0.
- Ofrece canal RSS.

En resumen: mismo patrón de curaduría humana con fuentes citadas, entradas
ciudadanas privadas y automatización limitada a fuentes oficiales y a la
generación del sitio a partir de datos revisados.

## Brechas Uruguay (brechasuy.com)

- Sitio: <https://brechasuy.com>
- Repositorio: <https://github.com/tomas-sexenian/brechasuy.com> — licencia
  MIT.

Procesos observados:

- Es una adaptación/fork de brechas.es.
- Fichas curadas manualmente con fuentes citadas y un formulario «Avisar de una
  brecha».
- Estadísticas basadas en informes de CERTuy.
- Reutiliza el mismo enfoque de scripts de datos e informes oficiales que
  brechas.es (`cve.mjs`, `nvd.mjs`, `informes.mjs` y similares).

En resumen: el código es reutilizado, pero el registro sigue siendo editorial y
las fuentes automatizadas son informes y datasets oficiales.

## Patrón común

| Dimensión | brechas.es | Brechas México | Brechas Uruguay |
| --- | --- | --- | --- |
| Registro de casos | Curaduría manual | Curaduría manual | Curaduría manual |
| Fuentes citadas | Sí | Sí («cada caso necesita una fuente pública») | Sí |
| Avisos ciudadanos | Bandeja cifrada privada | Contacto publicado + PWA | Formulario «Avisar de una brecha» |
| Automatización | Datasets oficiales (CVE/NVD, informes AEPD) | Fuentes oficiales y publicación del sitio | Datasets/informes oficiales (CERTuy, CVE/NVD) |
| Scraping masivo de prensa | No | No | No |
| Publicación automática sin revisión | No | No | No |
| Licencia del código | MIT | MIT | MIT |

Conclusión transversal:

- La **curaduría editorial humana** con fuentes públicas citadas es el núcleo.
- Los **avisos ciudadanos** entran por un canal privado, no por un formulario
  público de datos filtrados.
- La automatización se limita a **datasets oficiales agregados** (AEPD, CERTuy,
  CVE/NVD) y a la generación del sitio.
- No hay scraping masivo de prensa ni publicación automática sin revisión.
- La licencia MIT del código **no cubre** los registros, los textos de terceros
  ni las marcas.

## República Dominicana: estado de fuentes

La República Dominicana no cuenta con un registro público obligatorio de
notificaciones de brechas equivalente a la AEPD (España) o CERTuy (Uruguay).
Por eso no existe una fuente oficial dominicana equivalente que se pueda
descargar como dataset.

Comprobación de feeds oficiales el 25 de diciembre de 2026:

| URL | Resultado |
| --- | --- |
| <https://indotel.gob.do/feed/> | 200 RSS |
| <https://ogtic.gob.do/feed/> | 200 RSS |
| <https://cncs.gob.do/feed/> | 200 RSS |
| <https://www.sb.gob.do/feed/> | 404 |
| <https://www.micm.gob.do/feed/> | 403 |
| <https://proconsumidor.gob.do/feed/> | Sin respuesta en la comprobación |

Ninguna fuente está aprobada todavía. Para activar cualquiera de estos feeds se
debe registrar una `SourceGrant` en `.ingest/sources.json` tras revisar sus
términos, propósito y privacidad, y contar con autorización explícita. Hasta
entonces `src/data/incidents.json` permanece `[]`.

## Nuestro modelo implementado: descubrimiento privado de leads

BrechasRD sigue el mismo patrón que los tres proyectos, con un paso adicional
de automatización **privada** que solo prepara pistas para revisión editorial.
Nada de lo que descubre el ingest se publica solo.

Módulos y archivos:

- `src/lib/discovery.ts`:
  - `parseFeed(xml)` extrae solo metadatos mínimos de RSS (`<item>`) y Atom
    (`<entry>`): `externalId`, `title` (texto plano, entidades decodificadas,
    HTML/CDATA eliminado, máximo 300 caracteres), `url` (solo http/https
    válida; descarta `javascript:` y relativas) y `publishedDate` opcional ISO
    `YYYY-MM-DD`. Rechaza contenido que no sea RSS/Atom
    (`Invalid feed: content is not RSS or Atom`) y cuerpos mayores a 512 KiB
    (`MAX_FEED_BYTES`). Nunca guarda `description` ni cuerpos.
  - `selectBreachLeads(items, sourceId, keywords?)` filtra por palabras clave
    sin distinguir tildes ni mayúsculas (`BREACH_KEYWORDS`: filtracion, brecha,
    ciberataque, ataque cibernetico, ataque informatico, ransomware, secuestro
    de informacion, acceso no autorizado, acceso indebido, incidente de
    seguridad, incidente cibernetico, phishing, hackeo, hackers, fuga de datos,
    robo de datos, robo de informacion, robo de identidad, suplantacion de
    identidad, datos personales expuestos, datos filtrados, informacion
    comprometida, vulnerabilidad, vulnerabilidad critica, malware, spyware,
    troyano, estafa digital, fraude digital, ciberdelincuencia, cibercrimen,
    denegacion de servicio, ddos).
  - `parseLeads(input)` valida la cola privada con claves permitidas:
    `sourceId`, `externalId`, `title`, `url`, `publishedDate`; rechaza claves
    desconocidas y URLs/datos inválidos.
  - `mergeLeads(existing, incoming)` deduplica por `(sourceId, externalId)` y
    por `(sourceId, url)` sin mutar.
  - `parseRequestState`, `canRequestSource` y `recordSourceRequest` gestionan
    el límite diario `maxRequestsPerDay` por fuente con estado
    `{ "requests": { "<fecha>": { "<sourceId>": n } } }`; el límite se
    reinicia por fecha.
  - `fetchSourceLeads(source, fetchImpl, today, keywords?)` falla cerrado:
    rechaza concesión inactiva o expirada, endpoint no https, redirecciones
    (`redirect: "error"`), HTTP no-ok y respuestas sobredimensionadas. Usa el
    header
    `accept: application/rss+xml, application/atom+xml, application/xml, text/xml`.
- `scripts/ingest.ts` y comando `npm run ingest` (`node scripts/ingest.ts`):
  - Lee el registro privado `.ingest/sources.json` (formato `SourceGrant[]`
    según `src/lib/sources.ts`), el estado `.ingest/request-state.json` y la
    cola `.ingest/leads.json`.
  - Si falta `.ingest/sources.json` falla con un mensaje claro sin consultar
    ninguna URL.
  - Solo consulta fuentes activas con `ingestible !== false` dentro del límite
    diario; las fuentes manuales como `editorial-research` se omiten.
  - Persiste cola y estado de forma atómica con permisos `0600`.
  - Imprime solo contadores y errores saneados; nunca imprime títulos ni
    contenido.
  - Acepta `--today=YYYY-MM-DD`.
- `.ingest/` está en `.gitignore`: son archivos privados y no entran al
  repositorio ni al bundle público.
- El ingest **nunca escribe** `src/data/incidents.json` ni despliega. Los leads
  requieren revisión editorial y las aprobaciones/publicación siguen pasando
  por `src/lib/sources.ts` y `src/lib/ingestion.ts` (descritos en
  `docs/authorized-ingestion.md`).
- `scripts/add-lead.ts` y `npm run lead -- --source=editorial-research
  --title="..." --url="https://..." [--published=YYYY-MM-DD]`: agrega una pista
  manual validada a `.ingest/leads.json` (solo fuentes activas con
  `ingestible: false`), sin red y con escritura atómica `0600`. Los enlaces o
  hallazgos confirmados por un asistente mientras el mantenedor está presente
  pueden entrar por esta vía.
- Pruebas: `tests/discovery.test.ts` y `tests/add-lead.test.ts` (incluidos en
  `npm test`), con fixtures ficticios sobre `example.org` y sin red.

## Decisión de fuentes (26 de diciembre de 2026)

Investigación y decisión tomadas tras revisar `robots.txt`, páginas de términos
y contenido real de cada feed.

**Aprobadas (solo descubrimiento privado de leads):**

- `editorial-research` — Investigación editorial BrechasRD. Marcada con
  `ingestible: false`: no se consulta automáticamente; agrupa pistas
  investigadas manualmente o con asistencia de un agente cuando el mantenedor
  está presente.
- `cncs-rd` — Centro Nacional de Ciberseguridad, `https://cncs.gob.do/feed/`.
  RSS público 200, `robots.txt` ausente (404) y `/terminos-de-uso/` sin
  cláusulas publicadas. Concesión: campos `organization`, `incidentDate`,
  `sourceUrls`; máximo 2 consultas al día; revisión el 2026-12-26 y
  re-revisión el 2027-03-26. Solo metadatos mínimos privados con enlace a la
  nota original; sin republicar contenido.
- `indotel-rd` — Instituto Dominicano de las Telecomunicaciones,
  `https://indotel.gob.do/feed/`. RSS público 200, `robots.txt` vacío y los
  enlaces de Términos de Uso/Privacidad del portal apuntan a `#` (sin términos
  accesibles). Mismas condiciones y fechas que `cncs-rd`.

**Excluidas:**

- OGTIC (`ogtic.gob.do`): el feed devolvió HTTP 525 de forma intermitente y sus
  términos de uso niegan expresamente licencia sobre contenidos. Falla
  cerrado: no se aprueba.
- Superintendencia de Bancos (`sb.gob.do`): su `robots.txt` desautoriza
  explícitamente a bots de IA (`ClaudeBot`, `GPTBot`, `CCBot`, etc.). Se
  respeta la señal y no se consulta.
- Proconsumidor (sin respuesta), MICM (403) y Presidencia (sin feed): sin canal
  RSS utilizable en la comprobación.

Las concesiones viven en `.ingest/sources.json` (privado, ignorado por git).
Cada feed muestra solo sus últimos elementos; si un día se publican más de los
que la ventana expone, el ingest puede perder alguno: es una ayuda para la
búsqueda editorial, no un archivo histórico.

## Qué falta para publicar

1. **Revisión editorial de pistas reales** en `.ingest/leads.json` siguiendo
   `docs/legal-research.md`. Ya están implementados el modo unipersonal con
   doble comprobación de 5 puntos (`reviewMode: "solo"` + `selfCheck`) en
   `src/lib/ingestion.ts` y el panel local privado `npm run review`, que valida
   y actualiza `src/data/incidents.json` sin ejecutar build ni despliegue.
2. **Commit y despliegue manuales**: tras publicar una ficha con el panel, el
   mantenedor revisa el cambio, ejecuta `npm run build`, commitea y despliega.
3. **Infraestructura privada** de ejecución y retención cuando se decida
   programar el ingest en un servidor separado de producción.
4. `src/data/incidents.json` contiene 9 casos verificados (2022–2026) publicados
   el 26 de diciembre de 2026 con confirmación de entidad o autoridad mediante
   la fuente editorial `editorial-research` y aprobaciones unipersonales;
   los reclamos sin confirmación no se publicaron. El ingest nunca escribe el
   registro público por sí solo.
