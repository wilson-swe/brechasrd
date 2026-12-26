import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isSourceActive, parseSources } from "../src/lib/sources.ts";
import {
  canRequestSource,
  fetchSourceLeads,
  mergeLeads,
  parseLeads,
  parseRequestState,
  recordSourceRequest,
  type Lead,
  type RequestState,
} from "../src/lib/discovery.ts";

const PRIVATE_DIR = ".ingest";
const SOURCES_PATH = join(PRIVATE_DIR, "sources.json");
const LEADS_PATH = join(PRIVATE_DIR, "leads.json");
const STATE_PATH = join(PRIVATE_DIR, "request-state.json");

function todayFromArgs(): string {
  let today = new Date().toISOString().slice(0, 10);
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--today=")) {
      today = arg.slice("--today=".length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) {
    throw new Error(`--today must use YYYY-MM-DD (received ${today})`);
  }
  return today;
}

function readJson(path: string, fallback: unknown): unknown {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJsonAtomic(path: string, value: unknown): void {
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporary, path);
}

async function main(): Promise<void> {
  const today = todayFromArgs();
  if (!existsSync(SOURCES_PATH)) {
    throw new Error(
      `Falta el registro privado de fuentes aprobadas (${SOURCES_PATH}). No se consulta ninguna URL sin una concesión registrada.`,
    );
  }

  const sources = parseSources(readJson(SOURCES_PATH, []));
  let state: RequestState = parseRequestState(
    readJson(STATE_PATH, { requests: {} }),
  );
  let leads: Lead[] = parseLeads(readJson(LEADS_PATH, []));

  mkdirSync(PRIVATE_DIR, { recursive: true, mode: 0o700 });

  let active = 0;
  let requested = 0;
  let skippedLimit = 0;
  let added = 0;
  const errors: string[] = [];

  for (const source of sources) {
    if (!isSourceActive(source, today)) continue;
    if (source.ingestible === false) continue;
    active += 1;
    if (!canRequestSource(state, source, today)) {
      skippedLimit += 1;
      continue;
    }
    state = recordSourceRequest(state, source.id, today);
    requested += 1;
    try {
      const discovered = await fetchSourceLeads(source, fetch, today);
      const before = leads.length;
      leads = mergeLeads(leads, discovered);
      added += leads.length - before;
    } catch (error) {
      errors.push(
        `${source.id}: ${error instanceof Error ? error.message : "error desconocido"}`,
      );
    }
  }

  writeJsonAtomic(LEADS_PATH, leads);
  writeJsonAtomic(STATE_PATH, state);

  console.log(
    `Fuentes activas: ${active} · consultadas: ${requested} · omitidas por límite diario: ${skippedLimit} · leads nuevos: ${added} · leads en cola: ${leads.length}`,
  );
  for (const message of errors) console.log(`Error: ${message}`);
  if (errors.length > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
