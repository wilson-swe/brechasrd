import assert from "node:assert/strict";
import test from "node:test";
import { incidents, type Incident } from "../src/lib/incidents.ts";
import {
  PUBLIC_RSS_CONTENT_TYPE,
  buildPublicRss,
  escapeXml,
  publicRssResponse,
} from "../src/lib/public-rss.ts";
import { GET, prerender } from "../src/pages/rss.xml.ts";

function incident(overrides: Record<string, unknown> = {}): Incident {
  return {
    slug: "ficticio-caso-verificado",
    organization: "Organización Ficticia Ejemplo",
    title: "Aviso ficticio verificado",
    incidentDate: "2024-03-10",
    publishedDate: "2024-03-12",
    summary: "RESUMEN-PUBLICO-FUERA-DEL-FEED",
    sector: "Salud",
    type: "Phishing",
    status: "verificado",
    compromisedData: ["DATO-PUBLICO-FUERA-DEL-FEED"],
    sources: [
      {
        label: "FUENTE-PUBLICA-FUERA-DEL-FEED",
        url: "https://example.org/aviso",
      },
    ],
    ...overrides,
  } as unknown as Incident;
}

const ALERT_IDS = [
  "34ea4f79-baf7-48c6-9f48-dedcc24d47f6",
  "f098cfe2-7d41-4800-8ce0-c3c7d3a5d493",
  "cd6fa462-ff76-42f3-9fc5-071488b3334e",
];

const EMPTY_RSS = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<rss version="2.0">',
  "  <channel>",
  "    <title>BrechasRD</title>",
  "    <link>https://brechasrd.com/</link>",
  "    <description>Registro público de brechas de datos e incidentes de ciberseguridad en República Dominicana.</description>",
  "  </channel>",
  "</rss>",
  "",
].join("\n");

const LIVE_RSS = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<rss version="2.0">',
  "  <channel>",
  "    <title>BrechasRD</title>",
  "    <link>https://brechasrd.com/</link>",
  "    <description>Registro público de brechas de datos e incidentes de ciberseguridad en República Dominicana.</description>",
  "    <item>",
  "      <title>[Verificado] Aviso ficticio verificado</title>",
  "      <link>https://brechasrd.com/brechas/ficticio-caso-verificado/</link>",
  '      <guid isPermaLink="true">https://brechasrd.com/brechas/ficticio-caso-verificado/</guid>',
  "      <pubDate>Tue, 12 Mar 2024 00:00:00 GMT</pubDate>",
  "    </item>",
  "  </channel>",
  "</rss>",
  "",
].join("\n");

test("escapeXml escapes XML text and omits characters invalid in XML", () => {
  assert.equal(
    escapeXml(`A & B <aviso> "ficticio" 'seguro'`),
    "A &amp; B &lt;aviso&gt; &quot;ficticio&quot; &apos;seguro&apos;",
  );
  assert.equal(escapeXml("boletín áéíóú ñ 😀"), "boletín áéíóú ñ 😀");
  assert.equal(escapeXml("control\u0000\u0001\u000Bfin"), "controlfin");
});

test("publica un RSS vacío exacto, real y sin entradas inventadas", async () => {
  const xml = buildPublicRss([]);
  assert.equal(xml, EMPTY_RSS);
  assert.equal(xml.includes("<item"), false);

  const response = publicRssResponse([]);
  assert.equal(response.headers.get("content-type"), PUBLIC_RSS_CONTENT_TYPE);
  assert.equal(PUBLIC_RSS_CONTENT_TYPE, "application/rss+xml; charset=utf-8");
  assert.equal(await response.text(), EMPTY_RSS);

  const bytes = await publicRssResponse([]).arrayBuffer();
  assert.equal(new TextDecoder("utf-8", { fatal: true }).decode(bytes), EMPTY_RSS);
});

test("conserva el enlace, GUID y fecha de publicación de la ficha verificada", () => {
  assert.equal(buildPublicRss([incident()]), LIVE_RSS);
});

