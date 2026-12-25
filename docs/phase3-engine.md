# Motor privado de borradores — Fase 3

Estado: implementación local mínima para datos **exclusivamente sintéticos**.
Cubre S2 (motor de detección, clasificación, deduplicación y almacenamiento
privado), S4 (sin dependencias ni IA de pago) y S6 (sin publicar incidentes
reales ni desplegar). No incluye investigación de fuentes (S3), aprobación
editorial ni integración con el catálogo público.

## Requisitos y límites actuales

- Requiere Node.js 24 (`>=24 <25`). Usa `node:sqlite`, que Node 24 marca como
  API experimental; no hay dependencias externas.
- Funciona sin red: no descarga URLs, no consulta fuentes y no envía datos.
- Solo acepta fixtures con el esquema `brechasrd.phase3.synthetic.v1` y dominios
  reservados (`.example`, `.test`, `.invalid`, `example.com/.net/.org`).
- No existe ruta de aprobación, publicación, exportación al catálogo ni fetch en
  vivo. `src/data/incidents.json`, `public/` y el build no se modifican.
- No guarda resúmenes, cuerpos, HTML ni contenido crudo: solo metadatos
  saneados con procedencia del origen y el `itemId`.
- No uses datos reales, de medios reales ni personales en las fixtures.

## Comandos

Invoca el CLI desde la raíz del repositorio o desde un `cwd` neutral no
relacionado (por ejemplo, un directorio temporal vacío que no contenga el
estado privado). Crea el directorio privado **fuera del árbol** del
repositorio y fuera del `cwd` desde el que ejecutes, con permisos `0700`:

```bash
PRIVATE_DIR=/ruta/privada/brechasrd-phase3
mkdir -m 700 "$PRIVATE_DIR"
```

Inicializar la base privada (archivo `drafts.sqlite`, modo `0600`):

```bash
node scripts/phase3/cli.mjs init --dir "$PRIVATE_DIR"
```

Ingerir un lote sintético JSON:

```bash
node scripts/phase3/cli.mjs ingest \
  --dir "$PRIVATE_DIR" \
  --input ruta/fixture-sintetica.json
```

Listar borradores privados en JSONL (orden determinista por `sourceId` e
`itemId`):

```bash
node scripts/phase3/cli.mjs list --dir "$PRIVATE_DIR"
```

Ayuda en español:

```bash
node scripts/phase3/cli.mjs --help
```

Códigos de salida: `0` correcto, `1` validación o estado privado rechazado, `2`
argumentos inválidos (incluidas opciones repetidas). Los errores no repiten el
contenido crudo de la entrada.

## Esquema sintético de entrada

```json
{
  "schema": "brechasrd.phase3.synthetic.v1",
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
      "summary": "Texto sintético usado solo para detectar y clasificar.",
      "publishedAt": "2026-01-15",
      "url": "https://sintetica.example/avisos/aviso-001",
      "organization": "Clínica Ficticia Norte"
    }
  ]
}
```

Reglas estrictas:

- `schema` exacto; `source.kind` debe ser `synthetic`; `source.id` en
  minúsculas con guiones.
- Todas las URLs deben ser `http(s)` sin credenciales y con dominio reservado.
- `itemId` es obligatorio y único dentro del lote; `organization` es opcional.
- Fechas reales `YYYY-MM-DD`; textos limpios, sin controles ni extremos vacíos.
- Cualquier campo desconocido rechaza el lote completo. La validación ocurre
  antes de abrir una transacción de escritura.

## Detección, taxonomía y deduplicación

- **Detección y tipo:** coincidencia determinista por palabras clave en título
  y resumen. Tipos: `Ransomware`, `Phishing`, `Acceso no autorizado`,
  `Fuga de datos`, `Estafa`, `Malware`; si no hay evidencia, `desconocido`.
- **Sector:** `Salud`, `Educación`, `Gobierno`, `Finanzas`, `Comercio`,
  `Tecnología`; si no hay evidencia, `desconocido`. No se inventan datos
  ausentes.
