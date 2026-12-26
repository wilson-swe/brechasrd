import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseLeads, type Lead } from "../src/lib/discovery.ts";
import {
  isCleanString,
  isValidIsoDate,
  isValidSourceUrl,
  parseIncidents,
  type Incident,
} from "../src/lib/incidents.ts";
import {
  parseApprovals,
  publishReviewedCandidates,
  SELF_CHECK_ITEMS,
  SELF_CHECK_LABELS,
  type ReviewApproval,
  type SelfCheckItem,
} from "../src/lib/ingestion.ts";
import {
  parseSources,
  type SourceGrant,
} from "../src/lib/sources.ts";

const MAX_BODY_BYTES = 64 * 1024;
const MAX_ID_LENGTH = 300;
const MAX_SHORT_FIELD_LENGTH = 500;
const MAX_LONG_FIELD_LENGTH = 5000;
const MAX_URL_LENGTH = 2048;
const MAX_COMPROMISED_DATA_LENGTH = 2000;
const SELF_CHECK_SET = new Set<string>(SELF_CHECK_ITEMS);

interface PanelPaths {
  privateDir: string;
  leadsPath: string;
  sourcesPath: string;
  approvalsPath: string;
  incidentsPath: string;
}

export interface ReviewPanelOptions {
  rootDir?: string;
  token?: string;
}

export interface ReviewPanelServer {
  server: Server;
  token: string;
}

function panelPaths(rootDir: string): PanelPaths {
  const privateDir = join(rootDir, ".ingest");
  return {
    privateDir,
    leadsPath: join(privateDir, "leads.json"),
    sourcesPath: join(privateDir, "sources.json"),
    approvalsPath: join(privateDir, "approvals.json"),
    incidentsPath: join(rootDir, "src", "data", "incidents.json"),
  };
}

const PUBLISHED_MESSAGE =
  "Caso publicado en src/data/incidents.json. Ejecuta npm run build para verlo y luego revisa, commitea y despliega.";

