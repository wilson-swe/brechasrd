# Fuentes y adaptadores — Fase 4 (prototipo aislado)

Estado: **prototipo local aislado**, solo con datos sintéticos. No hay fuentes
reales registradas, ni descarga de URLs, ni monitorización, ni escritura en el
catálogo público (`src/data/incidents.json`), en `public/` ni en la base
privada de Fase 3 (`drafts.sqlite`). Tampoco hay publicación automática.

Esta primera unidad cubre los requisitos de usuario:

- «Implementa adaptadores independientes para cada fuente.»
- «Detecta incidentes recientes, evitando noticias antiguas presentadas como nuevas.»
- «Conserva enlaces originales, fechas y evidencias.»
- «No accedas a bases de datos filtradas ni sistemas privados.»

Se implementa **un** adaptador local, puro e independiente para una fuente
sintética JSON (`synthetic-json`), respaldado por un contrato común mínimo.
No se inventa el esquema de producción de una fuente real ni permisos,
licencias o términos de uso.

## Fuentes reales bloqueadas hasta aprobación

Las fuentes reales (RSS, APIs públicas u otras) están bloqueadas hasta que se
apruebe cada una conforme a `docs/authorized-ingestion.md`:

- Debe existir un responsable, endpoint público/API/RSS, permiso o licencia,
  términos revisados, campos permitidos, límites de frecuencia y fecha de
  revisión.
- Una autorización desconocida o expirada debe fallar cerrada.
- No se usan volcados, bases de datos filtradas, anuncios de atacantes con
  información filtrada, paywalls, evasión ni sistemas privados.
- No se guardan cuerpos crudos, HTML, archivos, credenciales ni datos
  personales.
- Cualquier adaptador futuro necesita aprobación explícita, pruebas propias y
  su propia revisión de términos; este prototipo no registra fuentes ni crea
  un registro central de fuentes activas.

Por tanto, este módulo no importa red, filesystem ni SQLite, no consulta
enlaces y solo acepta objetos JSON ya presentes en memoria con dominios
reservados (`.example`, `.test`, `.invalid`, `example.com/.net/.org`). Esto
también impide enlaces a bases filtradas o sistemas privados.

## Archivos del prototipo

- `scripts/phase4/contract.mjs`: contrato común mínimo
  `brechasrd.phase4.adapter.v1`. Exporta `ADAPTER_CONTRACT_VERSION`,
  `CANDIDATE_SCHEMA`, `PHASE3_SYNTHETIC_SCHEMA` y `defineAdapter()`. Todo
  adaptador declara `contract`, `id`, `kind`, `inputSchema`, `profile`
  congelado y `collect(input, options)`. El contrato no registra el adaptador
  ni concede permisos.
- `scripts/phase4/synthetic-json-adapter.mjs`: perfil sintético independiente
  `synthetic-json`, `kind: "synthetic"`, `inputSchema:
  "brechasrd.phase4.synthetic-json.v1"`, `profile.mode: "offline-pure"`,
  `profile.network: false` y ventana de recencia de 30 días. Exporta
  `syntheticJsonAdapter`; `collect` es síncrono, puro y sin estado.
- `tests/phase4-adapter.test.ts`: pruebas públicas con `node:test`, solo
  fixtures sintéticas y dominios reservados.

No hay dependencias nuevas ni cambios en `package.json`, en Fase 3, en el
catálogo público, en la base privada ni en el despliegue.

## Entrada explícita y acotada

Esquema de entrada: `brechasrd.phase4.synthetic-json.v1`. Se rechazan campos
desconocidos en la raíz, en `source` y en cada ítem, además de cuerpos crudos,
HTML, archivos o campos personales como `body`, `html`, `email` o
`contactEmail`. La validación es completa y falla cerrada antes de producir
salida.

```json
{
  "schema": "brechasrd.phase4.synthetic-json.v1",
  "source": {
    "id": "sintetica-actualidad",
    "name": "Fuente Sintética de Prueba",
    "kind": "synthetic",
    "baseUrl": "https://sintetica.example/avisos"
  },
  "items": [
    {
      "itemId": "aviso-001",
      "title": "Phishing simulado contra clínica ficticia",
      "summary": "Resumen sintético para validar un aviso de prueba.",
      "publishedAt": "2026-01-15",
      "url": "https://sintetica.example/avisos/aviso-001",
      "organization": "Clínica Ficticia Norte",
      "evidence": [
        "https://sintetica.example/avisos/aviso-001",
        "https://sintetica.example/evidencias/evidencia-001"
      ]
    }
  ]
}
```

