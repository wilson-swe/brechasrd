import test from "node:test";
import assert from "node:assert/strict";
import rawIncidents from "../src/data/incidents.json" with { type: "json" };
import {
  incidents,
  parseIncidents,
  filterIncidents,
  STATUS_LABELS,
} from "../src/lib/incidents.ts";

function validIncident(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    slug: "ficticio-ejemplo",
    organization: "Organización Ficticia Ejemplo",
    title: "Incidente de prueba ficticio",
    incidentDate: "2024-03-10",
    publishedDate: "2024-03-12",
    summary: "Resumen ficticio para pruebas.",
    sector: "Salud",
    type: "Phishing",
    status: "verificado",
    compromisedData: ["correos", "contraseñas"],
    sources: [{ label: "Fuente ficticia", url: "https://example.org/nota" }],
    ...overrides,
  };
}

function sampleIncidents(): Record<string, unknown>[] {
  return [
    validIncident({
      slug: "ficticio-credential-phishing",
      organization: "Clínica Ficticia Norte",
      title: "Fuga de credenciales ficticia",
      incidentDate: "2024-01-15",
      publishedDate: "2024-01-18",
      summary: "Ataque de phishing simulado con verificación documental.",
      sector: "Salud",
      type: "Phishing",
      status: "verificado",
      compromisedData: ["correos"],
      sources: [
        { label: "Reporte ficticio A", url: "https://example.org/a" },
      ],
    }),
    validIncident({
      slug: "ficticio-ransomware-escuela",
      organization: "Escuela Ficticia Sur",
      title: "Incidente de ransomware ficticio",
      incidentDate: "2024-02-20",
      publishedDate: "2024-02-22",
      summary: "Caso de prueba sin personas reales.",
      sector: "Educación",
      type: "Ransomware",
      status: "en-verificacion",
      publicAlertId: "374f0aa5-b940-4df4-8e06-57db536f8f4f",
      affectedPeople: 10,
      compromisedData: ["documentos"],
      sources: [
        { label: "Reporte ficticio B", url: "https://example.org/b" },
      ],
    }),
    validIncident({
      slug: "ficticio-acceso-gobierno",
      organization: "Entidad Ficticia Central",
      title: "Acceso indebido de prueba",
      incidentDate: "2024-03-05",
      publishedDate: "2024-03-06",
      summary: "Acceso no autorizado simulado para pruebas.",
      sector: "Gobierno",
      type: "Acceso no autorizado",
      status: "no-verificado",
      publicAlertId: "c5dc3add-392d-471e-822b-47c244ee09f6",
      compromisedData: ["datos de contacto"],
      sources: [
        { label: "Reporte ficticio C", url: "https://example.org/c" },
      ],
    }),
  ];
}

test("production catalog matches the validated source; an empty catalog remains valid (S3)", () => {
  assert.deepEqual(incidents, parseIncidents(rawIncidents));
  assert.deepEqual(parseIncidents([]), []);
  assert.deepEqual(filterIncidents([]), []);
});

test("estado: valores en español y etiquetas legibles para la UI", () => {
  assert.deepEqual(STATUS_LABELS, {
    verificado: "Verificado",
    "en-verificacion": "En verificación",
    "no-verificado": "No verificado",
  });
  for (const status of Object.keys(STATUS_LABELS)) {
    const alertId = status === "verificado" ? {} : { publicAlertId: "87585e9c-aa84-4e99-8744-9bdc80487483" };
    const result = parseIncidents([validIncident({ status, ...alertId })]);
    assert.equal(result[0].status, status);
    assert.equal(result[0].publicAlertId, alertId.publicAlertId);
  }
});