const STYLES = `
  :root {
    color-scheme: dark;
    --paper: #101215;
    --ink: #f5f1ec;
    --muted: #b8bec7;
    --line: #353b45;
    --blue: #002d62;
    --red: #ce1126;
    --ok: #2f9e6b;
    --focus: #5d9deb;
    --surface: color-mix(in srgb, var(--ink) 4%, var(--paper));
    --control-bg: color-mix(in srgb, var(--ink) 3%, var(--paper));
  }
  @media (prefers-color-scheme: light) {
    :root {
      color-scheme: light;
      --paper: #fcfaf7;
      --ink: #171d27;
      --muted: #4d5666;
      --line: #a5abb5;
      --blue: #002d62;
      --red: #ce1126;
      --ok: #2f9e6b;
      --focus: #5d9deb;
    }
  }
  * { box-sizing: border-box; }
  html { background: var(--paper); }
  body {
    margin: 0;
    padding: clamp(1rem, 4vw, 2rem);
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    font-size: 0.9375rem;
    line-height: 1.5;
    color: var(--ink);
    background: var(--paper);
  }
  main { max-width: 56rem; margin: 0 auto; }
  h1, h2, h3 {
    font-family: Georgia, "Times New Roman", serif;
    font-weight: 400;
    line-height: 1.15;
    letter-spacing: -0.01em;
    color: var(--ink);
  }
  h1 { font-size: clamp(1.75rem, 4vw, 2.35rem); margin: 0 0 0.75rem; }
  h2 {
    font-size: clamp(1.25rem, 2.5vw, 1.5rem);
    margin: 2rem 0 0.9rem;
    padding-bottom: 0.45rem;
    border-bottom: 1px solid var(--line);
  }
  h3 { font-size: 1.2rem; margin: 0 0 0.5rem; }
  p { margin: 0 0 1rem; }
  .panel-header { margin: 0 0 1.25rem; }
  .panel-header h1 { margin-bottom: 0.6rem; }
  .lede { max-width: 68ch; color: var(--muted); margin: 0; }
  .record-meta {
    margin: 0 0 1.5rem;
    padding: 0.7rem 0.9rem;
    border: 1px solid var(--line);
    border-left: 4px solid var(--blue);
    border-radius: 4px;
    background: var(--surface);
    color: var(--muted);
    font-size: 0.9375rem;
  }
  .empty {
    margin: 0;
    padding: 1.25rem;
    border: 1px dashed var(--line);
    border-radius: 4px;
    background: var(--surface);
    color: var(--muted);
  }
  .banner {
    margin: 0 0 1rem;
    padding: 0.9rem 1rem;
    border: 1px solid color-mix(in srgb, var(--red) 55%, var(--line));
    border-left: 4px solid var(--red);
    border-radius: 4px;
    background: color-mix(in srgb, var(--red) 14%, var(--paper));
    color: var(--ink);
  }
  .banner.ok {
    border-color: color-mix(in srgb, var(--ok) 55%, var(--line));
    border-left-color: var(--ok);
    background: color-mix(in srgb, var(--ok) 14%, var(--paper));
  }
  .banner pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  .banner code { padding: 0; border: 0; background: transparent; }
  article.lead-card {
    margin: 0 0 1.5rem;
    padding: clamp(1rem, 3vw, 1.5rem);
    border: 1px solid var(--line);
    border-radius: 4px;
    background: var(--surface);
  }
  .lead-header {
    margin: 0 0 1.1rem;
    padding: 0 0 0.9rem;
    border-bottom: 1px solid var(--line);
  }
  .meta {
    margin: 0;
    color: var(--muted);
    font-size: 0.9375rem;
    line-height: 1.55;
  }
  .meta strong { color: var(--ink); font-weight: 600; }
  form { display: grid; gap: 0.9rem; min-width: 0; }
  .grid {
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
  }
  .grid > * { min-width: 0; }
  label {
    display: grid;
    gap: 0.35rem;
    min-width: 0;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--muted);
  }
  input, select, textarea {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 0.5rem 0.65rem;
    font: inherit;
    font-size: 1rem;
    font-weight: 400;
    line-height: 1.35;
    color: var(--ink);
    background: var(--control-bg);
    border: 1px solid var(--line);
    border-radius: 4px;
    transition: border-color 160ms ease, background-color 160ms ease;
  }
  input::placeholder, textarea::placeholder { color: var(--muted); opacity: 0.8; }
  input:hover, select:hover, textarea:hover { border-color: var(--muted); }
  textarea { min-height: 7rem; padding-top: 0.55rem; resize: vertical; }
  select { padding-right: 2rem; }
  fieldset {
    margin: 0;
    padding: 1rem;
    min-width: 0;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: var(--control-bg);
    display: grid;
    gap: 0.25rem;
  }
  legend {
    padding: 0 0.35rem;
    font-family: Georgia, "Times New Roman", serif;
    font-size: 1.05rem;
    color: var(--ink);
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-height: 44px;
    padding: 0.3rem 0.45rem;
    border-radius: 4px;
    font-size: 0.9375rem;
    font-weight: 400;
    color: var(--ink);
    cursor: pointer;
    transition: background-color 160ms ease;
  }
  .check:hover { background: color-mix(in srgb, var(--ink) 6%, transparent); }
  .check input[type="checkbox"] {
    flex: none;
    width: 1.25rem;
    height: 1.25rem;
    min-height: 0;
    margin: 0;
    padding: 0;
    accent-color: var(--red);
  }
  button {
    justify-self: start;
    min-height: 48px;
    padding: 0.75rem 1.25rem;
    font: inherit;
    font-weight: 700;
    line-height: 1.2;
    color: #ffffff;
    background: var(--red);
    border: 1px solid transparent;
    border-radius: 4px;
    cursor: pointer;
    transition: background-color 160ms ease;
  }
  button:hover { background: color-mix(in srgb, var(--red) 86%, #000000); }
  button:active { background: color-mix(in srgb, var(--red) 78%, #000000); }
  a {
    color: var(--ink);
    text-decoration: underline;
    text-decoration-color: var(--red);
    text-underline-offset: 0.15em;
    overflow-wrap: anywhere;
  }
  a:hover { text-decoration-thickness: 2px; }
  code {
    padding: 0.1em 0.35em;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: var(--control-bg);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.9em;
    overflow-wrap: anywhere;
  }
  :focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
  button:focus:not(:focus-visible), a:focus:not(:focus-visible),
  .check input:focus:not(:focus-visible) { outline: none; }
  .status-page { max-width: 44rem; }
  .status-page h1 { margin-bottom: 1rem; }
  .status-page .banner { margin-bottom: 1.25rem; }
  .back { margin: 1.25rem 0 0; }
  .back-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    padding: 0.5rem 0.9rem;
    border: 1px solid var(--line);
    border-radius: 4px;
    color: var(--ink);
    font-weight: 600;
    text-decoration: none;
    transition: border-color 160ms ease, background-color 160ms ease;
  }
  .back-link:hover {
    border-color: var(--muted);
    background: color-mix(in srgb, var(--ink) 6%, transparent);
  }
  @media (max-width: 420px) {
    button { justify-self: stretch; width: 100%; }
    .status-page h1 { margin-bottom: 0.85rem; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      transition: none !important;
      animation: none !important;
      scroll-behavior: auto !important;
    }
  }
`;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Error desconocido";
}

