import test from "node:test";
import assert from "node:assert/strict";
import { parseSources } from "../src/lib/sources.ts";
import {
  parseFeed,
  selectBreachLeads,
  parseLeads,
  mergeLeads,
  parseRequestState,
  canRequestSource,
  recordSourceRequest,
  fetchSourceLeads,
  MAX_FEED_BYTES,
  MAX_TITLE_LENGTH,
} from "../src/lib/discovery.ts";

function validSource(overrides: Record<string, unknown> = {}) {
  return parseSources([
    {
      id: "fuente-oficial",
      name: "Fuente Oficial Ficticia",
      owner: "Entidad Ficticia",
      endpoint: "https://example.org/feed",
      license: "Licencia abierta ficticia",
      terms: "Términos ficticios revisados",
      approvedFields: ["organization", "incidentDate", "sourceUrls"],
      maxRequestsPerDay: 2,
      reviewedAt: "2024-01-01",
      reReviewAt: "2024-12-31",
      ...overrides,
    },
  ])[0];
}

const RSS_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Canal Ficticio</title>
<item><title><![CDATA[Filtración de datos en <b>Organización Ficticia</b>]]></title>
<link>https://example.org/aviso-1</link><guid>aviso-1</guid>
<pubDate>Mon, 11 Mar 2024 10:00:00 GMT</pubDate>
<description>Cuerpo crudo que no debe guardarse &lt;script&gt;alert(1)&lt;/script&gt;</description></item>
<item><title>Nota de prensa cualquiera</title><link>https://example.org/aviso-2</link><guid>aviso-2</guid></item>
<item><title>Filtración con enlace inseguro</title><link>javascript:alert(1)</link><guid>aviso-3</guid></item>
<item><title>Ransomware en escuela ficticia</title><link>https://example.org/aviso-4</link><guid>aviso-4</guid><pubDate>fecha inválida</pubDate></item>
</channel></rss>`;

const ATOM_FIXTURE = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>Feed ficticio</title>
<entry><title>Acceso no autorizado a datos personales</title>
<link rel="alternate" href="https://example.org/atom-1"/>
<id>tag:example.org,2024:aviso-1</id>
<updated>2024-03-12T08:30:00Z</updated>
<summary>Resumen crudo que no debe guardarse</summary></entry>
</feed>`;

test("parseFeed extrae solo metadatos mínimos de RSS y descarta HTML, cuerpo y URLs inseguras", () => {
  const items = parseFeed(RSS_FIXTURE);
  assert.equal(items.length, 3);
  const first = items[0];
  assert.deepEqual(Object.keys(first).sort(), [
    "externalId",
    "publishedDate",
    "title",
    "url",
  ]);
  assert.equal(first.title, "Filtración de datos en Organización Ficticia");
  assert.equal(first.url, "https://example.org/aviso-1");
  assert.equal(first.externalId, "aviso-1");
  assert.equal(first.publishedDate, "2024-03-11");
  assert.equal(JSON.stringify(items).includes("Cuerpo crudo"), false);
  assert.equal(items.some((item) => item.url.startsWith("javascript:")), false);
  const withoutDate = items.find((item) => item.externalId === "aviso-4");
  assert.equal(withoutDate?.publishedDate, undefined);
  assert.equal("publishedDate" in (withoutDate as object), false);
  const longTitle = parseFeed(
    `<rss><channel><item><title>${"a".repeat(MAX_TITLE_LENGTH + 50)}</title><link>https://example.org/largo</link></item></channel></rss>`,
  )[0];
  assert.equal(longTitle.title.length, MAX_TITLE_LENGTH);
});

test("parseFeed extrae metadatos de Atom", () => {
  const items = parseFeed(ATOM_FIXTURE);
  assert.deepEqual(items, [
    {
      externalId: "tag:example.org,2024:aviso-1",
      title: "Acceso no autorizado a datos personales",
      url: "https://example.org/atom-1",
      publishedDate: "2024-03-12",
    },
  ]);
  assert.equal(JSON.stringify(items).includes("Resumen crudo"), false);
});

test("parseFeed rechaza contenido que no es RSS o Atom y entradas sobredimensionadas", () => {
  assert.throws(
    () => parseFeed("<html><body>Página no encontrada</body></html>"),
    /Invalid feed: content is not RSS or Atom/,
  );
  assert.throws(
    () => parseFeed("x".repeat(MAX_FEED_BYTES + 1)),
    /Invalid feed: content exceeds the maximum size/,
  );
  assert.throws(() => parseFeed(null as never), /Invalid feed: expected a string/);
});

test("selectBreachLeads filtra por palabras clave sin distinguir tildes ni mayúsculas", () => {
  const items = parseFeed(RSS_FIXTURE);
  const leads = selectBreachLeads(items, "fuente-oficial");
  assert.deepEqual(
    leads.map((lead) => lead.externalId),
    ["aviso-1", "aviso-4"],
  );
  assert.deepEqual(Object.keys(leads[0]).sort(), [
    "externalId",
    "publishedDate",
    "sourceId",
    "title",
    "url",
  ]);
  assert.equal(leads[0].sourceId, "fuente-oficial");
  const accented = selectBreachLeads(
    [{ externalId: "x", title: "FILTRACION MASIVA", url: "https://example.org/x" }],
    "fuente-oficial",
  );
  assert.equal(accented.length, 1);
  const expanded = selectBreachLeads(
    [
      { externalId: "v", title: "Vulnerabilidad crítica en plataforma estatal", url: "https://example.org/v" },
      { externalId: "m", title: "Malware afecta a usuarios del servicio", url: "https://example.org/m" },
      { externalId: "r", title: "Robo de identidad masivo", url: "https://example.org/r" },
      { externalId: "d", title: "Ataque de denegación de servicio", url: "https://example.org/d" },
    ],
    "fuente-oficial",
  );
  assert.deepEqual(expanded.map((lead) => lead.externalId), ["v", "m", "r", "d"]);
  const unrelated = selectBreachLeads(
    [{ externalId: "y", title: "Jornada de vacunación", url: "https://example.org/y" }],
    "fuente-oficial",
  );
  assert.deepEqual(unrelated, []);
});

