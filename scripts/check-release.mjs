#!/usr/bin/env node
import { readFileSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

const ORIGIN = "https://brechasrd.com";
const EXPECTED_PAGES = [
  { path: "/", file: "index.html" },
  { path: "/alertas/", file: "alertas/index.html" },
  { path: "/estadisticas/", file: "estadisticas/index.html" },
  { path: "/metodologia/", file: "metodologia/index.html" },
  { path: "/privacidad/", file: "privacidad/index.html" },
  { path: "/aviso-legal/", file: "aviso-legal/index.html" },
  { path: "/reportar/", file: "reportar/index.html" },
];
const REQUIRED_ASSETS = ["huella.svg", "huella-social.png"];
const REQUIRED_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Permitted-Cross-Domain-Policies": "none",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
};

const HELP = `Uso: node scripts/check-release.mjs [opciones]

Comprueba sin red el catálogo fuente y el artefacto estático (dist/) antes de
publicarlo en Cloudflare Pages. No despliega ni modifica DNS.

Opciones:
  --source <ruta>  Catálogo JSON de incidentes (por defecto: src/data/incidents.json)
  --dist <ruta>    Carpeta del build estático (por defecto: dist)
  --help           Muestra esta ayuda

Códigos de salida: 0 = apto para despliegue; 1 = comprobación fallida; 2 = argumentos inválidos.
`;

const SUCCESS = [
  "release-check: OK",
  `origen: ${ORIGIN}`,
  "cabeceras: _headers comprobado localmente; la entrega en Cloudflare no se verifica sin red",
  "",
].join("\n");

function displayPath(target) {
  const rel = relative(process.cwd(), target);
  if (rel && !rel.startsWith("..") && !isAbsolute(rel)) {
    return rel.split(sep).join("/");
  }
  return target;
}

function parseArgs(argv) {
  const options = { source: "src/data/incidents.json", dist: "dist" };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") return { help: true };
    if (arg === "--source" || arg === "--dist") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) {
        return { error: `falta el valor de ${arg}` };
      }
      index += 1;
      if (arg === "--source") options.source = value;
      else options.dist = value;
      continue;
    }
    return { error: `argumento inválido: ${arg}` };
  }
  return options;
}

function readSource(sourcePath, issues) {
  let text;
  try {
    text = readFileSync(sourcePath, "utf8");
  } catch {
    issues.push(`catálogo: no se pudo leer ${displayPath(sourcePath)}`);
    return null;
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    issues.push("catálogo: JSON inválido");
    return null;
  }
  if (!Array.isArray(data)) {
    issues.push("catálogo: se esperaba un array");
    return null;
  }
  for (let index = 0; index < data.length; index += 1) {
    const entry = data[index];
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      issues.push(`catálogo: [${index}] no es un objeto`);
    } else if (entry.status !== "verificado") {
      issues.push(
        `catálogo: [${index}] no tiene estado "verificado"; se omiten sus campos`,
      );
    }
  }
  return issues.length === 0 ? data : null;
}

async function validateSchema(data, issues) {
  try {
    const { parseIncidents } = await import("../src/lib/incidents.ts");
    parseIncidents(data);
  } catch {
    issues.push("catálogo: no cumple el esquema de incidentes");
  }
}

function parseAttributes(tag) {
  const attrs = {};
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of tag.matchAll(pattern)) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? "";
  }
  return attrs;
}

function extractLinkHrefs(html, rel) {
  const hrefs = [];
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    if ((attrs.rel ?? "").toLowerCase() === rel) hrefs.push(attrs.href ?? "");
  }
  return hrefs;
}

function extractMetaContents(html, property) {
  const contents = [];
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    if ((attrs.property ?? "").toLowerCase() === property) {
      contents.push(attrs.content ?? "");
    }
  }
  return contents;
}

function checkOriginMetadata(filePath, pagePath, html, issues) {
  const display = displayPath(filePath);
  const expectedUrl = `${ORIGIN}${pagePath}`;
  const canonicals = extractLinkHrefs(html, "canonical");
  if (canonicals.length === 0) {
    issues.push(`origen: ${display}: falta canonical ${expectedUrl}`);
  }
  for (const href of canonicals) {
    if (href !== expectedUrl) {
      issues.push(
        `origen: ${display}: canonical debe ser ${expectedUrl} (encontrado ${href})`,
      );
    }
  }
  const ogUrls = extractMetaContents(html, "og:url");
  if (ogUrls.length === 0) {
    issues.push(`origen: ${display}: falta og:url ${expectedUrl}`);
  }
  for (const content of ogUrls) {
    if (content !== expectedUrl) {
      issues.push(
        `origen: ${display}: og:url debe ser ${expectedUrl} (encontrado ${content})`,
      );
    }
  }
}