- **Deduplicación primaria:** clave `(source.id, itemId)`. Repetir el mismo
  lote en otro proceso no inserta filas nuevas y reporta `duplicados`.
- **Pistas secundarias:** misma URL o mismo título normalizado con la misma
  fecha generan una pista (`url_coincidente` o
  `titulo_y_fecha_coincidentes`) en `match_hints`. Nunca fusionan borradores
  automáticamente. Las consultas de deduplicación usan los índices
  `idx_drafts_source_url` (sobre `source_url`) e `idx_drafts_published_at`
  (sobre `published_at`), sin recorrer toda la tabla por cada evento. El orden
  de las pistas es determinista por `(source_id, item_id)` ascendente.
- **Escritura:** cada lote usa una transacción `BEGIN IMMEDIATE`; si algo falla,
  no cambia datos ni contadores. Todas las filas nacen con `status = 'draft'`
  y la base tiene un `CHECK` que rechaza otros estados.

## Concurrencia, bloqueos y esquema

- SQLite serializa las escrituras: `BEGIN IMMEDIATE` toma el bloqueo de
  escritura al inicio y espera de forma acotada hasta 2000 ms (ventana de
  espera ocupada de SQLite) por un escritor concurrente.
- Si otro proceso mantiene la base ocupada más allá de ese límite, el comando
  falla con código 1 y el diagnóstico saneado
  `phase3: contención de escritura en la base privada: otro proceso mantiene la base ocupada; reintente cuando la escritura haya terminado`.
  Esto también aplica a la lectura de validación del esquema bajo un bloqueo
  exclusivo, que se reporta como contención y no como base sin inicializar. No
  se exponen rutas ni contenido de la entrada y no queda ninguna mutación
  parcial: la transacción no se confirma.
- Varios procesos pueden ingerir lotes superpuestos; la idempotencia por
  `(source_id, itemId)` y la transacción evitan filas duplicadas o pérdidas.
- `init` valida el esquema existente antes de informar éxito. La inspección
  previa abre la base en solo lectura: si el archivo es una base ajena,
  incompatible, vacía o corrupta, o si usa un modo de diario no soportado como
  WAL, `init` falla con código 1 y el diagnóstico
  `phase3: base privada incompatible (se requiere esquema phase3-drafts-v1 válido)`
  sin modificar un solo byte ni crear archivos auxiliares (`-wal`/`-shm`). Si
  existe una base `phase3-drafts-v1` legítima (incluida una creada antes de los
  índices), conserva sus datos y añade los índices que falten. La validación
  del esquema y de los índices y la creación de índices faltantes ocurren en
  la misma conexión y transacción `BEGIN IMMEDIATE`; si algo falla se hace
  `ROLLBACK` completo. Una base ya completa se valida en solo lectura y no se
  reescribe ni deja sidecars. Los índices esperados
  (`idx_drafts_source_url` sobre `source_url` e `idx_drafts_published_at`
  sobre `published_at`) deben ser no únicos, no parciales, con una sola clave
  sobre la columna correcta y detalles de clave comparables (`BINARY`,
  dirección ascendente y `key = 1` según `PRAGMA index_xinfo`); si un índice
  con ese nombre existe en otra tabla, usa otra colación o dirección, o tiene
  otra definición, la base se rechaza como incompatible antes de crear
  cualquier índice faltante y sin modificar un solo byte.