test("el catálogo asigna ID UUIDv4 distintos únicamente a las señales no verificadas", () => {
  const ids = new Set<string>();
  for (const entry of rawIncidents) {
    const id = (entry as { publicAlertId?: string }).publicAlertId;
    if (entry.status === "verificado") {
      assert.equal(id, undefined);
    } else {
      assert.match(id ?? "", /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      assert.ok(id && !ids.has(id));
      ids.add(id);
    }
  }
});

test("parseIncidents exige un ID público válido y único sin mutar el catálogo", () => {
  const record = validIncident({ status: "no-verificado" });
  const { publicAlertId } = sampleIncidents()[1];
  const catalogBefore = structuredClone(incidents);
  for (const [input, message] of [
    [[record], '[0].publicAlertId: required for nonverified incidents'],
    [[{ ...record, publicAlertId: record.slug }], '[0].publicAlertId: must be a lowercase UUIDv4'],
    [[{ ...record, publicAlertId }, validIncident({ slug: "ficticio-otro", publicAlertId })], '[1].publicAlertId: duplicate ID'],
  ] as const) {
    const before = structuredClone(input);
    assert.throws(() => parseIncidents(input), { message: `Invalid incident data: ${message}` });
    assert.deepEqual(input, before);
  }
  assert.deepEqual(incidents, catalogBefore);
});

test("parseIncidents acepta un registro completo y conserva todos los campos", () => {
  const input = [
    validIncident({
      slug: "ficticio-completo",
      affectedPeople: 0,
      sources: [
        { label: "Fuente ficticia A", url: "http://example.org/a" },
        { label: "Fuente ficticia B", url: "https://example.org/b?x=1" },
      ],
    }),
  ];
  const snapshot = structuredClone(input);
  const result = parseIncidents(input);
  assert.deepEqual(result, [snapshot[0]]);
  assert.deepEqual(input, snapshot);
});

test("parseIncidents omite affectedPeople cuando no se provee y permite cero", () => {
  const omitted = parseIncidents([validIncident()]);
  assert.equal("affectedPeople" in omitted[0], false);

  const zero = parseIncidents([validIncident({ affectedPeople: 0 })]);
  assert.equal(zero[0].affectedPeople, 0);
});

test("parseIncidents ordena por incidentDate descendente sin mutar la entrada", () => {
  const input = sampleIncidents();
  const snapshot = structuredClone(input);
  const result = parseIncidents(input);
  assert.deepEqual(
    result.map((incident) => incident.slug),
    [
      "ficticio-acceso-gobierno",
      "ficticio-ransomware-escuela",
      "ficticio-credential-phishing",
    ],
  );
  assert.deepEqual(input, snapshot);
});

test("parseIncidents rechaza raíces que no son arreglos", () => {
  for (const input of [null, undefined, {}, "texto", 42, true]) {
    assert.throws(
      () => parseIncidents(input),
      /Invalid incident data: \$: /,
      `debía rechazar ${JSON.stringify(input)}`,
    );
  }
});

test("parseIncidents rechaza registros que no son objetos y reporta el índice", () => {
  for (const entry of [null, [], "texto", 42]) {
    assert.throws(
      () => parseIncidents([validIncident(), entry]),
      /Invalid incident data: \[1\]: /,
    );
  }
});

test("parseIncidents rechaza campos obligatorios vacíos o con tipo incorrecto", () => {
  const cases: Array<[string, unknown]> = [];
  for (const field of ["organization", "title", "summary", "sector", "type"]) {
    cases.push([`${field} vacío`, "   "], [`${field} número`, 42], [
      `${field} nulo`,
      null,
    ]);
  }
  for (const [label, value] of cases) {
    const field = label.split(" ")[0];
    const record = validIncident({ [field]: value });
    assert.throws(
      () => parseIncidents([record]),
      new RegExp(`Invalid incident data: \\[0\\]\\.${field}: `),
      `debía rechazar ${label}`,
    );
  }

  const missing = validIncident();
  delete missing.title;
  assert.throws(
    () => parseIncidents([missing]),
    /Invalid incident data: \[0\]\.title: /,
  );
});

test("parseIncidents rechaza claves desconocidas", () => {
  assert.throws(
    () => parseIncidents([validIncident({ campoInventado: true })]),
    /Invalid incident data: \[0\]\.campoInventado: /,
  );
});

test("parseIncidents rechaza slugs inválidos", () => {
  for (const slug of [
    "",
    "Mayusculas",
    "con espacio",
    "guion_bajo",
    "doble--guion",
    "-inicio",
    "fin-",
    "ñandu",
  ]) {
    assert.throws(
      () => parseIncidents([validIncident({ slug })]),
      /Invalid incident data: \[0\]\.slug: /,
      `debía rechazar slug ${JSON.stringify(slug)}`,
    );
  }
});

test("parseIncidents rechaza slugs duplicados sin alterar los datos", () => {
  const input = [
    validIncident({ slug: "ficticio-duplicado" }),
    validIncident({
      slug: "ficticio-duplicado",
      title: "Otro título ficticio",
    }),
  ];
  const snapshot = structuredClone(input);
  assert.throws(
    () => parseIncidents(input),
    /Invalid incident data: .*\[1\]\.slug: duplicate slug "ficticio-duplicado"/,
  );
  assert.deepEqual(input, snapshot);
  assert.deepEqual(incidents, parseIncidents(rawIncidents));
});

test("parseIncidents rechaza fechas inválidas o anteriores al incidente", () => {
  const invalidDates = [
    "2024-3-5",
    "2024/03/05",
    "2024-02-30",
    "2023-02-29",
    "2024-04-31",
    "2024-13-01",
    "2024-03-10T00:00:00Z",
    "",
  ];
  for (const incidentDate of invalidDates) {
    assert.throws(
      () => parseIncidents([validIncident({ incidentDate })]),
      /Invalid incident data: \[0\]\.incidentDate: /,
      `debía rechazar fecha ${JSON.stringify(incidentDate)}`,
    );
  }
  for (const publishedDate of invalidDates) {
    assert.throws(
      () => parseIncidents([validIncident({ publishedDate })]),
      /Invalid incident data: \[0\]\.publishedDate: /,
      `debía rechazar fecha de publicación ${JSON.stringify(publishedDate)}`,
    );
  }
  assert.throws(
    () =>
      parseIncidents([
        validIncident({
          incidentDate: "2024-03-10",
          publishedDate: "2024-03-09",
        }),
      ]),
    /Invalid incident data: \[0\]\.publishedDate: /,
  );
  // Un año bisiesto válido se acepta.
  const leap = parseIncidents([
    validIncident({
      incidentDate: "2024-02-29",
      publishedDate: "2024-02-29",
    }),
  ]);
  assert.equal(leap[0].incidentDate, "2024-02-29");
});

test("parseIncidents rechaza estados fuera del vocabulario", () => {
  for (const status of ["verified", "Revisado", "", 1, null]) {
    assert.throws(
      () => parseIncidents([validIncident({ status })]),
      /Invalid incident data: \[0\]\.status: /,
      `debía rechazar estado ${JSON.stringify(status)}`,
    );
  }
});

test("parseIncidents valida affectedPeople como entero no negativo opcional", () => {
  for (const affectedPeople of [-1, 1.5, "5", null, Number.NaN]) {
    assert.throws(
      () => parseIncidents([validIncident({ affectedPeople })]),
      /Invalid incident data: \[0\]\.affectedPeople: /,
    );
  }
});

test("parseIncidents rechaza compromisedData vacío, inválido o duplicado", () => {
  const cases: unknown[] = [
    [],
    "correos",
    ["", "x"],
    ["   "],
    ["a", "a"],
    [1],
    null,
  ];
  for (const compromisedData of cases) {
    assert.throws(
      () => parseIncidents([validIncident({ compromisedData })]),
      /Invalid incident data: \[0\]\.compromisedData/,
      `debía rechazar ${JSON.stringify(compromisedData)}`,
    );
  }
});

test("parseIncidents rechaza fuentes vacías o con esquemas inseguros", () => {
  const badSources: unknown[] = [
    [],
    "https://example.org",
    [{ label: "Fuente ficticia", url: "javascript:alert(1)" }],
    [{ label: "Fuente ficticia", url: "data:text/html,hola" }],
    [{ label: "Fuente ficticia", url: "file:///etc/passwd" }],
    [{ label: "Fuente ficticia", url: "ftp://example.org/archivo" }],
    [{ label: "Fuente ficticia", url: "/ruta-relativa" }],
    [{ label: "Fuente ficticia", url: "https://" }],
    [{ label: "Fuente ficticia", url: " https://example.org" }],
    [{ label: "", url: "https://example.org" }],
    [{ label: "   ", url: "https://example.org" }],
    [{ label: "Fuente ficticia", url: "https://example.org", extra: 1 }],
    [{ url: "https://example.org" }],
    [null],
  ];
  for (const sources of badSources) {
    assert.throws(
      () => parseIncidents([validIncident({ sources })]),
      /Invalid incident data: \[0\]\.sources/,
      `debía rechazar ${JSON.stringify(sources)}`,
    );
  }

  for (const url of ["http://example.org/a", "https://example.org/a"]) {
    const result = parseIncidents([
      validIncident({ sources: [{ label: "Fuente ficticia", url }] }),
    ]);
    assert.equal(result[0].sources[0].url, url);
  }
});

test("parseIncidents acumula todos los errores con su ruta", () => {
  const record = validIncident({ title: "", status: "verified" });
  assert.throws(
    () => parseIncidents([record]),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /^Invalid incident data: /);
      assert.match(error.message, /\[0\]\.status: /);
      assert.match(error.message, /\[0\]\.title: /);
      return true;
    },
  );
});

