import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const CLI = fileURLToPath(new URL("../scripts/phase3/cli.mjs", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));

function tempDir(t: { after: (fn: () => void) => void }, prefix = "brechasrd-phase3-"): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function privateDir(t: { after: (fn: () => void) => void }): string {
  const dir = tempDir(t);
  chmodSync(dir, 0o700);
  return dir;
}

function writeFixture(t: { after: (fn: () => void) => void }, value: unknown): string {
  const dir = tempDir(t, "brechasrd-phase3-fixture-");
  const file = join(dir, "input.json");
  writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value));
  return file;
}

function run(args: string[], options: { cwd?: string } = {}) {
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd: options.cwd ?? REPO_ROOT,
    encoding: "utf8",
  });
}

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
    summary: "SITUACION-SECRETA: correo falso para robar contraseñas en una clínica ficticia.",
    publishedAt: "2026-01-15",
    url: "https://sintetica.example/avisos/aviso-001",
    organization: "Clínica Ficticia Norte",
    ...overrides,
  };
}

function fixture(items: Record<string, unknown>[], sourceOverrides: Record<string, unknown> = {}) {
  return {
    schema: "brechasrd.phase3.synthetic.v1",
    source: source(sourceOverrides),
    items,
  };
}

function list(dbDir: string): Record<string, unknown>[] {
  const result = run(["list", "--dir", dbDir]);
  assert.equal(result.status, 0, result.stderr);
  if (result.stdout === "") return [];
  return result.stdout
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

test("muestra la ayuda en español con límites y sin tocar el estado", (t) => {
  const dir = privateDir(t);
  const result = run(["--help"]);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assert.equal(
    result.stdout,
    [
      "Uso: node scripts/phase3/cli.mjs <comando> [opciones]",
      "",
      "Motor privado de borradores de fase 3. Funciona sin red y solo acepta",
      "fixtures sintéticas con dominios reservados. No publica, no exporta al",
      "catálogo público y no consulta URLs.",
      "",
      "Comandos:",
      "  init --dir <ruta>                 Crea la base SQLite privada en un directorio 0700 existente",
      "  ingest --dir <ruta> --input <archivo>",
      "                                    Valida e inserta borradores de forma idempotente",
      "  list --dir <ruta>                 Lista borradores privados en JSONL",
      "  help                              Muestra esta ayuda",
      "",
      "Opciones:",
      "  --dir <ruta>      Directorio privado explícito, fuera del repositorio, con permisos 0700",
      "  --input <archivo> Fixture JSON con esquema brechasrd.phase3.synthetic.v1",
      "  --help            Muestra esta ayuda",
      "",
      "Códigos de salida: 0 = correcto; 1 = validación o estado privado rechazado; 2 = argumentos inválidos.",
      "Limitaciones: Node 24 usa node:sqlite (experimental); sin aprobación, sin fetch en vivo,",
      "sin exportación al catálogo público.",
      "",
    ].join("\n"),
  );
  assert.deepEqual(readdirSync(dir), []);
});

test("init exige directorio privado explícito 0700 y crea la base en modo 0600", (t) => {
  const dir = privateDir(t);
  const missingDir = run(["init"]);
  assert.equal(missingDir.status, 2);
  assert.equal(missingDir.stdout, "");
  assert.equal(
    missingDir.stderr,
    "phase3: falta --dir <ruta>\nUsa --help para ver las opciones.\n",
  );

  const init = run(["init", "--dir", dir]);
  assert.equal(init.status, 0);
  assert.equal(init.stdout, "phase3: base privada lista\n");
  assert.equal(init.stderr, "");

  const dbPath = join(dir, "drafts.sqlite");
  assert.equal(existsSync(dbPath), true);
  assert.equal(statSync(dbPath).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
  assert.deepEqual(list(dir), []);
});

test("rechaza directorios inseguros, symlinks y rutas dentro de un worktree o build", (t) => {
  const shared = tempDir(t);
  const okay = join(shared, "privado");
  mkdirSync(okay, { mode: 0o755 });
  chmodSync(okay, 0o755);
  const perms = run(["init", "--dir", okay]);
  assert.equal(perms.status, 1);
  assert.equal(perms.stdout, "");
  assert.equal(
    perms.stderr,
    "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n",
  );

  const realPrivate = join(shared, "real");
  mkdirSync(realPrivate);
  chmodSync(realPrivate, 0o700);
  const linkDir = join(shared, "enlace");
  symlinkSync(realPrivate, linkDir);
  const linkResult = run(["init", "--dir", linkDir]);
  assert.equal(linkResult.status, 1);
  assert.equal(linkResult.stdout, "");
  assert.equal(
    linkResult.stderr,
    "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n",
  );

  const repoFixture = tempDir(t, "brechasrd-phase3-repo-");
  mkdirSync(join(repoFixture, ".git"));
  const publicDir = join(repoFixture, "public");
  mkdirSync(publicDir);
  const insidePublic = join(publicDir, "privado");
  mkdirSync(insidePublic);
  chmodSync(insidePublic, 0o700);
  const inside = run(["init", "--dir", insidePublic], { cwd: repoFixture });
  assert.equal(inside.status, 1);
  assert.equal(inside.stdout, "");
  assert.equal(
    inside.stderr,
    "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n",
  );
  assert.deepEqual(readdirSync(insidePublic), []);
});

test("rechaza symlink o permisos amplios en la base existente", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const dbPath = join(dir, "drafts.sqlite");
  chmodSync(dbPath, 0o644);
  const wide = run(["list", "--dir", dir]);
  assert.equal(wide.status, 1);
  assert.equal(wide.stdout, "");
  assert.equal(
    wide.stderr,
    "phase3: base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)\n",
  );
  chmodSync(dbPath, 0o600);

  const otherDir = privateDir(t);
  symlinkSync(dbPath, join(otherDir, "drafts.sqlite"));
  const link = run(["init", "--dir", otherDir]);
  assert.equal(link.status, 1);
  assert.equal(link.stdout, "");
  assert.equal(
    link.stderr,
    "phase3: base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)\n",
  );
});

test("ingiere metadatos sintéticos con procedencia, detección y taxonomía deterministas sin guardar resumen", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const catalogBefore = readFileSync(join(REPO_ROOT, "src/data/incidents.json"), "utf8");
  const publicBefore = readdirSync(join(REPO_ROOT, "public")).sort();

  const input = writeFixture(
    t,
    fixture([
      item(),
      item({
        itemId: "aviso-002",
        title: "Comunicado general sin categoría",
        summary: "SITUACION-SECRETA-DOS: texto sin señales de incidente.",
        publishedAt: "2026-01-16",
        url: "https://sintetica.example/avisos/aviso-002",
        organization: undefined,
      }),
    ]),
  );
  const result = run(["ingest", "--dir", dir, "--input", input]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout,
    "phase3: ingestado recibidos=2 insertados=2 duplicados=0 pistas=0\n",
  );
  assert.equal(result.stderr, "");

  const rows = list(dir);
  assert.deepEqual(rows, [
    {
      sourceId: "sintetica-actualidad",
      sourceName: "Fuente Sintética de Prueba",
      itemId: "aviso-001",
      sourceUrl: "https://sintetica.example/avisos/aviso-001",
      publishedAt: "2026-01-15",
      title: "Phishing simulado contra clínica ficticia",
      organization: "Clínica Ficticia Norte",
      type: "Phishing",
      sector: "Salud",
      detected: true,
      status: "draft",
    },
    {
      sourceId: "sintetica-actualidad",
      sourceName: "Fuente Sintética de Prueba",
      itemId: "aviso-002",
      sourceUrl: "https://sintetica.example/avisos/aviso-002",
      publishedAt: "2026-01-16",
      title: "Comunicado general sin categoría",
      organization: null,
      type: "desconocido",
      sector: "desconocido",
      detected: false,
      status: "draft",
    },
  ]);

  const dbText = readFileSync(join(dir, "drafts.sqlite")).toString("utf8");
  assert.equal(dbText.includes("SITUACION-SECRETA"), false);
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
  assert.equal(
    readFileSync(join(REPO_ROOT, "src/data/incidents.json"), "utf8"),
    catalogBefore,
  );
  assert.deepEqual(readdirSync(join(REPO_ROOT, "public")).sort(), publicBefore);
});