function checkPageContent(filePath, pagePath, html, issues) {
  const display = displayPath(filePath);
  if (pagePath === "/reportar/") {
    if (
      !html.includes("Canal de recepción aún no disponible.") ||
      !html.includes("no solicita ni transmite información")
    ) {
      issues.push(
        `reportar: ${display} no indica que el canal no está disponible y es inerte`,
      );
    }
    if (/<(?:form|input|textarea)\b/i.test(html)) {
      issues.push(
        `reportar: ${display} contiene un formulario o campo de entrada activo`,
      );
    }
  }
  if (
    pagePath === "/privacidad/" &&
    (!html.includes("el canal de reportes no está habilitado") ||
      !html.includes("Wilson Terrero, Estados Unidos") ||
      !html.includes("contacto@brechasrd.com"))
  ) {
    issues.push(
      `privacidad: ${display} debe mantener el canal de reportes deshabilitado e identificar al responsable`,
    );
  }
  if (
    pagePath === "/metodologia/" &&
    (!html.includes("canal privado de rectificación") ||
      !html.includes("contacto@brechasrd.com") ||
      !html.includes("reporte privado del repositorio"))
  ) {
    issues.push(
      `metodologia: ${display} debe indicar el canal privado de rectificación`,
    );
  }
  if (
    pagePath === "/aviso-legal/" &&
    (!html.includes("Wilson Terrero, con ubicación en Estados Unidos") ||
      !html.includes("contacto@brechasrd.com") ||
      !html.includes("reporte privado del repositorio"))
  ) {
    issues.push(
      `aviso-legal: ${display} debe identificar al operador y el canal privado de rectificación`,
    );
  }
}

function decodeXml(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'");
}

function extractLocs(xml) {
  const locs = [];
  for (const match of xml.matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/gi)) {
    locs.push(decodeXml(match[1]));
  }
  return locs;
}

function isProductionUrl(value) {
  if (!value.startsWith(`${ORIGIN}/`)) return false;
  try {
    return new URL(value).origin === ORIGIN;
  } catch {
    return false;
  }
}

function parseHeaders(text) {
  const blocks = new Map();
  let current = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (!/^\s/.test(rawLine)) {
      current = trimmed;
      if (!blocks.has(current)) blocks.set(current, new Map());
      continue;
    }
    if (!current) continue;
    const colon = rawLine.indexOf(":");
    if (colon === -1) continue;
    const name = rawLine.slice(0, colon).trim().toLowerCase();
    const value = rawLine.slice(colon + 1).trim();
    blocks.get(current).set(name, value);
  }
  return blocks;
}

