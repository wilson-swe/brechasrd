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
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const SCRIPT = fileURLToPath(new URL("../scripts/check-release.mjs", import.meta.url));
const ORIGIN = "https://brechasrd.com";
const PAGES = [
  "/",
  "/alertas/",
  "/estadisticas/",
  "/metodologia/",
  "/privacidad/",
  "/aviso-legal/",
  "/reportar/",
];

const HEADERS = `# Cabeceras defensivas para Cloudflare Pages (sin CSP en esta fase).
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-origin
  X-Permitted-Cross-Domain-Policies: none
  Strict-Transport-Security: max-age=31536000; includeSubDomains
`;

const PAGE_EXTRAS: Record<string, string> = {
  "/": "<h1>brechasrd.com</h1>",
  "/alertas/": "<h1>Alertas</h1><p>No hay alertas publicadas.</p>",
  "/estadisticas/": "<h1>Estadísticas</h1>",
  "/metodologia/":
    "<h1>Metodología</h1><p>Utiliza el canal privado de rectificación en contacto@brechasrd.com o el reporte privado del repositorio; no uses canales públicos para enviar datos personales.</p>",
  "/privacidad/":
    "<h1>Privacidad</h1><p>Responsable: Wilson Terrero, Estados Unidos. El canal de reportes es por correo a aviso@brechasrd.com y no es anónimo ni cifrado. Contacto: contacto@brechasrd.com.</p>",
  "/aviso-legal/":
    "<h1>Aviso legal</h1><p>Operado por Wilson Terrero, con ubicación en Estados Unidos. Escribe a contacto@brechasrd.com o utiliza el reporte privado del repositorio para correcciones.</p>",
  "/reportar/":
    "<h1>Avisar de una brecha de seguridad</h1><p>El correo no es anónimo ni cifrado. Escribe a aviso@brechasrd.com.</p>",
};

const DRAFT_A = {
  slug: "borrador-secreto-a",
  publicAlertId: "24859ed9-e497-4e37-b66f-ab8c2bedf905",
  organization: "ORG-SECRET-A",
  title: "TITLE-SECRET-A",
  incidentDate: "2026-01-01",
  publishedDate: "2026-01-02",
  summary: "SUMMARY-SECRET-A",
  sector: "SECTOR-SECRET-A",
  type: "TYPE-SECRET-A",
  status: "en-verificacion",
  compromisedData: ["DATA-SECRET-A"],
  sources: [{ label: "SOURCE-LABEL-SECRET-A", url: "https://example.test/source-secret-a" }],
};

const DRAFT_B = {
  ...DRAFT_A,
  slug: "borrador-secreto-b",
  publicAlertId: "1666db12-61e0-4d82-b446-c5433623862a",
  organization: "ORG-SECRET-B",
  title: "TITLE-SECRET-B",
  summary: "SUMMARY-SECRET-B",
  status: "no-verificado",
  sources: [{ label: "SOURCE-LABEL-SECRET-B", url: "https://example.test/source-secret-b" }],
};

const VERIFIED = {
  slug: "caso-verificado",
  organization: "ORG-PUBLICA",
  title: "TITLE-PUBLICA",
  incidentDate: "2026-01-01",
  publishedDate: "2026-01-02",
  summary: "SUMMARY-PUBLICA",
  sector: "SECTOR-PUBLICA",
  type: "TYPE-PUBLICA",
  status: "verificado",
  compromisedData: ["DATA-PUBLICA"],
  sources: [{ label: "SOURCE-PUBLICA", url: "https://example.test/source-public" }],
};

function pageHtml(path: string): string {
  return `<!doctype html>
<html lang="es-DO">
<head>
<link rel="canonical" href="${ORIGIN}${path}">
<meta property="og:url" content="${ORIGIN}${path}">
</head>
<body>${PAGE_EXTRAS[path] ?? `<h1>${path}</h1>`}</body>
</html>
`;
}

function sitemapIndex(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap><loc>${ORIGIN}/sitemap-0.xml</loc></sitemap>
</sitemapindex>
`;
}

function sitemapUrls(paths = PAGES): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `  <url><loc>${ORIGIN}${path}</loc></url>`).join("\n")}
</urlset>
`;
}