test("filterIncidents busca por texto sin distinguir mayúsculas ni tildes", () => {
  const all = parseIncidents(sampleIncidents());
  const snapshot = structuredClone(all);

  assert.deepEqual(
    filterIncidents(all, { query: "CLÍNICA" }).map((i) => i.slug),
    ["ficticio-credential-phishing"],
  );
  assert.deepEqual(
    filterIncidents(all, { query: "clinica" }).map((i) => i.slug),
    ["ficticio-credential-phishing"],
  );
  assert.deepEqual(
    filterIncidents(all, { query: "verificacion" }).map((i) => i.slug),
    ["ficticio-credential-phishing"],
  );
  assert.deepEqual(
    filterIncidents(all, { query: "datos de contacto" }).map((i) => i.slug),
    ["ficticio-acceso-gobierno"],
  );
  assert.deepEqual(filterIncidents(all, { query: "inexistente" }), []);
  assert.deepEqual(filterIncidents(all), all);
  assert.deepEqual(all, snapshot);
});

test("filterIncidents combina filtros de sector, tipo, estado y fechas", () => {
  const all = parseIncidents(sampleIncidents());

  assert.deepEqual(
    filterIncidents(all, { status: "en-verificacion" }).map((i) => i.slug),
    ["ficticio-ransomware-escuela"],
  );
  assert.deepEqual(
    filterIncidents(all, { sector: "Salud" }).map((i) => i.slug),
    ["ficticio-credential-phishing"],
  );
  assert.deepEqual(
    filterIncidents(all, { type: "Ransomware" }).map((i) => i.slug),
    ["ficticio-ransomware-escuela"],
  );
  assert.deepEqual(
    filterIncidents(all, {
      sector: "Salud",
      status: "no-verificado",
    }),
    [],
  );
  assert.deepEqual(
    filterIncidents(all, { query: "entidad", sector: "Gobierno" }).map(
      (i) => i.slug,
    ),
    ["ficticio-acceso-gobierno"],
  );
  assert.deepEqual(
    filterIncidents(all, {
      query: "  ",
      sector: "",
      type: "",
      status: "",
    }).map((i) => i.slug),
    [
      "ficticio-acceso-gobierno",
      "ficticio-ransomware-escuela",
      "ficticio-credential-phishing",
    ],
  );
});