function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * 86400000)
    .toISOString()
    .slice(0, 10);
}

function tokenMatches(
  expectedToken: string,
  candidate: string | null | undefined,
): boolean {
  if (!candidate) return false;
  const expected = Buffer.from(expectedToken);
  const received = Buffer.from(candidate);
  return (
    expected.length === received.length &&
    timingSafeEqual(expected, received)
  );
}

function loadLeads(paths: PanelPaths): Lead[] {
  if (!existsSync(paths.leadsPath)) return [];
  const raw = readFileSync(paths.leadsPath, "utf8").trim();
  if (raw.length === 0) return [];
  return parseLeads(JSON.parse(raw));
}

function loadSources(paths: PanelPaths): SourceGrant[] {
  if (!existsSync(paths.sourcesPath)) {
    throw new Error(
      `Falta el registro privado de fuentes aprobadas (${paths.sourcesPath}).`,
    );
  }
  return parseSources(JSON.parse(readFileSync(paths.sourcesPath, "utf8")));
}

function loadExistingIncidents(paths: PanelPaths): Incident[] {
  if (!existsSync(paths.incidentsPath)) return [];
  return parseIncidents(JSON.parse(readFileSync(paths.incidentsPath, "utf8")));
}

function loadApprovalsHistory(paths: PanelPaths): ReviewApproval[] {
  if (!existsSync(paths.approvalsPath)) return [];
  return parseApprovals(JSON.parse(readFileSync(paths.approvalsPath, "utf8")));
}

interface FileUpdate {
  path: string;
  value: unknown;
  mode: number;
}

interface PreparedUpdate {
  update: FileUpdate;
  temporary: string;
  snapshot: { existed: boolean; content?: Buffer; mode?: number };
  renamed: boolean;
}

class CommitRollbackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CommitRollbackError";
  }
}

function commitJsonFiles(updates: FileUpdate[]): void {
  const suffix = `${process.pid}.${randomBytes(6).toString("hex")}`;
  const prepared: PreparedUpdate[] = [];
  try {
    for (const update of updates) {
      const temporary = `${update.path}.${suffix}.tmp`;
      const entry: PreparedUpdate = {
        update,
        temporary,
        snapshot: { existed: false },
        renamed: false,
      };
      prepared.push(entry);
      writeFileSync(temporary, `${JSON.stringify(update.value, null, 2)}\n`, {
        mode: update.mode,
      });
    }

    try {
      for (const entry of prepared) {
        if (existsSync(entry.update.path)) {
          const stats = statSync(entry.update.path);
          if (!stats.isFile()) {
            throw new Error(
              `La ruta ${entry.update.path} no es un archivo regular.`,
            );
          }
          entry.snapshot = {
            existed: true,
            content: readFileSync(entry.update.path),
            mode: stats.mode & 0o777,
          };
        }
        renameSync(entry.temporary, entry.update.path);
        entry.renamed = true;
      }
    } catch (error) {
      let rollbackError: unknown;
      for (const entry of [...prepared].reverse()) {
        if (!entry.renamed) continue;
        try {
          if (entry.snapshot.existed && entry.snapshot.content !== undefined) {
            writeFileSync(entry.update.path, entry.snapshot.content, {
              mode: entry.snapshot.mode,
            });
          } else {
            unlinkSync(entry.update.path);
          }
        } catch (rollbackFailure) {
          rollbackError ??= rollbackFailure;
        }
      }
      if (rollbackError) {
        throw new CommitRollbackError(
          `No se pudo guardar la publicación (${errorMessage(error)}) y tampoco se pudo revertir el cambio (${errorMessage(rollbackError)}). El registro puede haber quedado parcialmente modificado.`,
        );
      }
      throw error;
    }
  } finally {
    for (const entry of prepared) {
      if (!existsSync(entry.temporary)) continue;
      try {
        unlinkSync(entry.temporary);
      } catch {
        // La limpieza del temporal no debe ocultar el error original.
      }
    }
  }
}

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${STYLES}</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>
`;
}

function backLink(token: string): string {
  return `<p class="back"><a class="back-link" href="/?token=${escapeHtml(encodeURIComponent(token))}">Volver al panel</a></p>`;
}

function renderForbidden(): string {
  return page(
    "403 · Panel privado",
    `<section class="status-page">
