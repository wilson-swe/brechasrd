import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const adapterUrl = new URL(
  "../scripts/phase4/synthetic-json-adapter.mjs",
  import.meta.url,
).href;
const contractUrl = new URL("../scripts/phase4/contract.mjs", import.meta.url).href;
const phase3SchemaUrl = new URL("../scripts/phase3/schema.mjs", import.meta.url).href;

const adapterModule: any = await import(adapterUrl);
const contractModule: any = await import(contractUrl);
const phase3Schema: any = await import(phase3SchemaUrl);

const { syntheticJsonAdapter } = adapterModule;
const { ADAPTER_CONTRACT_VERSION, defineAdapter } = contractModule;
const { parseSyntheticBatch } = phase3Schema;

function source(overrides: Record<string, unknown> = {}) {
  return {
    id: "sintetica-actualidad",
    name: "Fuente Sintética de Prueba",
    kind: "synthetic",
    baseUrl: "https://sintetica.example/avisos",
    ...overrides,
  };
}

function item(overrides: Record<string, unknown> = {}) {
  return {
    itemId: "aviso-001",
    title: "Phishing simulado contra clínica ficticia",
    summary: "Resumen sintético para validar un aviso de prueba.",
    publishedAt: "2026-01-15",
    url: "https://sintetica.example/avisos/aviso-001",
    organization: "Clínica Ficticia Norte",
    ...overrides,
  };
}

function fixture(
  items: Record<string, unknown>[] = [item()],
  sourceOverrides: Record<string, unknown> = {},
  rootOverrides: Record<string, unknown> = {},
) {
  return {
    schema: "brechasrd.phase4.synthetic-json.v1",
    source: source(sourceOverrides),
    items,
    ...rootOverrides,
  };
}

function collect(input: unknown, now: unknown = "2026-01-20") {
  return syntheticJsonAdapter.collect(input, { now });
}

test("expone un adaptador sintético puro conforme al contrato común mínimo", () => {
  assert.equal(syntheticJsonAdapter.contract, ADAPTER_CONTRACT_VERSION);
  assert.equal(syntheticJsonAdapter.id, "synthetic-json");
  assert.equal(syntheticJsonAdapter.kind, "synthetic");
  assert.equal(
    syntheticJsonAdapter.inputSchema,
    "brechasrd.phase4.synthetic-json.v1",
  );
  assert.equal(syntheticJsonAdapter.profile.mode, "offline-pure");
  assert.equal(syntheticJsonAdapter.profile.network, false);
  assert.equal(syntheticJsonAdapter.profile.recencyWindowDays, 30);
  assert.equal(typeof syntheticJsonAdapter.collect, "function");
  assert.equal(Object.isFrozen(syntheticJsonAdapter), true);
  assert.equal(Object.isFrozen(syntheticJsonAdapter.profile), true);

  assert.throws(
    () => defineAdapter({ id: "Invalido", kind: "synthetic", inputSchema: "x", collect() {} }),
    /adaptador inválido/,
  );
  assert.throws(
    () => defineAdapter({ id: "valido", kind: "synthetic", inputSchema: "x", collect: null }),
    /adaptador inválido/,
  );
});