Reglas y límites:

- Raíz: solo `schema`, `source` e `items`; entre 1 y 100 ítems.
- `source`: solo `id` (minúsculas con guiones, hasta 64), `name` (texto
  limpio, hasta 120), `kind` exactamente `synthetic` y `baseUrl` (URL segura,
  hasta 2048).
- Ítem: solo `itemId`, `title`, `summary`, `publishedAt`, `url`,
  `organization` (opcional) y `evidence` (opcional, hasta 10 URLs).
- `itemId` estable y explícito: obligatorio, único en el lote, con patrón
  `^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$`; no se genera a partir del reloj ni del
  título.
- `title` hasta 200, `summary` hasta 1000, `organization` hasta 160: texto
  limpio, sin controles ni espacios extremos.
- `publishedAt` es una fecha real `YYYY-MM-DD` y se conserva como fecha
  original de publicación.
- Todas las URLs (`baseUrl`, `url`, `evidence`) son `http(s)`, sin
  credenciales, espacios ni controles, de hasta 2048 caracteres y con dominio
  reservado. Se conserva el enlace original tal como se recibió.
- Las evidencias son solo enlaces seguros de dominio reservado; se conservan
  en su orden y sin inventar evidencias ausentes.

## Reloj explícito y recencia

El adaptador no lee el reloj del sistema. `collect(input, { now })` exige un
reloj explícito `now` en formato `YYYY-MM-DD`; cualquier opción faltante,
inválida o desconocida rechaza el lote.

La recencia se calcula siempre desde `publishedAt` original en UTC, con ventana
inclusiva de **30 días** (`profile.recencyWindowDays`):

- `publishedAt` igual a `now` o hasta 30 días anterior: aceptado.
- `publishedAt` a 31 días o más de antigüedad: rechazado como noticia antigua
  presentada como nueva.
- `publishedAt` posterior a `now`: rechazado como fecha futura.
- Si un solo ítem falla validación o recencia, se rechaza el lote completo y no
  hay salida parcial.

## Salida y frontera explícita con Fase 3

Éxito:

```js
import { syntheticJsonAdapter } from "./scripts/phase4/synthetic-json-adapter.mjs";

const result = syntheticJsonAdapter.collect(input, { now: "2026-01-20" });
if (result.ok) {
  console.log(result.phase3Fixture); // lote compatible con Fase 3
}
```

`result` contiene `ok: true`, `contract`, `adapterId`, `schema:
"brechasrd.phase4.candidates.v1"`, `evaluatedAt`, `source`, `issues: []`,
`items` y `phase3Fixture`.

- `items` conserva en cada candidato `itemId`, `sourceId`, `title`, `summary`,
  `organization`, `publishedAt` original, `url` original, `evidence` y
  `provenance` (contrato, adaptador, esquema de entrada, `sourceId`,
  `sourceBaseUrl`, `originalUrl`, `originalPublishedAt` y `evaluatedAt`). No
  incluye cuerpo crudo ni datos personales.
- `phase3Fixture` es la frontera explícita hacia Fase 3: un lote exacto
  `brechasrd.phase3.synthetic.v1` que `parseSyntheticBatch` acepta y que puede
  entregarse manualmente como fixture a Fase 3. Fase 3 no acepta campos
  desconocidos, por lo que `phase3Fixture` proyecta solo los campos permitidos
  y no incluye `evidence` ni `provenance`; esos metadatos permanecen en
  `result.items`. El adaptador no ingiere, no escribe `drafts.sqlite`, no
  modifica el catálogo público y no publica nada automáticamente.

Rechazo: `{ ok: false, contract, adapterId, issues }`, sin `source`, `items`
ni `phase3Fixture`. Los diagnósticos son mensajes estáticos con ruta y motivo
(por ejemplo `$.items[0].url: ...`) y nunca repiten valores de entrada,
contenido crudo ni URLs rechazadas. Al ser una función pura, las llamadas
rechazadas (incluidas fechas futuras o antiguas) no dejan estado, archivos ni
contadores para llamadas posteriores.

## Pruebas

Pruebas públicas, aisladas y solo con fixtures sintéticas:

```bash
node --test tests/phase4-adapter.test.ts
```

Cubren contrato mínimo, campos permitidos y límites, dominios reservados, ids
estables, diagnósticos saneados, reloj explícito, límites inclusivos de 30
días y año bisiesto, rechazo de fechas futuras/antiguas, replay determinista
sin mutar la entrada, ausencia de estado tras rechazos y frontera hacia Fase 3
sin tocar el catálogo público.