<h1>403 · Acceso denegado</h1>
</section>`,
  );
}

function renderErrorPage(token: string | null, message: string): string {
  const back = token ? backLink(token) : "";
  return page(
    "Error · Panel privado",
    `<section class="status-page">
<h1>No se pudo publicar</h1>
<div class="banner" role="alert"><pre><code>${escapeHtml(message)}</code></pre></div>
${back}
</section>`,
  );
}

function renderSuccessPage(token: string, message: string): string {
  return page(
    "Caso publicado · Panel privado",
    `<section class="status-page">
<h1>Caso publicado</h1>
<div class="banner ok" role="status">${escapeHtml(message)}</div>
${backLink(token)}
</section>`,
  );
}

function renderLeadForm(
  token: string,
  lead: Lead,
  sourceName: string,
  today: string,
  index: number,
): string {
  const titleId = `lead-title-${index}`;
  const checks = SELF_CHECK_ITEMS.map(
    (item) => `<label class="check"><input type="checkbox" name="selfCheck" value="${escapeHtml(item)}"> ${escapeHtml(SELF_CHECK_LABELS[item])}</label>`,
  ).join("\n");
  return `<article class="lead-card" aria-labelledby="${titleId}">
<header class="lead-header">
<h3 id="${titleId}">${escapeHtml(lead.title)}</h3>
<p class="meta">
<strong>Fuente:</strong> ${escapeHtml(sourceName)} ·
<strong>Fecha:</strong> ${escapeHtml(lead.publishedDate ?? "sin fecha")} ·
<strong>Enlace original:</strong>
<a href="${escapeHtml(lead.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(lead.url)}</a>
</p>
</header>
<form method="post" action="/approve?token=${escapeHtml(encodeURIComponent(token))}">
<input type="hidden" name="sourceId" value="${escapeHtml(lead.sourceId)}">
<input type="hidden" name="externalId" value="${escapeHtml(lead.externalId)}">
<div class="grid">
<label>Slug<input type="text" name="slug"></label>
<label>Organización<input type="text" name="organization" value=""></label>
<label>Titular<input type="text" name="title"></label>
<label>Fecha del incidente<input type="date" name="incidentDate"></label>
<label>Fecha de publicación<input type="date" name="publishedDate" value="${escapeHtml(today)}"></label>
<label>Sector<input type="text" name="sector"></label>
<label>Tipo<input type="text" name="type"></label>
<label>Tipo de organización
<select name="organizationKind">
<option value="">Sin especificar</option>
<option value="empresa">Empresa</option>
<option value="institucion">Institución</option>
</select>
</label>
<label>Riesgo
<select name="risk">
<option value="">Sin especificar</option>
<option value="bajo">Bajo</option>
<option value="medio">Medio</option>
<option value="alto">Alto</option>
<option value="muy-alto">Muy alto</option>
</select>
</label>
<label>Personas afectadas (opcional)<input type="number" min="0" step="1" name="affectedPeople"></label>
<label>Datos comprometidos (separados por comas)<input type="text" name="compromisedData"></label>
<label>Etiqueta de la fuente<input type="text" name="sourceLabel"></label>
<label>URL de la fuente<input type="url" name="sourceUrl" value="${escapeHtml(lead.url)}"></label>
<label>Editor<input type="text" name="editor"></label>
</div>
<label>Resumen<textarea name="summary"></textarea></label>
<label>Evidencia y derecho de respuesta<textarea name="evidence"></textarea></label>
<fieldset class="checklist">
<legend>Comprobación editorial (5 puntos)</legend>
${checks}
</fieldset>
<button type="submit">Aprobar y publicar</button>
</form>
</article>`;
}

function renderQueuePage(
  token: string,
  today: string,
  leads: Lead[],
  sources: SourceGrant[],
  existing: Incident[],
  errors: string[],
): string {
  const sourceNames = new Map(sources.map((source) => [source.id, source.name]));
  const banners = errors
    .map(
      (message) =>
        `<div class="banner" role="alert">${escapeHtml(message)}</div>`,
    )
    .join("\n");
  const queue =
    leads.length === 0
      ? '<p class="empty">No hay pistas en la cola. Ejecuta npm run ingest.</p>'
      : leads
          .map((lead, index) =>
            renderLeadForm(
              token,
              lead,
              sourceNames.get(lead.sourceId) ?? lead.sourceId,
              today,
              index,
            ),
          )
          .join("\n");
  return page(
    "Panel privado · BrechasRD",
    `<header class="panel-header">