test("rechaza el lote completo ante entradas inválidas sin mutar datos ni contadores", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const validInput = writeFixture(t, fixture([item()]));
  assert.equal(run(["ingest", "--dir", dir, "--input", validInput]).status, 0);
  const before = list(dir);

  const invalidInput = writeFixture(
    t,
    fixture([
      item({
        itemId: "aviso-003",
        title: "SEGUNDO-SECRETO",
        summary: "RESUMEN-SECRETO",
        url: "https://medio-real.com/noticia",
      }),
      item({
        itemId: "aviso-004",
        title: "OTRO-SECRETO",
        summary: "RESUMEN-SECRETO-DOS",
        publishedAt: "2026-02-30",
        url: "https://sintetica.example/avisos/aviso-004",
      }),
    ]),
  );
  const rejected = run(["ingest", "--dir", dir, "--input", invalidInput]);
  assert.equal(rejected.status, 1);
  assert.equal(rejected.stdout, "");
  assert.equal(
    rejected.stderr,
    "phase3: entrada rechazada: items[0].url: debe ser URL http(s) sin credenciales en dominio reservado; items[1].publishedAt: debe ser fecha YYYY-MM-DD válida\n",
  );
  for (const secret of ["SEGUNDO-SECRETO", "RESUMEN-SECRETO", "OTRO-SECRETO"]) {
    assert.equal(rejected.stderr.includes(secret), false);
  }
  assert.deepEqual(list(dir), before);
});