function writeFile(root: string, relativePath: string, content: string): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function createFixture(
  t: { after: (fn: () => void) => void },
  options: { incidents?: unknown[] } = {},
): string {
  const root = mkdtempSync(join(tmpdir(), "brechasrd-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFile(root, "src/data/incidents.json", JSON.stringify(options.incidents ?? [], null, 2));
  for (const path of PAGES) {
    const file = path === "/" ? "index.html" : `${path.slice(1)}index.html`;
    writeFile(root, `dist/${file}`, pageHtml(path));
  }
  writeFile(root, "dist/robots.txt", `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap-index.xml\n`);
  writeFile(root, "dist/sitemap-index.xml", sitemapIndex());
  writeFile(root, "dist/sitemap-0.xml", sitemapUrls());
  writeFile(root, "dist/_headers", HEADERS);
  writeFile(root, "dist/huella.svg", "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>\n");
  writeFile(root, "dist/huella-social.png", "png-fixture");
  return root;
}

function run(root: string, args: string[] = []) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: root,
    encoding: "utf8",
  });
}

const SUCCESS_STDOUT = [
  "release-check: OK",
  `origen: ${ORIGIN}`,
  "cabeceras: _headers comprobado localmente; la entrega en Cloudflare no se verifica sin red",
  "",
].join("\n");

test("muestra la ayuda sin tocar el artefacto", (t) => {
  const root = createFixture(t);
  const result = run(root, ["--help"]);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assert.equal(
    result.stdout,
    [
      "Uso: node scripts/check-release.mjs [opciones]",
      "",
      "Comprueba sin red el catálogo fuente y el artefacto estático (dist/) antes de",
      "publicarlo en Cloudflare Pages. No despliega ni modifica DNS.",
      "",
      "Opciones:",
      "  --source <ruta>  Catálogo JSON de incidentes (por defecto: src/data/incidents.json)",
      "  --dist <ruta>    Carpeta del build estático (por defecto: dist)",
      "  --help           Muestra esta ayuda",
      "",
      "Códigos de salida: 0 = apto para despliegue; 1 = comprobación fallida; 2 = argumentos inválidos.",
      "",
    ].join("\n"),
  );
});

test("acepta catálogo vacío y artefacto completo", (t) => {
  const root = createFixture(t);
  const result = run(root);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, SUCCESS_STDOUT);
  assert.equal(result.stderr, "");
});

test("acepta catálogo con registros verificados", (t) => {
  const root = createFixture(t, { incidents: [VERIFIED] });
  const result = run(root);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, SUCCESS_STDOUT);
  assert.equal(result.stderr, "");
});

test("acepta rutas explícitas con --source y --dist", (t) => {
  const root = createFixture(t);
  const result = run(REPO_ROOT, [
    "--source",
    join(root, "src/data/incidents.json"),
    "--dist",
    join(root, "dist"),
  ]);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, SUCCESS_STDOUT);
  assert.equal(result.stderr, "");
});

test("acepta señales en verificación y no-verificadas validadas por el esquema", (t) => {
  const root = createFixture(t, { incidents: [DRAFT_A, VERIFIED, DRAFT_B] });
  const sourcePath = join(root, "src/data/incidents.json");
  const before = readFileSync(sourcePath, "utf8");
  const result = run(root);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, SUCCESS_STDOUT);
  assert.equal(result.stderr, "");
  assert.equal(readFileSync(sourcePath, "utf8"), before);
});

test("rechaza una señal sin ID público sin exponer ni modificar el catálogo", (t) => {
  const root = createFixture(t, { incidents: [{ ...DRAFT_A, publicAlertId: undefined }] });
  const sourcePath = join(root, "src/data/incidents.json");
  const before = readFileSync(sourcePath);
  const result = run(root);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "release-check: FAIL\n- catálogo: no cumple el esquema de incidentes\n");
  assert.deepEqual(readFileSync(sourcePath), before);
});

test("falla cuando falta una página esperada", (t) => {
  const root = createFixture(t);
  rmSync(join(root, "dist/reportar/index.html"));
  const result = run(root);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "release-check: FAIL\n- artefacto: falta dist/reportar/index.html\n",
  );
});

