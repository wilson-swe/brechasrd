import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = join(import.meta.dirname, "..", "scripts", "add-lead.ts");

function manualSource(overrides: Record<string, unknown> = {}) {
  return {
    id: "editorial-research",
    name: "Investigación editorial BrechasRD",
    owner: "BrechasRD",
    endpoint: "https://brechasrd.com/",
    license: "Investigación editorial propia",
    terms: "Revisión manual con fuentes públicas citadas",
    approvedFields: ["organization", "organizationKind", "incidentDate", "sourceUrls"],
    maxRequestsPerDay: 1,
    reviewedAt: "2024-01-01",
    reReviewAt: "2099-12-31",
    ingestible: false,
    ...overrides,
  };
}

function fixture(t: TestContext, sources = [manualSource()]): string {
  const root = mkdtempSync(join(tmpdir(), "brechasrd-add-lead-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, ".ingest"), { recursive: true });
  writeFileSync(join(root, ".ingest", "sources.json"), `${JSON.stringify(sources)}\n`);
  writeFileSync(join(root, ".ingest", "leads.json"), "[]\n");
  return root;
}

function run(root: string, args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: root,
    encoding: "utf8",
  });
}

test("agrega una pista manual validada a la cola privada", (t) => {
  const root = fixture(t);
  const result = run(root, [
    "--source=editorial-research",
    "--title=Incidente ficticio investigado",
    "--url=https://example.org/aviso-1",
    "--published=2024-03-11",
    "--today=2024-04-01",
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Pista agregada a la cola/);
  assert.deepEqual(
    JSON.parse(readFileSync(join(root, ".ingest", "leads.json"), "utf8")),
    [
      {
        sourceId: "editorial-research",
        externalId: "https://example.org/aviso-1",
        title: "Incidente ficticio investigado",
        url: "https://example.org/aviso-1",
        publishedDate: "2024-03-11",
      },
    ],
  );
});

test("rechaza una fecha publicada explícita vacía sin mutar la cola", (t) => {
  const root = fixture(t);
  const path = join(root, ".ingest", "leads.json");
  const before = readFileSync(path, "utf8");
  const result = run(root, [
    "--source=editorial-research",
    "--title=Incidente ficticio",
    "--url=https://example.org/empty",
    "--published=",
    "--today=2024-04-01",
  ]);

  assert.equal(result.status, 1);
  assert.equal(readFileSync(path, "utf8"), before);
});

test("rechaza URLs equivalentes sin duplicar la cola", (t) => {
  const root = fixture(t);
  const common = [
    "--source=editorial-research",
    "--title=Noticia ficticia",
    "--today=2024-04-01",
  ];
  assert.equal(
    run(root, [...common, "--url=https://EXAMPLE.org:443/a"]).status,
    0,
  );
  const path = join(root, ".ingest", "leads.json");
  const before = readFileSync(path, "utf8");
  const duplicate = run(root, [...common, "--url=https://example.org/a"]);
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /ya está en la cola/);
  assert.equal(readFileSync(path, "utf8"), before);
});

test("ingest nunca consulta una fuente manual", (t) => {
  const root = fixture(t);
  const hook = join(root, "no-fetch.mjs");
  writeFileSync(
    hook,
    'globalThis.fetch = async () => { throw Error("fetch prohibido"); };',
  );
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      hook,
      join(import.meta.dirname, "..", "scripts", "ingest.ts"),
      "--today=2024-04-01",
    ],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout,
    "Fuentes activas: 0 · consultadas: 0 · omitidas por límite diario: 0 · leads nuevos: 0 · leads en cola: 0\n",
  );
  assert.deepEqual(
    JSON.parse(
      readFileSync(join(root, ".ingest", "request-state.json"), "utf8"),
    ),
    { requests: {} },
  );
});

test("rechaza fuentes no manuales, URLs inválidas y duplicados sin mutar la cola", (t) => {
  const root = fixture(t, [manualSource()]);
  const base = [
    "--source=editorial-research",
    "--title=Incidente ficticio investigado",
    "--url=https://example.org/aviso-1",
    "--today=2024-04-01",
  ];
  assert.equal(run(root, base).status, 0);
  const before = readFileSync(join(root, ".ingest", "leads.json"), "utf8");

  const duplicate = run(root, base);
  assert.notEqual(duplicate.status, 0);
  assert.match(duplicate.stderr, /ya está en la cola/);
  assert.equal(readFileSync(join(root, ".ingest", "leads.json"), "utf8"), before);

  const invalid = run(root, [
    "--source=editorial-research",
    "--title=Incidente ficticio investigado",
    "--url=javascript:alert(1)",
    "--today=2024-04-01",
  ]);
  assert.notEqual(invalid.status, 0);
  assert.equal(readFileSync(join(root, ".ingest", "leads.json"), "utf8"), before);

  const feedRoot = fixture(t, [manualSource({ ingestible: true })]);
  const feed = run(feedRoot, base);
  assert.notEqual(feed.status, 0);
  assert.match(feed.stderr, /no es manual/);
  assert.equal(
    readFileSync(join(feedRoot, ".ingest", "leads.json"), "utf8"),
    "[]\n",
  );
});