test("rechaza esquema, fuente sintética, campos desconocidos y JSON inválido sin filtrar contenido", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);

  const cases: Array<[unknown, string]> = [
    [
      { schema: "otro", source: source(), items: [item()] },
      "phase3: entrada rechazada: $.schema: debe ser brechasrd.phase3.synthetic.v1\n",
    ],
    [
      fixture([item()], { kind: "real" }),
      "phase3: entrada rechazada: $.source.kind: debe ser synthetic\n",
    ],
    [
      fixture([{ ...item(), extra: "SECRETO-EXTRA" }]),
      "phase3: entrada rechazada: items[0]: campo desconocido\n",
    ],
    [
      "{ esto no es json SEGRETO-JSON",
      "phase3: entrada rechazada: JSON inválido\n",
    ],
    [
      fixture([item({ summary: "   " })]),
      "phase3: entrada rechazada: items[0].summary: debe ser texto limpio no vacío\n",
    ],
  ];

  for (const [value, expected] of cases) {
    const file = writeFixture(t, value);
    const result = run(["ingest", "--dir", dir, "--input", file]);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, expected);
    assert.equal(result.stderr.includes("SECRETO"), false);
    assert.deepEqual(list(dir), []);
  }
});

test("repetir la ingesta en otro proceso es idempotente por source e itemId", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const input = writeFixture(t, fixture([item()]));

  const first = run(["ingest", "--dir", dir, "--input", input]);
  assert.equal(first.status, 0);
  assert.equal(
    first.stdout,
    "phase3: ingestado recibidos=1 insertados=1 duplicados=0 pistas=0\n",
  );

  const second = run(["ingest", "--dir", dir, "--input", input]);
  assert.equal(second.status, 0);
  assert.equal(second.stderr, "");
  assert.equal(
    second.stdout,
    "phase3: ingestado recibidos=1 insertados=0 duplicados=1 pistas=0\n",
  );
  assert.equal(list(dir).length, 1);

  const otherSource = writeFixture(t, fixture([item()], { id: "sintetica-otra" }));
  const third = run(["ingest", "--dir", dir, "--input", otherSource]);
  assert.equal(third.status, 0);
  assert.equal(
    third.stdout,
    "phase3: ingestado recibidos=1 insertados=1 duplicados=0 pistas=1\n",
  );
  assert.equal(list(dir).length, 2);
});