test("filterIncidents filtra por rango de fechas inclusivo", () => {
  const all = parseIncidents(sampleIncidents());

  assert.deepEqual(
    filterIncidents(all, { from: "2024-02-01" }).map((i) => i.slug),
    ["ficticio-acceso-gobierno", "ficticio-ransomware-escuela"],
  );
  assert.deepEqual(
    filterIncidents(all, { to: "2024-02-20" }).map((i) => i.slug),
    ["ficticio-ransomware-escuela", "ficticio-credential-phishing"],
  );
  assert.deepEqual(
    filterIncidents(all, {
      from: "2024-02-01",
      to: "2024-02-28",
    }).map((i) => i.slug),
    ["ficticio-ransomware-escuela"],
  );
  assert.deepEqual(
    filterIncidents(all, { from: "2024-03-01", to: "2024-02-01" }),
    [],
  );
});

test("filterIncidents rechaza fechas de filtro inválidas sin mutar la lista", () => {
  const all = parseIncidents(sampleIncidents());
  const snapshot = structuredClone(all);

  for (const filters of [
    { from: "2024-02-30" },
    { from: "2024/02/01" },
    { to: "2024-04-31" },
    { to: "ayer" },
  ]) {
    assert.throws(() => filterIncidents(all, filters), /Invalid filter date: /);
  }
  assert.deepEqual(all, snapshot);
});

test("filterIncidents no muta ni reordena la lista recibida", () => {
  const all = parseIncidents(sampleIncidents());
  const snapshot = structuredClone(all);
  const filtered = filterIncidents(all, { sector: "Salud" });
  assert.notEqual(filtered, all);
  assert.deepEqual(all, snapshot);
  assert.deepEqual(
    filterIncidents(all, { query: "ficticia" }).map((i) => i.slug),
    all.map((i) => i.slug),
  );
});

test('optional category and impact must use the registry vocabulary', () => {
  const item = parseIncidents([validIncident({ organizationKind: 'empresa', risk: 'alto' })])[0];
  assert.equal(item.organizationKind, 'empresa');
  assert.equal(item.risk, 'alto');
  assert.throws(() => parseIncidents([validIncident({ organizationKind: 'otro' })]), /organizationKind/);
  assert.throws(() => parseIncidents([validIncident({ risk: 'crítico' })]), /risk/);
});

test('sources require an explicit HTTP(S) authority and no embedded credentials', () => {
  const withSource = (url: string) => [validIncident({ sources: [{ label: 'Aviso', url }] })];
  for (const url of ['https:example.org/notice', 'https:///example.org/notice', 'https://name:password@example.org/notice']) {
    assert.throws(() => parseIncidents(withSource(url)), /sources/);
  }
  assert.equal(parseIncidents(withSource('https://example.org/notice'))[0].sources[0].url, 'https://example.org/notice');
  for (const url of [String.raw`https://example.org/a\b`, String.raw`https://example.org/search?q=C:\notice`, String.raw`https://example.org/#a\b`]) {
    assert.equal(parseIncidents(withSource(url))[0].sources[0].url, url);
  }
  assert.throws(() => parseIncidents(withSource(String.raw`https://example.org\other`)), /sources/);
});