test("acepta una fixture sintética completa y conserva URL, fecha, evidencias y procedencia", () => {
  const evidence = [
    "https://sintetica.example/avisos/aviso-001",
    "https://sintetica.example/evidencias/evidencia-001",
  ];
  const input = fixture([
    item({ evidence }),
    item({
      itemId: "aviso-002",
      title: "Estafa simulada contra comercio ficticio",
      summary: "Segundo aviso sintético del lote de prueba.",
      publishedAt: "2026-01-18",
      url: "https://sintetica.example/avisos/aviso-002",
      organization: undefined,
    }),
  ]);

  const result = collect(input);
  assert.equal(result.ok, true);
  assert.deepEqual(result.issues, []);
  assert.equal(result.contract, ADAPTER_CONTRACT_VERSION);
  assert.equal(result.adapterId, "synthetic-json");
  assert.equal(result.schema, "brechasrd.phase4.candidates.v1");
  assert.equal(result.evaluatedAt, "2026-01-20");
  assert.deepEqual(result.source, source());
  assert.equal(result.items.length, 2);

  assert.deepEqual(result.items[0], {
    itemId: "aviso-001",
    sourceId: "sintetica-actualidad",
    title: "Phishing simulado contra clínica ficticia",
    summary: "Resumen sintético para validar un aviso de prueba.",
    organization: "Clínica Ficticia Norte",
    publishedAt: "2026-01-15",
    url: "https://sintetica.example/avisos/aviso-001",
    evidence,
    provenance: {
      contract: ADAPTER_CONTRACT_VERSION,
      adapterId: "synthetic-json",
      inputSchema: "brechasrd.phase4.synthetic-json.v1",
      sourceId: "sintetica-actualidad",
      sourceBaseUrl: "https://sintetica.example/avisos",
      originalUrl: "https://sintetica.example/avisos/aviso-001",
      originalPublishedAt: "2026-01-15",
      evaluatedAt: "2026-01-20",
    },
  });
  assert.equal(result.items[1].organization, null);
  assert.deepEqual(result.items[1].evidence, []);

  assert.deepEqual(result.phase3Fixture, {
    schema: "brechasrd.phase3.synthetic.v1",
    source: source(),
    items: [
      {
        itemId: "aviso-001",
        title: "Phishing simulado contra clínica ficticia",
        summary: "Resumen sintético para validar un aviso de prueba.",
        publishedAt: "2026-01-15",
        url: "https://sintetica.example/avisos/aviso-001",
        organization: "Clínica Ficticia Norte",
      },
      {
        itemId: "aviso-002",
        title: "Estafa simulada contra comercio ficticio",
        summary: "Segundo aviso sintético del lote de prueba.",
        publishedAt: "2026-01-18",
        url: "https://sintetica.example/avisos/aviso-002",
      },
    ],
  });
  const parsedByPhase3 = parseSyntheticBatch(result.phase3Fixture);
  assert.equal(parsedByPhase3.ok, true, parsedByPhase3.issues?.join("; "));
  assert.equal(parsedByPhase3.items.length, 2);
});

test("valida campos permitidos, dominios reservados, ids estables y diagnóstico saneado", () => {
  const secret = "MARCADOR-PRIVADO-NO-ECHAR";
  const invalid = fixture([
    item({
      itemId: "id con espacios",
      title: secret,
      summary: secret,
      publishedAt: "2026-02-30",
      url: "https://noticias-real.com/" + secret,
      organization: " ",
      evidence: ["javascript:alert(1)", "https://real.example.com.evil/" + secret],
      body: secret,
      contactEmail: secret,
    }),
  ]);

  const result = collect(invalid);
  assert.equal(result.ok, false);
  assert.equal("items" in result, false);
  assert.equal("phase3Fixture" in result, false);
  assert.equal("source" in result, false);
  const issues = result.issues as string[];
  assert.ok(issues.includes("$.items[0]: campo desconocido"));
  assert.ok(issues.includes("$.items[0].itemId: debe ser identificador sintético estable"));
  assert.equal(issues.some((issue) => issue.includes(".title:")), false);
  assert.equal(issues.some((issue) => issue.includes(".summary:")), false);
  assert.ok(issues.includes("$.items[0].publishedAt: debe ser fecha YYYY-MM-DD válida"));
  assert.ok(
    issues.includes(
      "$.items[0].url: debe ser URL http(s) sin credenciales en dominio reservado (máx. 2048)",
    ),
  );
  assert.ok(issues.includes("$.items[0].organization: debe ser texto limpio no vacío (máx. 160)"));
  assert.equal(
    issues.filter((issue) => issue.startsWith("$.items[0].evidence[")).length,
    2,
  );
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes(secret), false);
  assert.equal(serialized.includes("noticias-real.com"), false);
  assert.equal(serialized.includes("javascript"), false);

  const duplicate = collect(
    fixture([item(), item({ url: "https://sintetica.example/avisos/aviso-002" })]),
  );
  assert.equal(duplicate.ok, false);
  assert.deepEqual(duplicate.issues, ["$.items[1].itemId: duplicado en el lote"]);

  const wrongShape = collect([]);
  assert.equal(wrongShape.ok, false);
  assert.ok(wrongShape.issues.includes("$: debe ser un objeto"));

  const wrongSchema = collect(fixture([item()], {}, { schema: "otro.esquema" }));
  assert.equal(wrongSchema.ok, false);
  assert.deepEqual(wrongSchema.issues, [
    "$.schema: debe ser brechasrd.phase4.synthetic-json.v1",
  ]);

  const badSource = collect(
    fixture([item()], {
      id: "Fuente Real",
      name: "",
      kind: "rss",
      baseUrl: "https://news.example.org.evil/feed",
    }),
  );
  assert.equal(badSource.ok, false);
  assert.ok(badSource.issues.includes("$.source.id: debe ser identificador sintético en minúsculas"));
  assert.ok(badSource.issues.includes("$.source.name: debe ser texto limpio no vacío (máx. 120)"));
  assert.ok(badSource.issues.includes("$.source.kind: debe ser synthetic"));
  assert.ok(
    badSource.issues.includes(
      "$.source.baseUrl: debe ser URL http(s) sin credenciales en dominio reservado (máx. 2048)",
    ),
  );
});