test("las coincidencias secundarias generan pistas sin fusionar borradores", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const first = writeFixture(t, fixture([item()]));
  assert.equal(run(["ingest", "--dir", dir, "--input", first]).status, 0);

  const near = writeFixture(
    t,
    fixture([
      item({
        itemId: "aviso-002",
        title: "  PHISHING simulado contra clínica ficticia ",
        url: "https://sintetica.example/otra-ruta/aviso-002",
      }),
    ]),
  );
  // El título con espacios alrededor se rechaza como metadato no limpio.
  const trimmed = run(["ingest", "--dir", dir, "--input", near]);
  assert.equal(trimmed.status, 1);
  assert.match(trimmed.stderr, /items\[0\]\.title/);
  assert.equal(list(dir).length, 1);

  const nearValid = writeFixture(
    t,
    fixture([
      item({
        itemId: "aviso-002",
        title: "PHISHING simulado contra clínica ficticia",
        url: "https://sintetica.example/otra-ruta/aviso-002",
      }),
    ]),
  );
  const hinted = run(["ingest", "--dir", dir, "--input", nearValid]);
  assert.equal(hinted.status, 0);
  assert.equal(
    hinted.stdout,
    "phase3: ingestado recibidos=1 insertados=1 duplicados=0 pistas=1\n",
  );
  assert.equal(list(dir).length, 2);

  const replay = run(["ingest", "--dir", dir, "--input", nearValid]);
  assert.equal(replay.status, 0);
  assert.equal(
    replay.stdout,
    "phase3: ingestado recibidos=1 insertados=0 duplicados=1 pistas=0\n",
  );
  assert.equal(list(dir).length, 2);
});

test("list y ingest fallan si la base no fue inicializada y no crean archivos", (t) => {
  const dir = privateDir(t);
  const emptyList = run(["list", "--dir", dir]);
  assert.equal(emptyList.status, 1);
  assert.equal(emptyList.stdout, "");
  assert.equal(emptyList.stderr, "phase3: base privada no inicializada\n");

  const input = writeFixture(t, fixture([item()]));
  const ingest = run(["ingest", "--dir", dir, "--input", input]);
  assert.equal(ingest.status, 1);
  assert.equal(ingest.stdout, "");
  assert.equal(ingest.stderr, "phase3: base privada no inicializada\n");
  assert.deepEqual(readdirSync(dir), []);
});

test("rechaza comandos no autorizados como publicar o exportar sin crear estado", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  for (const command of ["publish", "export", "catalog"]) {
    const result = run([command, "--dir", dir]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr,
      `phase3: comando inválido: ${command}\nUsa --help para ver las opciones.\n`,
    );
  }
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
  assert.equal(existsSync(join(REPO_ROOT, "src/data/incidents.json")), true);
});

test("rechaza destinos dentro de un worktree aunque el nombre empiece por ..", (t) => {
  const repoFixture = tempDir(t, "brechasrd-phase3-repo-");
  mkdirSync(join(repoFixture, ".git"));
  const sneaky = join(repoFixture, "..privada");
  mkdirSync(sneaky);
  chmodSync(sneaky, 0o700);
  const result = run(["init", "--dir", sneaky], { cwd: repoFixture });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n",
  );
  assert.equal(existsSync(join(sneaky, "drafts.sqlite")), false);
});

test("rechaza destinos en otro checkout Git con marcador .git archivo o directorio", (t) => {
  for (const marker of ["file", "dir"] as const) {
    const checkout = tempDir(t, "brechasrd-phase3-otro-git-");
    if (marker === "file") {
      writeFileSync(join(checkout, ".git"), "gitdir: /tmp/marcador-sintetico\n");
    } else {
      mkdirSync(join(checkout, ".git"));
    }
    const privatePath = join(checkout, "privado");
    mkdirSync(privatePath);
    chmodSync(privatePath, 0o700);
    const result = run(["init", "--dir", privatePath]);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr,
      "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n",
    );
    assert.deepEqual(readdirSync(privatePath), []);
  }
});