<h1>Panel privado de revisión</h1>
<p class="lede">Revisión unipersonal con doble comprobación de 5 puntos. Publicar aquí actualiza <code>src/data/incidents.json</code>; no ejecuta build ni despliegue.</p>
</header>
${banners}
<p class="record-meta">Registro actual: ${existing.length} caso(s) verificado(s).</p>
<section aria-labelledby="queue-heading">
<h2 id="queue-heading">Pistas en cola (${leads.length})</h2>
${queue}
</section>`,
  );
}

class BodyTooLargeError extends Error {
  constructor() {
    super("Request body exceeds 64 KiB");
  }
}

class FormValidationError extends Error {}

const FORM_SINGLE_FIELDS = new Set([
  "sourceId",
  "externalId",
  "slug",
  "organization",
  "title",
  "incidentDate",
  "publishedDate",
  "summary",
  "sector",
  "type",
  "organizationKind",
  "risk",
  "affectedPeople",
  "compromisedData",
  "sourceLabel",
  "sourceUrl",
  "editor",
  "evidence",
]);
const FORM_FIELDS = new Set([...FORM_SINGLE_FIELDS, "selfCheck"]);

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    request.on("data", (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        settled = true;
        request.resume();
        reject(new BodyTooLargeError());
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks).toString("utf8"));
      }
    });
    request.on("error", (error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    });
  });
}

function formField(form: URLSearchParams, name: string): string {
  return form.get(name) ?? "";
}

function requiredText(
  form: URLSearchParams,
  field: string,
  maxLength: number,
): string {
  const value = formField(form, field);
  if (!isCleanString(value)) {
    throw new FormValidationError(
      `El campo ${field} es obligatorio y no puede tener espacios al inicio o al final.`,
    );
  }
  if (value.length > maxLength) {
    throw new FormValidationError(
      `El campo ${field} excede el máximo de ${maxLength} caracteres.`,
    );
  }
  return value;
}

function optionalText(
  form: URLSearchParams,
  field: string,
  maxLength: number,
): string | undefined {
  const value = formField(form, field);
  if (value === "") return undefined;
  if (value.length > maxLength) {
    throw new FormValidationError(
      `El campo ${field} excede el máximo de ${maxLength} caracteres.`,
    );
  }
  return value;
}

function requiredDate(form: URLSearchParams, field: string): string {
  const value = requiredText(form, field, MAX_SHORT_FIELD_LENGTH);
  if (!isValidIsoDate(value)) {
    throw new FormValidationError(
      `El campo ${field} debe ser una fecha válida en formato YYYY-MM-DD.`,
    );
  }
  return value;
}

function parseSelfCheck(form: URLSearchParams): SelfCheckItem[] {
  const selected = new Set<string>();
  for (const item of form.getAll("selfCheck")) {
    if (!SELF_CHECK_SET.has(item)) {
      throw new FormValidationError(
        `Elemento de comprobación desconocido: ${item}`,
      );
    }
    if (selected.has(item)) {
      throw new FormValidationError(
        `Elemento de comprobación duplicado: ${item}`,
      );
    }
    selected.add(item);
  }
  const missing = SELF_CHECK_ITEMS.filter((item) => !selected.has(item));
  if (missing.length > 0) {
    throw new FormValidationError(
      `Faltan comprobaciones editoriales: ${missing.join(", ")}`,
    );
  }
  return SELF_CHECK_ITEMS.filter((item) => selected.has(item));
}

interface ParsedApprovalForm {
  sourceId: string;
  externalId: string;
  sourceUrl: string;
  incident: Incident;
  approval: ReviewApproval;
  candidate: {
    sourceId: string;
    externalId: string;
    organization: string;
    incidentDate: string;
    sourceUrls: string[];
  };
}

function parseApprovalForm(
  form: URLSearchParams,
  today: string,
): ParsedApprovalForm {
  const seenSingle = new Set<string>();
  for (const key of form.keys()) {
    if (!FORM_FIELDS.has(key)) {
      throw new FormValidationError(`Campo desconocido: ${key}`);
    }
    if (key !== "selfCheck") {
      if (seenSingle.has(key)) {
        throw new FormValidationError(`Campo duplicado: ${key}`);
      }
      seenSingle.add(key);
    }
  }

  const selfCheck = parseSelfCheck(form);
  const sourceId = requiredText(form, "sourceId", MAX_ID_LENGTH);
  const externalId = requiredText(form, "externalId", MAX_ID_LENGTH);
  const organization = requiredText(
    form,
    "organization",
    MAX_SHORT_FIELD_LENGTH,
  );
  const slug = requiredText(form, "slug", MAX_SHORT_FIELD_LENGTH);
  const title = requiredText(form, "title", MAX_SHORT_FIELD_LENGTH);
  const incidentDate = requiredDate(form, "incidentDate");
  const publishedDate = requiredDate(form, "publishedDate");
  const summary = requiredText(form, "summary", MAX_LONG_FIELD_LENGTH);
  const sector = requiredText(form, "sector", MAX_SHORT_FIELD_LENGTH);
  const type = requiredText(form, "type", MAX_SHORT_FIELD_LENGTH);
  const sourceLabel = requiredText(
    form,
    "sourceLabel",
    MAX_SHORT_FIELD_LENGTH,
  );
  const sourceUrl = requiredText(form, "sourceUrl", MAX_URL_LENGTH);
  if (!isValidSourceUrl(sourceUrl)) {
    throw new FormValidationError(
      "La URL de la fuente debe ser una URL http o https absoluta.",
    );
  }
  const editor = requiredText(form, "editor", MAX_SHORT_FIELD_LENGTH);
  const evidence = requiredText(
    form,
    "evidence",
    MAX_LONG_FIELD_LENGTH,
  );

  const organizationKind = optionalText(
    form,
    "organizationKind",
    MAX_SHORT_FIELD_LENGTH,
  );
  if (
    organizationKind !== undefined &&
    organizationKind !== "empresa" &&
    organizationKind !== "institucion"
  ) {
    throw new FormValidationError("Tipo de organización inválido.");
  }

  const risk = optionalText(form, "risk", MAX_SHORT_FIELD_LENGTH);
  if (
    risk !== undefined &&
    risk !== "bajo" &&
    risk !== "medio" &&
    risk !== "alto" &&
    risk !== "muy-alto"
  ) {
    throw new FormValidationError("Nivel de riesgo inválido.");
  }

  const rawAffectedPeople = optionalText(
    form,
    "affectedPeople",
    MAX_SHORT_FIELD_LENGTH,
  );
  let affectedPeople: number | undefined;
  if (rawAffectedPeople !== undefined) {
    if (!/^\d+$/.test(rawAffectedPeople)) {
      throw new FormValidationError(
        "Personas afectadas debe ser un entero no negativo.",
      );
    }
    const parsed = Number(rawAffectedPeople);
    if (!Number.isSafeInteger(parsed)) {
      throw new FormValidationError(
        "Personas afectadas excede el rango permitido.",
      );
    }
    affectedPeople = parsed;
  }

  const rawCompromisedData = formField(form, "compromisedData");
  if (rawCompromisedData.length > MAX_COMPROMISED_DATA_LENGTH) {
    throw new FormValidationError(
      `El campo compromisedData excede el máximo de ${MAX_COMPROMISED_DATA_LENGTH} caracteres.`,
    );
  }
  const compromisedData =
    rawCompromisedData === ""
      ? []
      : rawCompromisedData.split(",").map((item) => item.trim());
  if (compromisedData.some((item) => item.length === 0)) {
    throw new FormValidationError(
      "Datos comprometidos no puede contener elementos vacíos.",
    );
  }

  const incident: Incident = {
    slug,
    organization,
    title,
    incidentDate,
    publishedDate,
    summary,
    sector,
    type,
    status: "verificado",
    ...(organizationKind ? { organizationKind } : {}),
    ...(risk ? { risk } : {}),
    ...(affectedPeople !== undefined ? { affectedPeople } : {}),
    compromisedData,
    sources: [{ label: sourceLabel, url: sourceUrl }],
  };
  const key = `${sourceId}:${externalId}`;
  const approval: ReviewApproval = {
    candidateKey: key,
    editor,
    reviewer: editor,
    reviewMode: "solo",
    selfCheck: [...selfCheck],
    expiresAt: addDays(today, 30),
    evidence,
    approvedIncident: incident,
  };
  return {
    sourceId,
    externalId,
    sourceUrl,
    incident,
    approval,
    candidate: {
      sourceId,
      externalId,
      organization,
      incidentDate,
      sourceUrls: [sourceUrl],
    },
  };
}

function approveFromForm(
  paths: PanelPaths,
  form: URLSearchParams,
  token: string,
): string {
  const today = utcToday();
  const parsed = parseApprovalForm(form, today);
  const {
    sourceId,
    externalId,
    sourceUrl,
    incident,
    approval,
    candidate,
  } = parsed;

  const sources = loadSources(paths);
  const existing = loadExistingIncidents(paths);
  const leads = loadLeads(paths);
  const history = loadApprovalsHistory(paths);
  const lead = leads.find(
    (entry) =>
      entry.sourceId === sourceId && entry.externalId === externalId,
  );
  if (!lead) {
    throw new FormValidationError(
      `La pista ${sourceId}:${externalId} no está en la cola pendiente.`,
    );
  }
  if (lead.url !== sourceUrl) {
    throw new FormValidationError(
      "La URL de la fuente no coincide con la pista en cola.",
    );
  }

  let published: Incident[];
  let updatedApprovals: ReviewApproval[];
  try {
    published = publishReviewedCandidates({
      sources,
      candidates: [candidate],
      proposals: [{ candidateKey: approval.candidateKey, incident }],
      approvals: [approval],
      existing,
      today,
    });
    updatedApprovals = parseApprovals([...history, approval]);
  } catch (error) {
    throw new FormValidationError(errorMessage(error));
  }

  const remaining = leads.filter(
    (entry) =>
      !(entry.sourceId === sourceId && entry.externalId === externalId),
  );
  mkdirSync(paths.privateDir, { recursive: true, mode: 0o700 });
  commitJsonFiles([
    { path: paths.incidentsPath, value: published, mode: 0o644 },
    { path: paths.approvalsPath, value: updatedApprovals, mode: 0o600 },
    { path: paths.leadsPath, value: parseLeads(remaining), mode: 0o600 },
  ]);

  return renderSuccessPage(token, PUBLISHED_MESSAGE);
}

function respond(response: ServerResponse, status: number, html: string): void {
  response.writeHead(status, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
  });
  response.end(html);
}

function requestHasValidOriginOrHost(
  request: IncomingMessage,
  method: string,
): boolean {
  const port = request.socket.localPort;
  const host = request.headers.host;
  if (!port || typeof host !== "string") return false;
  const allowedHosts = new Set([
    `127.0.0.1:${port}`,
    `localhost:${port}`,
  ]);
  if (!allowedHosts.has(host)) return false;

  const origin = request.headers.origin;
  if (origin !== undefined) {
    if (typeof origin !== "string" || origin !== `http://${host}`) {
      return false;
    }
  } else if (method === "POST") {
    return false;
  }

  const fetchSite = request.headers["sec-fetch-site"];
  if (fetchSite !== undefined) {
    if (
      typeof fetchSite !== "string" ||
      (fetchSite !== "same-origin" && fetchSite !== "none")
    ) {
      return false;
    }
  }
  return true;
}