test("parseLeads valida la cola privada y mergeLeads deduplica sin mutar", () => {
  const lead = {
    sourceId: "fuente-oficial",
    externalId: "aviso-1",
    title: "Filtración ficticia",
    url: "https://example.org/aviso-1",
    publishedDate: "2024-03-11",
  };
  assert.deepEqual(parseLeads([lead]), [lead]);
  assert.throws(
    () => parseLeads([{ ...lead, descripcion: "campo no permitido" }]),
    /Invalid lead data: \[0\]\.descripcion: unknown field/,
  );
  assert.throws(
    () => parseLeads([{ ...lead, url: "javascript:alert(1)" }]),
    /Invalid lead data: \[0\]\.url: /,
  );
  assert.throws(
    () => parseLeads([{ ...lead, publishedDate: "2024-02-30" }]),
    /Invalid lead data: \[0\]\.publishedDate: /,
  );
  const existing = [lead];
  const duplicate = { ...lead, sourceId: "otra-fuente" };
  const sameUrl = {
    ...lead,
    externalId: "aviso-1-bis",
  };
  const incoming = [
    { ...lead },
    sameUrl,
    duplicate,
    {
      ...lead,
      sourceId: "otra-fuente",
      externalId: "aviso-2",
      url: "https://example.org/aviso-2",
    },
  ];
  const snapshotExisting = structuredClone(existing);
  const snapshotIncoming = structuredClone(incoming);
  const merged = mergeLeads(existing, incoming);
  assert.deepEqual(
    merged.map((item) => `${item.sourceId}:${item.externalId}`),
    ["fuente-oficial:aviso-1", "otra-fuente:aviso-1", "otra-fuente:aviso-2"],
  );
  assert.deepEqual(existing, snapshotExisting);
  assert.deepEqual(incoming, snapshotIncoming);
});

test("el estado de peticiones respeta el límite diario y se reinicia al día siguiente", () => {
  const source = validSource({ maxRequestsPerDay: 2 });
  assert.deepEqual(parseRequestState({ requests: {} }), { requests: {} });
  assert.throws(
    () => parseRequestState({ requests: { "2024-03-11": { "fuente-oficial": -1 } } }),
    /Invalid request state: /,
  );
  assert.throws(
    () => parseRequestState({ otra: true }),
    /Invalid request state: \$\.otra: unknown field/,
  );
  const today = "2024-03-11";
  let state = parseRequestState({ requests: {} });
  assert.equal(canRequestSource(state, source, today), true);
  state = recordSourceRequest(state, source.id, today);
  assert.equal(canRequestSource(state, source, today), true);
  state = recordSourceRequest(state, source.id, today);
  assert.equal(canRequestSource(state, source, today), false);
  assert.equal(canRequestSource(state, source, "2024-03-12"), true);
  assert.equal(state.requests[today][source.id], 2);
});

test("fetchSourceLeads falla cerrado para fuentes inactivas, endpoints inseguros y respuestas inválidas", async () => {
  const expired = validSource({ reReviewAt: "2024-03-31" });
  const called: string[] = [];
  const okFetch = async () =>
    ({
      ok: true,
      status: 200,
      text: async () => RSS_FIXTURE,
    }) as never;
  await assert.rejects(
    () => fetchSourceLeads(expired, okFetch, "2024-04-01"),
    /Source "fuente-oficial" has an expired or inactive grant on 2024-04-01/,
  );
  const insecure = { ...validSource(), endpoint: "http://example.org/feed" };
  await assert.rejects(
    () => fetchSourceLeads(insecure, okFetch, "2024-03-11"),
    /Source "fuente-oficial" endpoint must be an absolute https URL/,
  );
  const source = validSource();
  const failingFetch = async () =>
    ({ ok: false, status: 503, text: async () => "" }) as never;
  await assert.rejects(
    () => fetchSourceLeads(source, failingFetch, "2024-03-11"),
    /Source "fuente-oficial" responded with HTTP 503/,
  );
  const oversizedFetch = async () =>
    ({
      ok: true,
      status: 200,
      text: async () => "x".repeat(MAX_FEED_BYTES + 1),
    }) as never;
  await assert.rejects(
    () => fetchSourceLeads(source, oversizedFetch, "2024-03-11"),
    /Invalid feed: content exceeds the maximum size/,
  );
  const leads = await fetchSourceLeads(source, sourcedFetch(source, called), "2024-03-11");
  assert.deepEqual(
    leads.map((lead) => lead.externalId),
    ["aviso-1", "aviso-4"],
  );
  assert.deepEqual(called, [source.endpoint]);
});

function sourcedFetch(source: ReturnType<typeof validSource>, called: string[]) {
  return async (url: string, init: { headers: Record<string, string>; redirect: string }) => {
    called.push(url);
    assert.equal(url, source.endpoint);
    assert.equal(init.redirect, "error");
    assert.match(init.headers.accept, /application\/rss\+xml/);
    return { ok: true, status: 200, text: async () => RSS_FIXTURE };
  };
}