test("impone límites explícitos y rechaza credenciales, esquemas y hosts no reservados", () => {
  const tooManyItems = fixture(
    Array.from({ length: 101 }, (_, index) =>
      item({
        itemId: `aviso-${index}`,
        url: `https://sintetica.example/avisos/aviso-${index}`,
      }),
    ),
  );
  const boundedItems = collect(tooManyItems);
  assert.equal(boundedItems.ok, false);
  assert.ok(
    boundedItems.issues.includes("$.items: debe ser un arreglo no vacío (máx. 100)"),
  );

  const tooManyEvidence = collect(
    fixture([
      item({
        evidence: Array.from(
          { length: 11 },
          (_, index) => `https://sintetica.example/evidencia-${index}`,
        ),
      }),
    ]),
  );
  assert.equal(tooManyEvidence.ok, false);
  assert.ok(
    tooManyEvidence.issues.includes("$.items[0].evidence: debe ser un arreglo de hasta 10 URLs seguras"),
  );

  const oversized = collect(
    fixture(
      [
        item({
          title: "a".repeat(201),
          summary: "b".repeat(1001),
          organization: "c".repeat(161),
          url: "https://sintetica.example/" + "d".repeat(2048),
        }),
      ],
      { name: "e".repeat(121), baseUrl: "https://sintetica.example/" + "f".repeat(2048) },
    ),
  );
  assert.equal(oversized.ok, false);
  assert.ok(oversized.issues.includes("$.source.name: debe ser texto limpio no vacío (máx. 120)"));
  assert.ok(oversized.issues.includes("$.source.baseUrl: debe ser URL http(s) sin credenciales en dominio reservado (máx. 2048)"));
  assert.ok(oversized.issues.includes("$.items[0].title: debe ser texto limpio no vacío (máx. 200)"));
  assert.ok(oversized.issues.includes("$.items[0].summary: debe ser texto limpio no vacío (máx. 1000)"));
  assert.ok(oversized.issues.includes("$.items[0].url: debe ser URL http(s) sin credenciales en dominio reservado (máx. 2048)"));
  assert.ok(oversized.issues.includes("$.items[0].organization: debe ser texto limpio no vacío (máx. 160)"));

  for (const url of [
    "http://user:pass@sintetica.example/aviso",
    "ftp://sintetica.example/aviso",
    "javascript:alert(1)",
    "/avisos/relativo",
    "https://sintetica.example/aviso con espacio",
    "https://sintetica.example/\ncontrol",
  ]) {
    const result = collect(fixture([item({ url })]));
    assert.equal(result.ok, false, url);
    assert.ok(
      result.issues.includes(
        "$.items[0].url: debe ser URL http(s) sin credenciales en dominio reservado (máx. 2048)",
      ),
    );
  }

  for (const url of [
    "https://example.com/aviso",
    "https://example.net/aviso",
    "https://example.org/aviso",
    "https://sintetica.example/aviso",
    "https://sintetica.test/aviso",
    "https://sintetica.invalid/aviso",
    "http://sintetica.example/aviso",
  ]) {
    const result = collect(fixture([item({ url })]));
    assert.equal(result.ok, true, `${url} debe aceptarse: ${JSON.stringify(result.issues)}`);
    assert.equal(result.items[0].url, url);
  }

  for (const publishedAt of ["2026-1-5", "2026-13-01", "2026-02-29", "2026-01-15T00:00:00Z"]) {
    const result = collect(fixture([item({ publishedAt })]));
    assert.equal(result.ok, false, publishedAt);
    assert.ok(result.issues.includes("$.items[0].publishedAt: debe ser fecha YYYY-MM-DD válida"));
  }

  const controlText = collect(
    fixture([item({ title: "Título\ncon salto", summary: " Resumen con extremos " })]),
  );
  assert.equal(controlText.ok, false);
  assert.ok(controlText.issues.includes("$.items[0].title: debe ser texto limpio no vacío (máx. 200)"));
  assert.ok(controlText.issues.includes("$.items[0].summary: debe ser texto limpio no vacío (máx. 1000)"));
});

