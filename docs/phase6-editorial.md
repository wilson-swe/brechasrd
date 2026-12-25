# Modelo editorial offline — Fase 6

Estado: modelo puro de transiciones editoriales para **borradores sintéticos**.
Implementa la parte simulada de la hoja de ruta:

- «Revisar incidentes detectados automáticamente.»
- «Editar, aprobar o descartar borradores.»
- «Mantener un historial de decisiones editoriales.»
- «Ningún incidente debe publicarse automáticamente sin aprobación humana.»

Módulo: `scripts/phase6/editorial.mjs` (JavaScript ESM puro, sin dependencias).
Pruebas: `tests/phase6-editorial.test.ts` (`node --test tests/phase6-editorial.test.ts`).

## Límites de esta unidad

Este módulo es una simulación determinista y **no** es un sistema de
publicación ni de control de acceso:

- No hay endpoints, UI, red, base de datos, migraciones, eventos salientes,
  credenciales, servicios de pago ni datos reales.
- No lee ni escribe `src/data/incidents.json`, `public/`, `dist/` ni ninguna
  otra superficie del catálogo público.
- No existe una acción `publish` ni una ruta de publicación automática. El
  estado máximo es `approved`; convertir un borrador aprobado en una ficha
  pública sigue siendo un cambio manual, revisado y validado fuera de este
  módulo.
- El `actor` es una **entrada sintética de simulación**, no autenticación ni
  autorización de producción. El módulo no verifica identidad, sesión,
  permisos, MFA, separación de funciones ni acceso a recursos; solo exige el
  marcador `kind: "synthetic"` para mantener las fixtures alejadas de
  identidades reales.
- `at` es una marca de tiempo UTC proporcionada por la simulación; el módulo no
  consulta el reloj del sistema.
- Todos los borradores de entrada deben declarar `synthetic: true` y usar
  identificadores sintéticos. No uses datos personales, de incidentes reales ni
  contenido sensible en las fixtures.

## Contrato exportado

| Export | Firma | Descripción |
| --- | --- | --- |
| `EDITORIAL_SCHEMA` | `"brechasrd.phase6.editorial.v1"` | Esquema exacto del estado. |
| `DRAFT_STATUSES` | `readonly string[]` | `pending_review`, `reviewed`, `approved`, `discarded`. |
| `EDITORIAL_ACTIONS` | `readonly string[]` | `review`, `edit`, `approve`, `discard`. |
| `createEditorialState` | `(drafts) => state` | Valida borradores sintéticos y crea un estado inmutable con revisión `1` y estado `pending_review`. Lanza `Error("borrador sintético inválido: ...")` sin incluir el contenido de la entrada. |
| `applyEditorialAction` | `(state, action) => result` | Aplica una transición pura. Devuelve `{ ok: true, state, event }` o `{ ok: false, error: { code, message } }`. No muta `state` ni `action`; los objetos devueltos están congelados. |

Entrada de borrador para `createEditorialState`:

```json
{
  "draftId": "aviso-sintetico-001",
  "synthetic": true,
  "title": "Phishing simulado contra clínica ficticia",
  "summary": "Resumen sintético de prueba sin datos personales.",
  "organization": "Clínica Ficticia Norte"
}
```

Campos obligatorios: `draftId`, `synthetic`, `title`, `summary`. `organization`
es opcional (`null` o texto limpio). Se rechazan claves desconocidas, incluidos
`status`, `review`, `approval` y `revision` iniciales. Límites: `draftId` en
minúsculas con guiones y hasta 64 caracteres; `title` hasta 200; `summary`
hasta 1000; `organization` hasta 160. Todos los textos deben ser no vacíos, sin
espacios en los extremos ni caracteres de control.

## Estado y transiciones

Cada borrador en el estado tiene:

```json
{
  "draftId": "aviso-sintetico-001",
  "synthetic": true,
  "title": "Phishing simulado contra clínica ficticia",
  "summary": "Resumen sintético de prueba sin datos personales.",
  "organization": "Clínica Ficticia Norte",
  "revision": 1,
  "status": "pending_review",
  "review": null,
  "approval": null
}
```

`review` y `approval`, cuando existen, son
`{ "revision": <número>, "actorId": "<id>", "at": "<UTC>" }` y siempre deben
corresponder a la `revision` vigente del borrador.

Acciones comunes: `type`, `draftId`, `expectedRevision` (entero positivo),
`actor` (`{ id, kind: "synthetic" }`) y `at` (`YYYY-MM-DDTHH:mm:ssZ` UTC real).
`edit` añade `changes`. Se rechazan claves desconocidas en la acción, el actor y
los cambios.

