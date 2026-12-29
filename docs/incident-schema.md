# Esquema de incidentes

Capa de datos del registro público de BrechasRD.com (T2, S3–S4, S6).

- Archivo de datos: `src/data/incidents.json` (arreglo JSON).
- Validador y helpers: `src/lib/incidents.ts` (TypeScript, sin dependencias externas).
- Pruebas: `tests/data.test.ts` (`node --test tests/data.test.ts`, Node 24 con type stripping nativo y `node:test`).

## Estado actual del registro (S3)

`src/data/incidents.json` contiene 12 incidentes verificados, 20 señales en verificación y 4 señales no verificadas (36 entradas en total), con fuentes públicas y sin datos personales filtrados. Las fichas de señales no verificadas se muestran solo en la sección pública separada «En verificación» y quedan excluidas del registro verificado, de los casos graves y de `/estadisticas/`. Las gráficas de portada las cuentan por separado, con color y etiqueta distintos, y las incluyen en el total combinado de fichas y señales. No hay estadísticas ni organizaciones afectadas inventadas. Si el arreglo queda vacío, `incidents` es `[]` y la UI muestra un estado vacío profesional. Los ejemplos de las pruebas usan organizaciones y fuentes ficticias (`example.org`) y nunca personas reales.

No publiques datos personales filtrados ni enlaces de descarga a bases de datos comprometidas (S7): las fuentes deben apuntar a reportes, avisos o comunicados legítimos.

## Contrato de presentación (`src/components/RegistryData.ts`)

| Export | Tipo / firma | Descripción |
| --- | --- | --- |
| `pendingIncidents` | `RegistryIncident[]` | Señales con estado distinto de `verificado`; esta lista alimenta la sección «En verificación». Las gráficas de portada cuentan las señales a partir de `incidents`. |

## Contrato exportado (`src/lib/incidents.ts`)

| Export | Tipo / firma | Descripción |
| --- | --- | --- |
| `incidents` | `Incident[]` | Registro de producción validado desde `src/data/incidents.json` y ordenado por `incidentDate` descendente. |
| `parseIncidents` | `(input: unknown) => Incident[]` | Valida el arreglo completo, acumula todos los errores y devuelve una copia ordenada sin mutar la entrada. Lanza `Error("Invalid incident data: ...")` si hay problemas. |
| `filterIncidents` | `(items: readonly Incident[], filters?: IncidentFilters) => Incident[]` | Filtra y busca sin mutar ni reordenar la lista recibida. |
| `STATUS_LABELS` | `Record<IncidentStatus, string>` | Etiquetas en español para la UI: `Verificado`, `En verificación`, `No verificado`. |

### Campos de `Incident`

| Campo | Tipo | Obligatorio | Regla |
| --- | --- | --- | --- |
| `slug` | `string` | Sí | Kebab-case en minúsculas: `^[a-z0-9]+(?:-[a-z0-9]+)*$`. Único en todo el registro. |
| `organization` | `string` | Sí | Texto no vacío, sin espacios al inicio o al final. Organización afectada (ficticia en pruebas). |
| `title` | `string` | Sí | Texto no vacío, sin espacios alrededor. |
| `incidentDate` | `string` | Sí | Fecha real en formato `YYYY-MM-DD` (se rechazan fechas imposibles como `2024-02-30`). |
| `publishedDate` | `string` | Sí | Fecha real `YYYY-MM-DD`, no anterior a `incidentDate`. |
| `summary` | `string` | Sí | Texto no vacío, sin espacios alrededor. |
| `sector` | `string` | Sí | Texto no vacío, sin espacios alrededor (por ejemplo `Salud`, `Educación`, `Gobierno`). |
| `type` | `string` | Sí | Texto no vacío, sin espacios alrededor (por ejemplo `Phishing`, `Ransomware`). |
| `status` | `IncidentStatus` | Sí | `verificado`, `en-verificacion` o `no-verificado`. |
| `publicAlertId` | `string` | Para `en-verificacion` y `no-verificado` | UUIDv4 en minúsculas, único en el catálogo. Los registros verificados no lo necesitan. |
| `affectedPeople` | `number` | No | Entero no negativo (incluye `0`). Si no se conoce, se omite la clave. |
| `compromisedData` | `string[]` | Sí | Arreglo no vacío de textos no vacíos, sin espacios alrededor y sin duplicados. |
| `sources` | `{ label: string; url: string }[]` | Sí | Arreglo no vacío. `label` es texto no vacío sin espacios alrededor; `url` es una URL absoluta `http` o `https`. |

Se rechazan claves desconocidas tanto en el incidente como en cada fuente.

### Estados de verificación

| Valor | Etiqueta UI (`STATUS_LABELS`) |
| --- | --- |
| `verificado` | `Verificado` |
| `en-verificacion` | `En verificación` |
| `no-verificado` | `No verificado` |

## Reglas de validación y errores

- La raíz debe ser un arreglo (`$: expected an array`).
- Cada elemento debe ser un objeto; los errores usan la ruta `[índice].campo` (por ejemplo `[0].slug`, `[1].sources[0].url`).
- Se acumulan todos los problemas y se lanza un único `Error` con el prefijo `Invalid incident data: ` y los problemas separados por `; `.
- Las URL de fuentes deben ser absolutas `http://` o `https://`. Se rechazan `javascript:`, `data:`, `file:`, `ftp:`, rutas relativas y URLs malformadas, con espacios o con credenciales incrustadas.
- `parseIncidents` no muta la entrada ni el registro exportado; ante un error, `incidents` permanece intacto.

## Orden y búsqueda/filtros (S4)