- **Inicialización atómica:** si la base no existe, `init` construye una base
  temporal completa (`.drafts.sqlite.init-<pid>-<aleatorio>.tmp`, modo `0600`,
  en el mismo directorio privado) con esquema e índices dentro de una
  transacción, y solo entonces publica `drafts.sqlite` con un enlace duro sin
  sobrescritura (`link` falla con `EEXIST` si el destino ya existe) seguido de
  la eliminación de su nombre temporal. Nunca se expone un `drafts.sqlite`
  vacío o parcial: la base primaria aparece ya completa, y una base de usuario
  existente nunca se sobrescribe ni se elimina. Varios `init` concurrentes
  convergen: uno publica y los demás validan la base compatible ya publicada.
  No hay archivo de bloqueo ni bloqueo obsoleto; los temporales y journals de
  rollback propios (`.drafts.sqlite.init-<pid>-<aleatorio>.tmp` y
  `.tmp-journal`) de procesos muertos se limpian en un `init` posterior, y un
  enlace temporal huérfano de una publicación interrumpida se resuelve sin
  borrar la base primaria. Esa limpieza exige patrón propio, proceso muerto,
  archivo regular `0600` del usuario y ausencia de symlink; nunca elimina
  archivos ajenos, symlinks, temporales de procesos vivos ni sidecars de la
  base publicada. Una interrupción antes de publicar deja como mucho un
  temporal inerte y su journal, nunca una base primaria parcial, y el
  reintento funciona sin tocar bases ajenas.
- Límites: la versión de esquema no cambia (`phase3-drafts-v1`, los índices son
  aditivos); no hay migraciones destructivas, WAL, reintentos automáticos ni
  servicio de fondo. Las bases en WAL se rechazan antes de abrirlas para no
  crear archivos auxiliares. Tras un fallo por contención, reintenta
  manualmente.

## Seguridad del estado privado

- `--dir` es obligatorio; no hay ruta por defecto ni variable de entorno.
- El directorio debe existir, ser real (no symlink), pertenecer al usuario y
  tener exactamente permisos `0700`.
- Se rechazan incondicionalmente, sin excepciones de home ni de entorno, las
  rutas dentro del `REPO_ROOT` real del script, del subárbol del `cwd`
  explícito, de cualquier checkout o worktree Git (marcador `.git` archivo o
  directorio, incluidos checkouts enlazados o ajenos), y de fronteras de
  artefactos públicos/build/servidos: directorios `public`, `dist`, `build` o
  `.astro`, y builds exportados como un `dist` de Astro con `_astro/` e
  `index.html`. Se validan `realpath`, contención de rutas y symlinks. No se
  intenta adivinar hosting arbitrario fuera de esas raíces conocidas. Ejecuta
  desde el repositorio o desde un `cwd` neutral no relacionado y usa un
  directorio privado fuera del árbol.
- `drafts.sqlite` debe ser un archivo regular `0600`, del usuario, con un solo
  enlace dentro de ese directorio; symlinks, enlaces duros, permisos amplios o
  archivos de otro dueño se rechazan antes de abrirlo.
- `init` es el único comando que crea el esquema. `list` abre SQLite en solo
  lectura y tanto `list` como `ingest` rechazan una base no inicializada sin
  crear esquema ni escribir.
- No se escribe nada fuera del directorio privado.

## Backups y restauración: alcance actual

- No existe API ni CLI de backup, snapshot o restore en el motor:
  `scripts/phase3/private-state.mjs` no exporta funciones de snapshot/restore y
  los comandos `snapshot`, `restore` y `backup` se rechazan como inválidos. No
  hay soporte para exportar estado real.
- `tests/phase3-hardening.test.ts` contiene solo pruebas sintéticas aisladas del
  mecanismo `VACUUM INTO ?` de SQLite en directorios temporales `mkdtemp`:
  snapshot en solo lectura de una base `phase3-drafts-v1` sintética, restore en
  un destino privado nuevo y rechazo de origen o instantánea WAL, ajena,
  corrupta, con sobrescritura, symlink, enlace duro o lado WAL del destino, sin
  dejar parciales ni modificar origen o destino.
- Ese experimento no es un backup de producción ni un flujo de restauración
  crash-safe validado, no migra a D1 y no se ha probado con datos reales ni con
  interrupciones del sistema. El backup y restore reales siguen pendientes según
  [`docs/production-operations.md`](production-operations.md).

## Pruebas

Pruebas públicas del CLI con fixtures aisladas en el directorio temporal del
sistema:

```bash
node --test tests/phase3-engine.test.ts tests/phase3-hardening.test.ts tests/phase3-storage-init.test.ts
```