| Acción | Estados de origen permitidos | Efecto | Revisión |
| --- | --- | --- | --- |
| `review` | `pending_review`, `reviewed` | Registra revisión en la revisión actual y pasa a `reviewed`. Re-revisar en `reviewed` actualiza la revisión registrada. | Igual |
| `edit` | `pending_review`, `reviewed`, `approved` | Aplica cambios a `title`, `summary` y/o `organization`, incrementa la revisión, vuelve a `pending_review` y limpia `review` y `approval`. | `+1` |
| `approve` | `reviewed` con revisión vigente | Registra aprobación en la revisión actual y pasa a `approved`. Sin revisión vigente falla con `REVIEW_REQUIRED`. | Igual |
| `discard` | `pending_review`, `reviewed`, `approved` | Descarte explícito y terminal: pasa a `discarded`, limpia `review` y `approval`. | Igual |

Reglas de revisión y obsolescencia:

- Toda acción exige `expectedRevision === draft.revision`; si no coincide se
  rechaza con `STALE_REVISION` sin cambiar el estado ni añadir eventos.
- Una revisión o aprobación anterior queda ligada a su `revision`. Cualquier
  edición incrementa la revisión y borra ambas, por lo que aprobar sin una
  nueva revisión falla con `REVIEW_REQUIRED`.
- `discarded` es terminal: cualquier acción posterior falla con
  `INVALID_TRANSITION`. Un borrador `approved` tampoco admite `review` ni otra
  aprobación; solo `edit` (que invalida la aprobación) o `discard`.
- `edit.changes` debe ser un objeto no vacío con al menos un campo permitido y
  un cambio real de valor; las claves desconocidas, valores inválidos o
  ediciones sin efecto fallan con `INVALID_CHANGES`.

## Historial de auditoría

Cada transición aceptada añade un evento en `state.audit` y lo devuelve en
`result.event`. Los eventos son estructurados, ordenados por `sequence`
contigua desde `1` y contienen solo metadatos permitidos:

```json
{
  "sequence": 2,
  "action": "edit",
  "draftId": "aviso-sintetico-001",
  "actor": { "id": "synthetic-editor-1", "kind": "synthetic" },
  "at": "2026-02-01T10:05:00Z",
  "revisionBefore": 1,
  "revisionAfter": 2,
  "statusBefore": "reviewed",
  "statusAfter": "pending_review",
  "changedFields": ["summary", "title"]
}
```

- `changedFields` está vacío salvo en `edit`, donde lista en orden canónico
  (`organization`, `summary`, `title`) solo los nombres de campos modificados.
- El evento nunca incluye `title`, `summary`, `organization`, motivos, notas
  libres, contenido crudo ni el valor anterior o nuevo de un campo.
- Las acciones rechazadas no añaden eventos, no incrementan `sequence` y no
  modifican el estado; el llamador conserva el estado anterior.
- El estado se valida en cada llamada (esquema, borradores, vínculos de
  revisión/aprobación y auditoría); un estado mal formado devuelve
  `INVALID_STATE`.

## Códigos de error

| Código | Motivo |
| --- | --- |
| `INVALID_STATE` | Estado ausente, mal formado o con vínculos/auditoría inconsistentes. |
| `INVALID_ACTION` | Acción no objeto, tipo desconocido (incluido `publish`), campos faltantes o claves desconocidas. |
| `INVALID_ACTOR` | Actor mal formado, con claves extra o `kind` distinto de `synthetic`. |
| `INVALID_TIMESTAMP` | `at` no es una marca UTC real `YYYY-MM-DDTHH:mm:ssZ`. |
| `DRAFT_NOT_FOUND` | `draftId` válido pero inexistente en el estado. |
| `STALE_REVISION` | `expectedRevision` no coincide con la revisión vigente. |
| `REVIEW_REQUIRED` | `approve` sin `review` vigente de la revisión actual. |
| `INVALID_TRANSITION` | Acción no permitida desde el estado actual (por ejemplo, sobre `discarded`). |
| `INVALID_CHANGES` | `changes` vacío, con claves/valores inválidos o sin efecto. |

## Ejemplo mínimo

```js
import {
  applyEditorialAction,
  createEditorialState,
} from "./scripts/phase6/editorial.mjs";

const actor = { id: "synthetic-editor-1", kind: "synthetic" };
const reviewer = { id: "synthetic-reviewer-1", kind: "synthetic" };
let state = createEditorialState([
  {
    draftId: "aviso-sintetico-001",
    synthetic: true,
    title: "Phishing simulado contra clínica ficticia",
    summary: "Resumen sintético de prueba sin datos personales.",
  },
]);

const reviewed = applyEditorialAction(state, {
  type: "review",
  draftId: "aviso-sintetico-001",
  expectedRevision: 1,
  actor: reviewer,
  at: "2026-02-01T10:00:00Z",
});
if (!reviewed.ok) throw new Error(reviewed.error.message);
state = reviewed.state;

const approved = applyEditorialAction(state, {
  type: "approve",
  draftId: "aviso-sintetico-001",
  expectedRevision: 1,
  actor,
  at: "2026-02-01T10:10:00Z",
});
if (!approved.ok) throw new Error(approved.error.message);
// approved.state.drafts[0].status === "approved"; no existe publicación automática.
```

## Verificación

```bash
node --test tests/phase6-editorial.test.ts
npm test
```