`parseIncidents` ordena por `incidentDate` descendente; en empate, por `publishedDate` descendente y luego `slug` ascendente.

`filterIncidents(items, filters)` aplica todos los filtros con AND y conserva el orden recibido:

| Filtro | Comportamiento |
| --- | --- |
| `query` | Búsqueda de subtexto sin distinguir mayúsculas ni tildes sobre `title`, `organization`, `summary`, `sector`, `type` y `compromisedData`. Se ignora si está vacío o solo tiene espacios. |
| `sector` | Coincidencia exacta; se ignora si es cadena vacía. |
| `type` | Coincidencia exacta; se ignora si es cadena vacía. |
| `status` | Coincidencia exacta con un estado válido; se ignora si es cadena vacía. |
| `from` | Fecha `YYYY-MM-DD`; incluye incidentes desde esa fecha. |
| `to` | Fecha `YYYY-MM-DD`; incluye incidentes hasta esa fecha. |

Las fechas `from`/`to` inválidas lanzan `Error("Invalid filter date: ...")`. Un rango con `from` posterior a `to` devuelve `[]`.

## Alta de registros verificados

Agrega objetos que cumplan el esquema en `src/data/incidents.json` solo cuando existan fuentes verificables. `incidents` se valida al importar el módulo: un JSON inválido hace fallar la carga y el build.

`organizationKind` (`empresa` or `institucion`) and `risk` (`bajo`, `medio`, `alto`, `muy-alto`) are optional. Do not infer missing classifications; an absent risk is not evaluated. Las fichas de señales en verificación o no verificadas se publican únicamente en la sección separada «En verificación», con su estado visible y sin entrar al catálogo verificado, casos graves ni `/estadisticas/`. Su inclusión en los recuentos de portada no las convierte en fichas verificadas.

## Avisos sin verificar

Si se autoriza difundir un aviso sin verificar, genera un UUIDv4 aleatorio una sola vez
(por ejemplo, `node -p "crypto.randomUUID()"`) y guarda el valor en `publicAlertId`
en `src/data/incidents.json`. No lo derives del slug, el título ni de otros datos del
incidente. No lo cambies al editar o reordenar el aviso, ni lo reutilices en otro registro.
La validación del catálogo rechaza los ID ausentes cuando son obligatorios, mal formados o duplicados.

El RSS usa `brechasrd:aviso:<publicAlertId>` como GUID opaco del aviso, etiqueta el título con su
estado y enlaza a `https://brechasrd.com/#registro`. No difunde la ficha, su slug, sus fechas
ni sus fuentes; el registro general solo enumera fichas verificadas. Los avisos verificados
conservan la URL de su ficha como GUID. Este campo no cambia los requisitos de aprobación de ingesta.

## Flujo de fuentes aprobadas y publicación (capa preparada, inactiva)

Preparación para datos reales sin activar ninguna fuente ni inventar incidentes (`docs/authorized-ingestion.md`). Estos módulos son puros y de ejecución en build; no hacen peticiones de red, no escriben archivos y no despliegan nada.

- `src/lib/sources.ts` — `parseSources(input)` valida concesiones de fuentes (`SourceGrant`: `id`, `name`, `owner`, `endpoint` https sin credenciales, `license`, `terms`, `approvedFields`, `maxRequestsPerDay`, `reviewedAt`, `reReviewAt`, e `ingestible` booleano opcional; `false` excluye la fuente de `npm run ingest`). `isSourceActive(source, today)` falla cerrado fuera del periodo de revisión (de `reviewedAt` a `reReviewAt`, ambos inclusive). Valores permitidos de `approvedFields`: `organization`, `organizationKind`, `incidentDate`, `sourceUrls`.
- `src/lib/ingestion.ts`: `parseCandidates(input, sources, today)` acepta solo candidatos con metadatos de organización, fecha y URLs públicas seguras, desde fuentes aprobadas y activas, con los campos aprobados y sin claves desconocidas; rechaza duplicados por `(sourceId, externalId)`. `parseProposals` y `parseApprovals` validan la revisión privada: `reviewMode` (`independent` con revisor distinto del editor y sin `selfCheck`, o `solo` con revisor igual al editor y los 5 `selfCheck` obligatorios), evidencia, caducidad y `approvedIncident` en estado `verificado`. `publishReviewedCandidates(...)` devuelve un `Incident[]` validado para revisar como candidato de publicación y rechaza propuestas sin aprobación, aprobaciones expiradas, texto alterado tras la aprobación, URLs fuera del candidato y duplicados por organización/fecha o slug. La función es pura y nunca modifica `src/data/incidents.json`.
- `npm run review` (`scripts/review-panel.ts`) — panel local privado con token en `127.0.0.1` que aplica el modo unipersonal `solo` con doble comprobación de 5 puntos; tras validar con `publishReviewedCandidates`, escribe de forma atómica `src/data/incidents.json`, guarda el historial privado `.ingest/approvals.json` (`0600`) y elimina la pista usada de `.ingest/leads.json`; no ejecuta build ni despliegue.
- `src/lib/discovery.ts` — descubrimiento privado de leads desde RSS/Atom (metadatos mínimos, filtro por palabras clave, límite diario y rechazo de contenido no seguro); la cola privada `.ingest/leads.json` no se incluye en el bundle público ni en el repositorio.
- Pruebas: `tests/ingestion.test.ts` y `tests/discovery.test.ts` (incluidos en `npm test`).

El descubrimiento de leads en `.ingest/` sigue siendo privado y publicar cualquier ficha nueva requiere revisión y aprobación explícita (`docs/ingestion-research.md`).