async function handleRequest(
  paths: PanelPaths,
  token: string,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const method = request.method ?? "GET";
  if (!requestHasValidOriginOrHost(request, method)) {
    respond(response, 403, renderForbidden());
    return;
  }

  let url: URL;
  try {
    url = new URL(request.url ?? "/", "http://127.0.0.1");
  } catch {
    respond(response, 403, renderForbidden());
    return;
  }

  if (method === "GET") {
    if (!tokenMatches(token, url.searchParams.get("token"))) {
      respond(response, 403, renderForbidden());
      return;
    }
    if (url.pathname !== "/") {
      respond(
        response,
        404,
        page(
          "404 · Panel privado",
          `<section class="status-page">\n<h1>404</h1>\n</section>`,
        ),
      );
      return;
    }
    const errors: string[] = [];
    let leads: Lead[] = [];
    try {
      leads = loadLeads(paths);
    } catch (error) {
      errors.push(`No se pudo leer la cola de pistas: ${errorMessage(error)}`);
    }
    let sources: SourceGrant[] = [];
    try {
      sources = loadSources(paths);
    } catch (error) {
      errors.push(
        `No se pudo leer el registro de fuentes: ${errorMessage(error)}`,
      );
    }
    let existing: Incident[] = [];
    try {
      existing = loadExistingIncidents(paths);
    } catch (error) {
      errors.push(
        `No se pudo leer src/data/incidents.json: ${errorMessage(error)}`,
      );
    }
    respond(
      response,
      200,
      renderQueuePage(token, utcToday(), leads, sources, existing, errors),
    );
    return;
  }

  if (method === "POST") {
    if (!tokenMatches(token, url.searchParams.get("token"))) {
      respond(response, 403, renderForbidden());
      return;
    }
    if (url.pathname !== "/approve") {
      respond(
        response,
        404,
        page(
          "404 · Panel privado",
          `<section class="status-page">\n<h1>404</h1>\n</section>`,
        ),
      );
      return;
    }
    const contentType = request.headers["content-type"];
    const mediaType =
      typeof contentType === "string"
        ? contentType.split(";", 1)[0].trim().toLowerCase()
        : "";
    if (mediaType !== "application/x-www-form-urlencoded") {
      respond(
        response,
        415,
        page(
          "415 · Panel privado",
          `<section class="status-page">\n<h1>Tipo de contenido no admitido</h1>\n</section>`,
        ),
      );
      return;
    }
    const contentLength = request.headers["content-length"];
    if (
      typeof contentLength === "string" &&
      Number(contentLength) > MAX_BODY_BYTES
    ) {
      respond(
        response,
        413,
        page(
          "413 · Panel privado",
          `<section class="status-page">\n<h1>Solicitud demasiado grande</h1>\n</section>`,
        ),
      );
      return;
    }
    let body: string;
    try {
      body = await readBody(request);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        respond(
          response,
          413,
          page(
            "413 · Panel privado",
            `<section class="status-page">\n<h1>Solicitud demasiado grande</h1>\n</section>`,
          ),
        );
        return;
      }
      throw error;
    }
    const form = new URLSearchParams(body);
    try {
      respond(response, 200, approveFromForm(paths, form, token));
    } catch (error) {
      if (error instanceof FormValidationError) {
        respond(response, 400, renderErrorPage(token, errorMessage(error)));
      } else if (error instanceof CommitRollbackError) {
        respond(response, 500, renderErrorPage(token, errorMessage(error)));
      } else {
        respond(
          response,
          500,
          renderErrorPage(
            token,
            "No se pudo guardar la publicación. No se modificó el registro.",
          ),
        );
      }
    }
    return;
  }

  respond(
    response,
    405,
    page(
      "405 · Panel privado",
      `<section class="status-page">\n<h1>405</h1>\n</section>`,
    ),
  );
}

export function createReviewPanelServer(
  options: ReviewPanelOptions = {},
): ReviewPanelServer {
  const rootDir = options.rootDir ?? process.cwd();
  const paths = panelPaths(rootDir);
  const token = options.token ?? randomBytes(16).toString("hex");
  const server = createServer((request, response) => {
    void handleRequest(paths, token, request, response).catch(() => {
      if (!response.headersSent) {
        respond(
          response,
          500,
          page(
            "500 · Panel privado",
            `<section class="status-page">\n<h1>Error interno del panel</h1>\n</section>`,
          ),
        );
      } else {
        response.end();
      }
    });
  });
  return { server, token };
}

const entryPath = process.argv[1];
if (
  entryPath &&
  import.meta.url === pathToFileURL(resolve(entryPath)).href
) {
  const { server, token } = createReviewPanelServer();
  server.listen(0, "127.0.0.1", () => {
    const { port } = server.address() as AddressInfo;
    console.log(`Panel privado: http://127.0.0.1:${port}/?token=${token}`);
  });
}