test("incluye todos los estados y solo difunde título, estado y enlace general para los no verificados", async () => {
  const items = [
    incident(),
    incident({
      slug: "borrador-interno-uno",
      publicAlertId: ALERT_IDS[0],
      title: "Aviso & <boletín>",
      status: "en-verificacion",
      publishedDate: "2025-06-21",
    }),
    incident({
      slug: "borrador-interno-dos",
      publicAlertId: ALERT_IDS[1],
      title: "Aviso & <boletín>",
      status: "no-verificado",
      publishedDate: "2025-07-22",
    }),
  ];
  const before = structuredClone(items);
  const response = publicRssResponse(items);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), PUBLIC_RSS_CONTENT_TYPE);
  const xml = await response.text();
  const entries = [...xml.matchAll(/^    <item>\n([\s\S]*?)\n    <\/item>$/gm)].map((match) => match[1]);
  assert.equal(entries.length, 3);
  assert.equal(entries[0], LIVE_RSS.match(/^    <item>\n([\s\S]*?)\n    <\/item>$/m)?.[1]);

  ["En verificación", "No verificado"].forEach((status, index) => {
    const lines = entries[index + 1].split("\n");
    assert.equal(lines.length, 3, "no debe publicar otros campos del registro");
    assert.equal(lines[0], `      <title>[${status}] Aviso &amp; &lt;boletín&gt;</title>`);
    assert.equal(lines[1], "      <link>https://brechasrd.com/#registro</link>");
    assert.equal(
      lines[2],
      `      <guid isPermaLink="false">brechasrd:aviso:${ALERT_IDS[index]}</guid>`,
      "el GUID debe distinguir alertas con el mismo título sin incluir datos privados",
    );
  });
  assert.deepEqual(items, before);
});

test("insertar antes un aviso con el mismo título no cambia los GUID anteriores", async () => {
  const first = incident({ slug: "privado-uno", status: "no-verificado", publicAlertId: ALERT_IDS[0] });
  const second = incident({ ...first, slug: "privado-dos", publicAlertId: ALERT_IDS[1] });
  const inserted = incident({ ...first, slug: "privado-tres", publicAlertId: ALERT_IDS[2] });
  const guids = async (items: Incident[]) =>
    [...(await publicRssResponse(items).text()).matchAll(/<guid isPermaLink="false">([^<]+)<\/guid>/g)]
      .map((match) => match[1]);

  const original = await guids([first, second]);
  const expanded = await guids([inserted, first, second]);
  assert.deepEqual(expanded.slice(1), original);
  assert.deepEqual(expanded, [ALERT_IDS[2], ALERT_IDS[0], ALERT_IDS[1]].map((id) => `brechasrd:aviso:${id}`));
  assert.equal(new Set(expanded).size, 3);
});

test("no publica estados desconocidos, enlaces de ficha inválidos ni avisos sin ID público válido", () => {
  const items = [
    incident({ status: "interno", title: "Aviso interno" }),
    incident({ slug: "../interno", title: "Ficha con enlace inválido" }),
    incident({ status: "en-verificacion" }),
    incident({ status: "no-verificado", publicAlertId: "borrador-interno" }),
  ];
  const before = structuredClone(items);
  assert.equal(buildPublicRss(items), EMPTY_RSS);
  assert.deepEqual(items, before);
});

test("escapa el título publicado y conserva la codificación UTF-8", async () => {
  const title = `Aviso & <boletín> "ficticio" 'seguro'\u0001`;
  const xml = buildPublicRss([incident({ title })]);
  assert.ok(
    xml.includes(
      "<title>[Verificado] Aviso &amp; &lt;boletín&gt; &quot;ficticio&quot; &apos;seguro&apos;</title>",
    ),
  );
  assert.equal(xml.includes("\u0001"), false);

  const response = publicRssResponse([incident({ title })]);
  const bytes = await response.arrayBuffer();
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  assert.equal(decoded, xml);
  assert.ok(decoded.includes("boletín"));
});

test("omite pubDate si falta una fecha de publicación válida y nunca usa incidentDate", () => {
  const missingDate = incident({
    slug: "ficticio-sin-publicacion",
    publishedDate: undefined,
    incidentDate: "2024-01-09",
  });
  const invalidDate = incident({
    slug: "ficticio-fecha-invalida",
    publishedDate: "2024-02-30",
    incidentDate: "2024-01-08",
  });

  const xml = buildPublicRss([missingDate, invalidDate]);
  assert.equal(xml.includes("<pubDate>"), false);
  assert.equal(xml.includes("2024"), false);
  assert.ok(
    xml.includes("<link>https://brechasrd.com/brechas/ficticio-sin-publicacion/</link>"),
  );
  assert.ok(
    xml.includes("<link>https://brechasrd.com/brechas/ficticio-fecha-invalida/</link>"),
  );
});

test("el endpoint /rss.xml conserva el prerender y sirve el catálogo completo sin mutarlo", async () => {
  const before = structuredClone(incidents);
  const response = await GET({} as never);
  assert.equal(prerender, true);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), PUBLIC_RSS_CONTENT_TYPE);
  const xml = await response.text();
  assert.equal(xml, buildPublicRss(before));
  assert.equal([...xml.matchAll(/<item>/g)].length, before.length);
  assert.deepEqual(incidents, before);
});