test("aplica recencia inclusiva desde la fecha original con reloj explícito y rechaza futuro/antiguo", () => {
  const now = "2026-02-15";
  const boundary = collect(
    fixture([
      item({
        itemId: "hoy",
        publishedAt: "2026-02-15",
        url: "https://sintetica.example/avisos/hoy",
      }),
      item({
        itemId: "limite",
        publishedAt: "2026-01-16",
        url: "https://sintetica.example/avisos/limite",
      }),
    ]),
    now,
  );
  assert.equal(boundary.ok, true, JSON.stringify(boundary.issues));
  assert.deepEqual(
    boundary.items.map((entry: any) => entry.itemId),
    ["hoy", "limite"],
  );

  const outdated = collect(fixture([item({ publishedAt: "2026-01-15" })]), now);
  assert.equal(outdated.ok, false);
  assert.deepEqual(outdated.issues, [
    "$.items[0].publishedAt: fecha antigua rechazada (fuera de la ventana de 30 días)",
  ]);

  const future = collect(fixture([item({ publishedAt: "2026-02-16" })]), now);
  assert.equal(future.ok, false);
  assert.deepEqual(future.issues, [
    "$.items[0].publishedAt: fecha futura rechazada (posterior al reloj)",
  ]);

  const leapBoundary = collect(
    fixture([
      item({
        publishedAt: "2024-01-31",
        url: "https://sintetica.example/avisos/bisiesto-ok",
      }),
    ]),
    "2024-03-01",
  );
  assert.equal(leapBoundary.ok, true, JSON.stringify(leapBoundary.issues));

  const leapOld = collect(
    fixture([item({ publishedAt: "2024-01-30" })]),
    "2024-03-01",
  );
  assert.equal(leapOld.ok, false);

  const missingClock = syntheticJsonAdapter.collect(fixture([item()]));
  assert.equal(missingClock.ok, false);
  assert.deepEqual(missingClock.issues, [
    "options: debe ser un objeto con reloj explícito now",
  ]);

  const invalidClock = collect(fixture([item()]), "2026-02-30");
  assert.equal(invalidClock.ok, false);
  assert.deepEqual(invalidClock.issues, [
    "options.now: reloj explícito requerido como fecha YYYY-MM-DD válida",
  ]);

  const extraOption = syntheticJsonAdapter.collect(fixture([item()]), {
    now: "2026-01-20",
    systemTime: "2026-01-20",
  });
  assert.equal(extraOption.ok, false);
  assert.deepEqual(extraOption.issues, ["options: campo desconocido"]);
});

test("replay determinista sin mutar la entrada y resultados independientes", () => {
  const input = fixture([
    item({
      evidence: ["https://sintetica.example/evidencias/evidencia-001"],
    }),
  ]);
  const snapshot = JSON.stringify(input);

  const first = collect(input);
  const second = collect(input);
  assert.equal(first.ok, true);
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify(input), snapshot);
  assert.notEqual(first, second);
  assert.notEqual(first.items[0], second.items[0]);

  first.items[0].title = "mutado";
  first.items[0].evidence.push("https://sintetica.example/evidencias/mutada");
  first.source.id = "mutado";
  first.phase3Fixture.items[0].title = "mutado";
  const third = collect(input);
  assert.deepEqual(third, second);
  assert.equal(JSON.stringify(input), snapshot);
});

test("rechazos futuros y antiguos no dejan estado ni salida parcial", () => {
  const validInput = fixture([item()]);
  const baseline = collect(validInput, "2026-01-20");
  assert.equal(baseline.ok, true);

  const future = collect(fixture([item({ publishedAt: "2026-01-21" })]), "2026-01-20");
  assert.equal(future.ok, false);
  assert.equal("items" in future, false);
  assert.equal("phase3Fixture" in future, false);
  assert.equal("source" in future, false);

  const old = collect(fixture([item({ publishedAt: "2025-12-01" })]), "2026-01-20");
  assert.equal(old.ok, false);
  assert.equal("items" in old, false);
  assert.equal("phase3Fixture" in old, false);
  assert.equal("source" in old, false);

  const after = collect(validInput, "2026-01-20");
  assert.deepEqual(after, baseline);
});

test("la frontera hacia fase 3 es explícita y no modifica el catálogo de producción", () => {
  const catalogUrl = new URL("../src/data/incidents.json", import.meta.url);
  const before = readFileSync(catalogUrl, "utf8");
  const result = collect(
    fixture([item({ evidence: ["https://sintetica.example/evidencias/evidencia-001"] })]),
  );
  assert.equal(result.ok, true);
  assert.equal(parseSyntheticBatch(result.phase3Fixture).ok, true);
  assert.deepEqual(Object.keys(result.phase3Fixture.items[0]).sort(), [
    "itemId",
    "organization",
    "publishedAt",
    "summary",
    "title",
    "url",
  ]);
  assert.ok("evidence" in result.items[0]);
  assert.ok("provenance" in result.items[0]);
  assert.equal("evidence" in result.phase3Fixture.items[0], false);
  assert.equal("provenance" in result.phase3Fixture.items[0], false);
  assert.equal(readFileSync(catalogUrl, "utf8"), before);
});
