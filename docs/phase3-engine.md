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

Crear un directorio privado fuera del repositorio con permisos `0700`:

```bash
mkdir -m 700 "$HOME/brechasrd-phase3-privado"
```

Inicializar la base privada (archivo `drafts.sqlite`, modo `0600`):

```bash
node scripts/phase3/cli.mjs init --dir "$HOME/brechasrd-phase3-privado"
```

Ingerir un lote sintético JSON:

```bash
node scripts/phase3/cli.mjs ingest \
  --dir "$HOME/brechasrd-phase3-privado" \
  --input ruta/fixture-sintetica.json
```

Listar borradores privados en JSONL (orden determinista por `sourceId` e
`itemId`):

```bash
node scripts/phase3/cli.mjs list --dir "$HOME/brechasrd-phase3-privado"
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
  automáticamente.
- **Escritura:** cada lote usa una transacción `BEGIN IMMEDIATE`; si algo falla,
  no cambia datos ni contadores. Todas las filas nacen con `status = 'draft'`
  y la base tiene un `CHECK` que rechaza otros estados.

## Seguridad del estado privado

- `--dir` es obligatorio; no hay ruta por defecto ni variable de entorno.
- El directorio debe existir, ser real (no symlink), pertenecer al usuario y
  tener exactamente permisos `0700`.
- Se rechaza cualquier ruta dentro del repositorio, de cualquier checkout o
  worktree Git (marcador `.git` archivo o directorio), `public/` o build; se
  validan `realpath`, contención de rutas y symlinks.
- `drafts.sqlite` debe ser un archivo regular `0600`, del usuario, con un solo
  enlace dentro de ese directorio; symlinks, enlaces duros, permisos amplios o
  archivos de otro dueño se rechazan antes de abrirlo.
- `init` es el único comando que crea el esquema. `list` abre SQLite en solo
  lectura y tanto `list` como `ingest` rechazan una base no inicializada sin
  crear esquema ni escribir.
- No se escribe nada fuera del directorio privado.

## Pruebas

Pruebas públicas del CLI con fixtures aisladas en el directorio temporal del
sistema:

```bash
node --test tests/phase3-engine.test.ts
```