test("rechaza una base con más de un enlace antes de abrirla sin alterar su contenido", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const input = writeFixture(t, fixture([item()]));
  assert.equal(run(["ingest", "--dir", dir, "--input", input]).status, 0);
  const dbPath = join(dir, "drafts.sqlite");
  const before = readFileSync(dbPath);
  const linksDir = tempDir(t, "brechasrd-phase3-enlaces-");
  linkSync(dbPath, join(linksDir, "copia-dura.sqlite"));

  const listed = run(["list", "--dir", dir]);
  assert.equal(listed.status, 1);
  assert.equal(listed.stdout, "");
  assert.equal(
    listed.stderr,
    "phase3: base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)\n",
  );
  const reingested = run(["ingest", "--dir", dir, "--input", input]);
  assert.equal(reingested.status, 1);
  assert.equal(reingested.stdout, "");
  assert.equal(
    reingested.stderr,
    "phase3: base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)\n",
  );
  assert.deepEqual(readFileSync(dbPath), before);
});

test("list y ingest rechazan bases no inicializadas sin crear esquema ni escribir", (t) => {
  for (const command of ["list", "ingest"] as const) {
    const dir = privateDir(t);
    const dbPath = join(dir, "drafts.sqlite");
    writeFileSync(dbPath, "", { mode: 0o600 });
    chmodSync(dbPath, 0o600);
    const args =
      command === "ingest"
        ? ["ingest", "--dir", dir, "--input", writeFixture(t, fixture([item()]))]
        : ["list", "--dir", dir];
    const result = run(args);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "phase3: base privada no inicializada\n");
    assert.equal(statSync(dbPath).size, 0);
    assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
  }
});

test("list abre la base en solo lectura sin modificar el archivo", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const input = writeFixture(t, fixture([item()]));
  assert.equal(run(["ingest", "--dir", dir, "--input", input]).status, 0);
  const dbPath = join(dir, "drafts.sqlite");
  const before = readFileSync(dbPath);
  const result = run(["list", "--dir", dir]);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  assert.deepEqual(readFileSync(dbPath), before);
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
});

test("rechaza opciones CLI repetidas con código 2 sin mutar el estado", (t) => {
  const dirA = privateDir(t);
  const dirB = privateDir(t);
  const repeatedInit = run(["init", "--dir", dirA, "--dir", dirB]);
  assert.equal(repeatedInit.status, 2);
  assert.equal(repeatedInit.stdout, "");
  assert.equal(
    repeatedInit.stderr,
    "phase3: opción repetida: --dir\nUsa --help para ver las opciones.\n",
  );
  assert.deepEqual(readdirSync(dirA), []);
  assert.deepEqual(readdirSync(dirB), []);

  assert.equal(run(["init", "--dir", dirA]).status, 0);
  const inputA = writeFixture(t, fixture([item()]));
  const inputB = writeFixture(
    t,
    fixture([item({ itemId: "aviso-002", url: "https://sintetica.example/avisos/aviso-002" })]),
  );
  const repeatedIngest = run([
    "ingest",
    "--dir",
    dirA,
    "--input",
    inputA,
    "--input",
    inputB,
  ]);
  assert.equal(repeatedIngest.status, 2);
  assert.equal(repeatedIngest.stdout, "");
  assert.equal(
    repeatedIngest.stderr,
    "phase3: opción repetida: --input\nUsa --help para ver las opciones.\n",
  );
  assert.deepEqual(list(dirA), []);
});

test("rechaza controles crudos en URLs antes de parsearlas y conserva el estado", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const input = writeFixture(
    t,
    fixture([
      item({
        url: "https://sintetica.example/avisos/aviso\u0000-001",
      }),
    ]),
  );
  const result = run(["ingest", "--dir", dir, "--input", input]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "phase3: entrada rechazada: items[0].url: debe ser URL http(s) sin credenciales en dominio reservado\n",
  );
  assert.deepEqual(list(dir), []);
});