test("falla cuando falta la carpeta dist", (t) => {
  const root = createFixture(t);
  rmSync(join(root, "dist"), { recursive: true, force: true });
  const result = run(root);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "release-check: FAIL\n- artefacto: no se encontró la carpeta dist\n",
  );
});

test("falla cuando falta _headers", (t) => {
  const root = createFixture(t);
  rmSync(join(root, "dist/_headers"));
  const result = run(root);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "release-check: FAIL\n- artefacto: falta dist/_headers\n",
  );
});

test("falla si canonical no usa el origen de producción", (t) => {
  const root = createFixture(t);
  const pagePath = join(root, "dist/alertas/index.html");
  const original = readFileSync(pagePath, "utf8");
  writeFileSync(
    pagePath,
    original.replace(
      `<link rel="canonical" href="${ORIGIN}/alertas/">`,
      '<link rel="canonical" href="https://preview.brechasrd.pages.dev/alertas/">',
    ),
  );
  const result = run(root);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    [
      "release-check: FAIL",
      "- origen: dist/alertas/index.html: canonical debe ser https://brechasrd.com/alertas/ (encontrado https://preview.brechasrd.pages.dev/alertas/)",
      "",
    ].join("\n"),
  );
});

test("falla si robots apunta a otro origen", (t) => {
  const root = createFixture(t);
  writeFile(
    root,
    "dist/robots.txt",
    "User-agent: *\nAllow: /\nSitemap: https://preview.brechasrd.pages.dev/sitemap-index.xml\n",
  );
  const result = run(root);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    [
      "release-check: FAIL",
      "- robots: Sitemap debe ser https://brechasrd.com/sitemap-index.xml (encontrado https://preview.brechasrd.pages.dev/sitemap-index.xml)",
      "",
    ].join("\n"),
  );
});

test("falla si el sitemap omite una página o usa otro origen", (t) => {
  const root = createFixture(t);
  writeFile(
    root,
    "dist/sitemap-0.xml",
    sitemapUrls(["/", "/estadisticas/", "/metodologia/", "/privacidad/", "/aviso-legal/", "/reportar/"]).replace(
      `${ORIGIN}/estadisticas/`,
      "https://preview.brechasrd.pages.dev/estadisticas/",
    ),
  );
  const result = run(root);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    [
      "release-check: FAIL",
      "- sitemap: origen no canónico en dist/sitemap-0.xml: https://preview.brechasrd.pages.dev/estadisticas/",
      "- sitemap: falta URL esperada https://brechasrd.com/alertas/",
      "- sitemap: falta URL esperada https://brechasrd.com/estadisticas/",
      "",
    ].join("\n"),
  );
});

test("falla si una cabecera obligatoria no coincide", (t) => {
  const root = createFixture(t);
  writeFile(
    root,
    "dist/_headers",
    HEADERS.replace(
      "Strict-Transport-Security: max-age=31536000; includeSubDomains",
      "Strict-Transport-Security: max-age=31536000",
    ),
  );
  const result = run(root);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    [
      "release-check: FAIL",
      "- cabeceras: Strict-Transport-Security en /* debe ser max-age=31536000; includeSubDomains (encontrado max-age=31536000)",
      "",
    ].join("\n"),
  );
});

test("falla si la página de reportes contiene un formulario activo", (t) => {
  const root = createFixture(t);
  const pagePath = join(root, "dist/reportar/index.html");
  writeFileSync(
    pagePath,
    readFileSync(pagePath, "utf8").replace(
      "</body>",
      '<form action="/reportar"><textarea name="detalle"></textarea></form></body>',
    ),
  );
  const result = run(root);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "release-check: FAIL\n- reportar: dist/reportar/index.html contiene un formulario o campo de entrada activo\n",
  );
});

test("rechaza argumentos desconocidos con código 2", (t) => {
  const root = createFixture(t);
  const result = run(root, ["--desconocido"]);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "release-check: argumento inválido: --desconocido\nUsa --help para ver las opciones.\n",
  );
});
