import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { isSourceActive, parseSources } from "../src/lib/sources.ts";
import {
  MAX_EXTERNAL_ID_LENGTH,
  parseLeads,
  type Lead,
} from "../src/lib/discovery.ts";

const SOURCES_PATH = join(".ingest", "sources.json");
const LEADS_PATH = join(".ingest", "leads.json");

interface Options {
  source: string;
  title: string;
  url: string;
  publishedDate?: string;
  today?: string;
}

function fail(message: string): never {
  throw new Error(message);
}

function parseArgs(args: string[]): Options {
  const values = new Map<string, string>();
  for (const arg of args) {
    if (!arg.startsWith("--")) fail(`Opción inválida: ${arg}`);
    const separator = arg.indexOf("=");
    if (separator === -1) fail(`La opción ${arg} debe usar --clave=valor.`);
    const key = arg.slice(2, separator);
    if (!["source", "title", "url", "published", "today"].includes(key)) {
      fail(`Opción desconocida: --${key}`);
    }
    if (values.has(key)) fail(`Opción repetida: --${key}`);
    values.set(key, arg.slice(separator + 1));
  }
  const source = values.get("source");
  const title = values.get("title");
  const url = values.get("url");
  if (!source || !title || !url) {
    fail(
      'Uso: npm run lead -- --source=<id-manual> --title="..." --url="https://..." [--published=YYYY-MM-DD] [--today=YYYY-MM-DD]',
    );
  }
  return {
    source,
    title,
    url,
    publishedDate: values.get("published"),
    today: values.get("today"),
  };
}

function normalizeUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  if (!existsSync(SOURCES_PATH)) {
    fail(`Falta ${SOURCES_PATH}.`);
  }
  const sources = parseSources(JSON.parse(readFileSync(SOURCES_PATH, "utf8")));
  const source = sources.find((entry) => entry.id === options.source);
  if (!source) fail(`Fuente no aprobada: ${options.source}`);
  if (source.ingestible !== false) {
    fail(
      `La fuente ${source.id} no es manual. Usa npm run ingest para fuentes RSS.`,
    );
  }
  if (!isSourceActive(source, today)) {
    fail(`La concesión de ${source.id} no está activa en ${today}.`);
  }
  const canonicalUrl = normalizeUrl(options.url);
  if (!canonicalUrl) fail("URL inválida: debe usar http o https.");
  if (canonicalUrl.length > MAX_EXTERNAL_ID_LENGTH) {
    fail(`La URL supera los ${MAX_EXTERNAL_ID_LENGTH} caracteres permitidos como id externo.`);
  }
  const leads: Lead[] = existsSync(LEADS_PATH)
    ? parseLeads(JSON.parse(readFileSync(LEADS_PATH, "utf8")))
    : [];
  const lead: Lead = {
    sourceId: source.id,
    externalId: canonicalUrl,
    title: options.title,
    url: canonicalUrl,
  };
  if (options.publishedDate !== undefined) {
    lead.publishedDate = options.publishedDate;
  }
  if (
    leads.some(
      (entry) =>
        entry.sourceId === source.id &&
        (normalizeUrl(entry.url) === canonicalUrl ||
          entry.externalId === lead.externalId),
    )
  ) {
    fail("La pista ya está en la cola.");
  }
  const updated = parseLeads([...leads, lead]);
  mkdirSync(".ingest", { recursive: true, mode: 0o700 });
  const temporary = `${LEADS_PATH}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(updated, null, 2)}\n`, {
    mode: 0o600,
  });
  renameSync(temporary, LEADS_PATH);
  console.log(`Pista agregada a la cola. Total: ${updated.length}.`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Error desconocido");
  process.exitCode = 1;
}
