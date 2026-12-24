# Esquema de incidentes

Capa de datos del registro público de BrechasRD.com (T2, S3–S4, S6).

- Archivo de datos: `src/data/incidents.json` (arreglo JSON).
- Validador y helpers: `src/lib/incidents.ts` (TypeScript, sin dependencias externas).
- Pruebas: `tests/data.test.ts` (`node --test tests/data.test.ts`, Node 24 con type stripping nativo y `node:test`).

## Estado actual del registro (S3)

`src/data/incidents.json` contiene `[]`. No hay incidentes, estadísticas ni organizaciones afectadas inventadas. Con el arreglo vacío, `incidents` es `[]` y la UI debe mostrar un estado vacío profesional. Los ejemplos de las pruebas usan organizaciones y fuentes ficticias (`example.org`) y nunca personas reales.

No publiques datos personales filtrados ni enlaces de descarga a bases de datos comprometidas (S7): las fuentes deben apuntar a reportes, avisos o comunicados legítimos.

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

`organizationKind` (`empresa` or `institucion`) and `risk` (`bajo`, `medio`, `alto`, `muy-alto`) are optional. Do not infer missing classifications; an absent risk is not evaluated. Drafts must not enter the public dataset or client bundle.