function checkDist(distPath, issues) {
  const distDisplay = displayPath(distPath);
  let stats;
  try {
    stats = statSync(distPath);
  } catch {
    issues.push(`artefacto: no se encontró la carpeta ${distDisplay}`);
    return;
  }
  if (!stats.isDirectory()) {
    issues.push(`artefacto: ${distDisplay} no es una carpeta`);
    return;
  }

  const readRequired = (relativeFile) => {
    const filePath = resolve(distPath, relativeFile);
    try {
      if (!statSync(filePath).isFile()) throw new Error("not a file");
      return readFileSync(filePath, "utf8");
    } catch {
      issues.push(`artefacto: falta ${displayPath(filePath)}`);
      return null;
    }
  };

  for (const page of EXPECTED_PAGES) {
    const html = readRequired(page.file);
    if (html === null) continue;
    const filePath = resolve(distPath, page.file);
    checkOriginMetadata(filePath, page.path, html, issues);
    checkPageContent(filePath, page.path, html, issues);
  }

  const robots = readRequired("robots.txt");
  if (robots !== null) {
    const lines = robots
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));
    if (!lines.some((line) => /^User-agent:\s*\*$/i.test(line))) {
      issues.push("robots: falta User-agent: *");
    }
    if (!lines.some((line) => /^Allow:\s*\/$/i.test(line))) {
      issues.push("robots: falta Allow: /");
    }
    if (lines.some((line) => /^Disallow:\s*\/$/i.test(line))) {
      issues.push("robots: no debe bloquear el rastreo con Disallow: /");
    }
    const expectedSitemap = `${ORIGIN}/sitemap-index.xml`;
    const sitemapLines = lines
      .filter((line) => /^Sitemap:/i.test(line))
      .map((line) => line.slice(line.indexOf(":") + 1).trim());
    if (sitemapLines.length === 0) {
      issues.push(`robots: falta la línea Sitemap: ${expectedSitemap}`);
    }
    for (const line of sitemapLines) {
      if (line !== expectedSitemap) {
        issues.push(
          `robots: Sitemap debe ser ${expectedSitemap} (encontrado ${line})`,
        );
      }
    }
  }

  const sitemapIndex = readRequired("sitemap-index.xml");
  if (sitemapIndex !== null) {
    const indexDisplay = displayPath(resolve(distPath, "sitemap-index.xml"));
    const indexLocs = extractLocs(sitemapIndex);
    if (indexLocs.length === 0) {
      issues.push(`sitemap: ${indexDisplay} no contiene URLs`);
    }
    const pageUrls = new Set();
    for (const loc of indexLocs) {
      if (!isProductionUrl(loc)) {
        issues.push(`sitemap: origen no canónico en ${indexDisplay}: ${loc}`);
        continue;
      }
      const url = new URL(loc);
      if (!url.pathname.endsWith(".xml")) {
        issues.push(
          `sitemap: ${indexDisplay} debe referenciar un sitemap .xml: ${loc}`,
        );
        continue;
      }
      const childRelative = decodeURIComponent(url.pathname.slice(1));
      const childPath = resolve(distPath, childRelative);
      if (childPath !== distPath && !childPath.startsWith(`${distPath}${sep}`)) {
        issues.push(`sitemap: ruta fuera del artefacto: ${loc}`);
        continue;
      }
      let childXml;
      try {
        if (!statSync(childPath).isFile()) throw new Error("not a file");
        childXml = readFileSync(childPath, "utf8");
      } catch {
        issues.push(`artefacto: falta ${displayPath(childPath)}`);
        continue;
      }
      const childDisplay = displayPath(childPath);
      for (const childLoc of extractLocs(childXml)) {
        if (!isProductionUrl(childLoc)) {
          issues.push(
            `sitemap: origen no canónico en ${childDisplay}: ${childLoc}`,
          );
          continue;
        }
        const childUrl = new URL(childLoc);
        if (!childUrl.pathname.endsWith("/")) {
          issues.push(
            `sitemap: URL sin barra final en ${childDisplay}: ${childLoc}`,
          );
        }
        pageUrls.add(`${childUrl.origin}${childUrl.pathname}`);
      }
    }
    for (const page of EXPECTED_PAGES) {
      const expectedUrl = `${ORIGIN}${page.path}`;
      if (!pageUrls.has(expectedUrl)) {
        issues.push(`sitemap: falta URL esperada ${expectedUrl}`);
      }
    }
  }

  const headersText = readRequired("_headers");
  if (headersText !== null) {
    const headersDisplay = displayPath(resolve(distPath, "_headers"));
    const blocks = parseHeaders(headersText);
    const wildcard = blocks.get("/*");
    if (!wildcard) {
      issues.push(`cabeceras: falta el bloque /* en ${headersDisplay}`);
    } else {
      for (const [name, expectedValue] of Object.entries(REQUIRED_HEADERS)) {
        const actual = wildcard.get(name.toLowerCase());
        if (actual === undefined) {
          issues.push(`cabeceras: falta la directiva ${name} en /*`);
        } else if (actual !== expectedValue) {
          issues.push(
            `cabeceras: ${name} en /* debe ser ${expectedValue} (encontrado ${actual})`,
          );
        }
      }
    }
  }

  for (const asset of REQUIRED_ASSETS) {
    const assetPath = resolve(distPath, asset);
    try {
      if (!statSync(assetPath).isFile()) throw new Error("not a file");
    } catch {
      issues.push(`artefacto: falta ${displayPath(assetPath)}`);
    }
  }
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (parsed.error) {
    process.stderr.write(
      `release-check: ${parsed.error}\nUsa --help para ver las opciones.\n`,
    );
    return 2;
  }

  const issues = [];
  const sourcePath = resolve(process.cwd(), parsed.source);
  const distPath = resolve(process.cwd(), parsed.dist);
  const sourceData = readSource(sourcePath, issues);
  if (sourceData !== null) {
    await validateSchema(sourceData, issues);
  }
  if (issues.length === 0) {
    checkDist(distPath, issues);
  }

  if (issues.length > 0) {
    process.stderr.write(
      `release-check: FAIL\n${issues.map((issue) => `- ${issue}`).join("\n")}\n`,
    );
    return 1;
  }
  process.stdout.write(SUCCESS);
  return 0;
}

process.exitCode = await main();
