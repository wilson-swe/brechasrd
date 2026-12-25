import assert from "node:assert/strict";
import test from "node:test";
import type { Incident } from "../src/lib/incidents.ts";
import {
  PUBLIC_RSS_CONTENT_TYPE,
  buildPublicRss,
  escapeXml,
  publicRssResponse,
} from "../src/lib/public-rss.ts";
import { GET } from "../src/pages/rss.xml.ts";
import { publicIncidents } from "../src/components/RegistryData.ts";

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
  "      <title>Aviso ficticio verificado</title>",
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

test("publica un RSS vivo exacto con solo registros verificados y campos públicos mínimos", () => {
  const verified = incident();
  const draft = incident({
    slug: "ficticio-borrador-en-verificacion",
    title: "BORRADOR-SECRETO-EN-VERIFICACION",
    organization: "ORG-BORRADOR-SECRETA",
    summary: "RESUMEN-BORRADOR-SECRETO",
    status: "en-verificacion",
    sources: [
      { label: "FUENTE-BORRADOR-SECRETA", url: "https://example.org/borrador" },
    ],
  });
  const unverified = incident({
    slug: "ficticio-no-verificado",
    title: "BORRADOR-SECRETO-NO-VERIFICADO",
    summary: "RESUMEN-NO-VERIFICADO-SECRETO",
    status: "no-verificado",
  });

  assert.equal(buildPublicRss([verified, draft, unverified]), LIVE_RSS);

  const response = publicRssResponse([verified, draft, unverified]);
  assert.equal(response.headers.get("content-type"), PUBLIC_RSS_CONTENT_TYPE);

  const live = buildPublicRss([verified, draft, unverified]);
  for (const hidden of [
    "BORRADOR-SECRETO-EN-VERIFICACION",
    "ORG-BORRADOR-SECRETA",
    "RESUMEN-BORRADOR-SECRETO",
    "FUENTE-BORRADOR-SECRETA",
    "BORRADOR-SECRETO-NO-VERIFICADO",
    "RESUMEN-NO-VERIFICADO-SECRETO",
    "RESUMEN-PUBLICO-FUERA-DEL-FEED",
    "DATO-PUBLICO-FUERA-DEL-FEED",
    "FUENTE-PUBLICA-FUERA-DEL-FEED",
    "2024-03-10",
  ]) {
    assert.equal(live.includes(hidden), false, `el feed filtró ${hidden}`);
  }
});

test("escapa el título publicado y conserva la codificación UTF-8", async () => {
  const title = `Aviso & <boletín> "ficticio" 'seguro'\u0001`;
  const xml = buildPublicRss([incident({ title })]);
  assert.ok(
    xml.includes(
      "<title>Aviso &amp; &lt;boletín&gt; &quot;ficticio&quot; &apos;seguro&apos;</title>",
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

test("el endpoint estático usa los registros públicos verificados sin mutarlos", async () => {
  const before = structuredClone(publicIncidents);
  const response = await GET({} as never);
  assert.equal(response.headers.get("content-type"), PUBLIC_RSS_CONTENT_TYPE);
  assert.equal(await response.text(), buildPublicRss(publicIncidents));
  assert.deepEqual(publicIncidents, before);

  const input = [incident()];
  const snapshot = structuredClone(input);
  buildPublicRss(input);
  assert.deepEqual(input, snapshot);
});
