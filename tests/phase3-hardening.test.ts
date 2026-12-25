import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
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
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const CLI = fileURLToPath(new URL("../scripts/phase3/cli.mjs", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const PRIVATE_STATE = pathToFileURL(
  fileURLToPath(new URL("../scripts/phase3/private-state.mjs", import.meta.url)),
).href;
const CONTENTION =
  "phase3: contención de escritura en la base privada: otro proceso mantiene la base ocupada; reintente cuando la escritura haya terminado\n";
const TEST_SNAPSHOT_NAME = "drafts.snapshot.test.sqlite";

function sha256(value: Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function seededSyntheticDb(t: { after: (fn: () => void) => void }): string {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const input = writeFixture(t, fixture([item()]));
  const ingested = run(["ingest", "--dir", dir, "--input", input]);
  assert.equal(ingested.status, 0, ingested.stderr);
  return dir;
}

function hasSyntheticWalHeader(filePath: string): boolean {
  let bytes: Buffer;
  try {
    bytes = readFileSync(filePath);
  } catch {
    return false;
  }
  if (
    bytes.length < 20 ||
    bytes.subarray(0, 16).toString("latin1") !== "SQLite format 3\u0000"
  ) {
    return false;
  }
  return bytes[18] === 2 || bytes[19] === 2;
}

function isSyntheticSnapshotValid(filePath: string): boolean {
  if (hasSyntheticWalHeader(filePath)) return false;
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    if (existsSync(`${filePath}${suffix}`)) return false;
  }
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(filePath, { readOnly: true });
    const integrity = (
      db.prepare("PRAGMA integrity_check").all() as Array<{ integrity_check: string }>
    ).map((row) => row.integrity_check);
    if (integrity.length !== 1 || integrity[0] !== "ok") return false;
    const schema = db
      .prepare("SELECT value FROM meta WHERE key = 'schema'")
      .get() as { value?: string } | undefined;
    if (schema?.value !== "phase3-drafts-v1") return false;
    const tables = (
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .all() as Array<{ name: string }>
    ).map((row) => row.name);
    return JSON.stringify(tables) === JSON.stringify(["drafts", "match_hints", "meta"]);
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

// Test-only experiment: synthetic directories/files are created exclusively by each test.
function testOnlySyntheticSnapshot(sourceDir: string, snapshotDir: string): void {
  const sourcePath = join(sourceDir, "drafts.sqlite");
  if (!isSyntheticSnapshotValid(sourcePath)) throw new Error("synthetic source invalid");
  const snapshotPath = join(snapshotDir, TEST_SNAPSHOT_NAME);
  if (existsSync(snapshotPath)) throw new Error("synthetic snapshot exists");
  const tempPath = join(
    snapshotDir,
    `.synthetic-snapshot-${process.pid}-${randomBytes(6).toString("hex")}.tmp`,
  );
  try {
    const db = new DatabaseSync(sourcePath, { readOnly: true });
    try {
      db.prepare("VACUUM INTO ?").run(tempPath);
    } finally {
      db.close();
    }
    chmodSync(tempPath, 0o600);
    if (!isSyntheticSnapshotValid(tempPath)) throw new Error("synthetic snapshot invalid");
    linkSync(tempPath, snapshotPath);
  } finally {
    if (existsSync(tempPath)) unlinkSync(tempPath);
  }
}

function testOnlySyntheticRestore(snapshotDir: string, targetDir: string): void {
  const snapshotPath = join(snapshotDir, TEST_SNAPSHOT_NAME);
  let snapshotStat;
  try {
    snapshotStat = lstatSync(snapshotPath);
  } catch {
    throw new Error("synthetic snapshot missing");
  }
  if (
    snapshotStat.isSymbolicLink() ||
    !snapshotStat.isFile() ||
    snapshotStat.nlink !== 1 ||
    (snapshotStat.mode & 0o777) !== 0o600 ||
    !isSyntheticSnapshotValid(snapshotPath)
  ) {
    throw new Error("synthetic snapshot invalid");
  }
  const targetPath = join(targetDir, "drafts.sqlite");
  for (const candidate of [
    targetPath,
    `${targetPath}-wal`,
    `${targetPath}-shm`,
    `${targetPath}-journal`,
  ]) {
    if (existsSync(candidate)) throw new Error("synthetic target exists");
  }
  const tempPath = join(
    targetDir,
    `.synthetic-restore-${process.pid}-${randomBytes(6).toString("hex")}.tmp`,
  );
  try {
    copyFileSync(snapshotPath, tempPath);
    chmodSync(tempPath, 0o600);
    if (!isSyntheticSnapshotValid(tempPath)) throw new Error("synthetic restored copy invalid");
    linkSync(tempPath, targetPath);
  } finally {
    if (existsSync(tempPath)) unlinkSync(tempPath);
  }
}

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
    summary: "Texto sintético para clasificar un incidente de prueba.",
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

function indexNames(dbPath: string): string[] {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return (
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name",
        )
        .all() as Array<{ name: string }>
    ).map((row) => row.name);
  } finally {
    db.close();
  }
}

function legacySchema(dbPath: string) {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE drafts (
        source_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        source_name TEXT NOT NULL,
        source_url TEXT NOT NULL,
        title TEXT NOT NULL,
        organization TEXT,
        published_at TEXT NOT NULL,
        incident_type TEXT NOT NULL,
        sector TEXT NOT NULL,
        detected INTEGER NOT NULL CHECK (detected IN (0, 1)),
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
        PRIMARY KEY (source_id, item_id)
      );
      CREATE TABLE match_hints (
        source_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        hint_source_id TEXT NOT NULL,
        hint_item_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        PRIMARY KEY (source_id, item_id, hint_source_id, hint_item_id, reason),
        FOREIGN KEY (source_id, item_id) REFERENCES drafts(source_id, item_id),
        FOREIGN KEY (hint_source_id, hint_item_id) REFERENCES drafts(source_id, item_id)
      );
      INSERT INTO meta (key, value) VALUES ('schema', 'phase3-drafts-v1');
    `);
  } finally {
    db.close();
  }
}

function startLockHolder(
  dbPath: string,
  releaseMs: number | null,
  lockMode = "IMMEDIATE",
) {
  const script = `
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(process.argv[1], { timeout: 1000 });
    db.exec("BEGIN " + process.argv[3]);
    process.stdout.write("locked\\n");
    const ms = Number(process.argv[2]);
    if (ms < 0) {
      setInterval(() => {}, 1000);
    } else {
      setTimeout(() => {
        db.exec("COMMIT");
        db.close();
        process.exit(0);
      }, ms);
    }
    process.on("SIGTERM", () => {
      try { db.exec("ROLLBACK"); } catch {}
      db.close();
      process.exit(0);
    });
  `;
  return spawn(
    process.execPath,
    ["-e", script, dbPath, String(releaseMs ?? -1), lockMode],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
}

function waitForLocked(child: ReturnType<typeof spawn>): Promise<void> {
  return new Promise((resolve, reject) => {
    let text = "";
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      text += chunk;
      if (text.includes("locked\n")) resolve();
    });
    child.once("error", reject);
    child.once("exit", (code) => {
      if (!text.includes("locked\n")) reject(new Error(`lock holder exited ${code}`));
    });
  });
}

test("init crea índices de deduplicación y actualiza una base v1 existente conservando sus datos", (t) => {
  const dir = privateDir(t);
  const dbPath = join(dir, "drafts.sqlite");
  legacySchema(dbPath);
  const db = new DatabaseSync(dbPath);
  db.prepare(`
    INSERT INTO drafts (
      source_id, item_id, source_name, source_url, title, organization,
      published_at, incident_type, sector, detected, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'draft')
  `).run(
    "sintetica-actualidad",
    "aviso-001",
    "Fuente Sintética de Prueba",
    "https://sintetica.example/avisos/aviso-001",
    "Phishing simulado",
    null,
    "2026-01-15",
    "Phishing",
    "Salud",
  );
  db.close();
  chmodSync(dbPath, 0o600);

  const upgraded = run(["init", "--dir", dir]);
  assert.equal(upgraded.status, 0, upgraded.stderr);
  assert.equal(upgraded.stdout, "phase3: base privada lista\n");
  assert.equal(upgraded.stderr, "");
  assert.deepEqual(indexNames(dbPath), [
    "idx_drafts_published_at",
    "idx_drafts_source_url",
  ]);
  assert.equal(list(dir).length, 1);

  const repeated = run(["init", "--dir", dir]);
  assert.equal(repeated.status, 0);
  assert.equal(repeated.stdout, "phase3: base privada lista\n");
  assert.equal(repeated.stderr, "");
});

test("init rechaza una base existente incompatible sin modificar un solo byte", (t) => {
  const dir = privateDir(t);
  const dbPath = join(dir, "drafts.sqlite");
  const userDb = new DatabaseSync(dbPath);
  userDb.exec("CREATE TABLE user_data (id INTEGER PRIMARY KEY, secret TEXT)");
  userDb.prepare("INSERT INTO user_data (secret) VALUES ('dato-de-usuario')").run();
  userDb.close();
  chmodSync(dbPath, 0o600);
  const before = readFileSync(dbPath);

  const result = run(["init", "--dir", dir]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "phase3: base privada incompatible (se requiere esquema phase3-drafts-v1 válido)\n",
  );
  assert.deepEqual(readFileSync(dbPath), before);
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);

  const garbageDir = privateDir(t);
  const garbagePath = join(garbageDir, "drafts.sqlite");
  writeFileSync(garbagePath, "no es una base sqlite\n", { mode: 0o600 });
  chmodSync(garbagePath, 0o600);
  const garbageBefore = readFileSync(garbagePath);
  const garbage = run(["init", "--dir", garbageDir]);
  assert.equal(garbage.status, 1);
  assert.equal(garbage.stdout, "");
  assert.equal(
    garbage.stderr,
    "phase3: base privada incompatible (se requiere esquema phase3-drafts-v1 válido)\n",
  );
  assert.deepEqual(readFileSync(garbagePath), garbageBefore);
  assert.deepEqual(readdirSync(garbageDir), ["drafts.sqlite"]);
});

test("las consultas de deduplicación usan índices y procesan lotes grandes con pistas ordenadas", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const dbPath = join(dir, "drafts.sqlite");
  assert.deepEqual(indexNames(dbPath), [
    "idx_drafts_published_at",
    "idx_drafts_source_url",
  ]);

  const items = Array.from({ length: 220 }, (_, index) => {
    const id = `aviso-${String(index).padStart(3, "0")}`;
    return item({
      itemId: id,
      title: `Phishing simulado numero ${index}`,
      publishedAt: `2026-01-${String((index % 28) + 1).padStart(2, "0")}`,
      url: `https://sintetica.example/avisos/${id}`,
    });
  });
  const base = writeFixture(t, fixture(items));
  const first = run(["ingest", "--dir", dir, "--input", base]);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(
    first.stdout,
    "phase3: ingestado recibidos=220 insertados=220 duplicados=0 pistas=0\n",
  );

  const replay = run(["ingest", "--dir", dir, "--input", base]);
  assert.equal(replay.status, 0, replay.stderr);
  assert.equal(
    replay.stdout,
    "phase3: ingestado recibidos=220 insertados=0 duplicados=220 pistas=0\n",
  );

  const matching = writeFixture(
    t,
    fixture(
      [
        item({
          itemId: "aviso-zzz",
          title: "Phishing simulado numero 5",
          publishedAt: "2026-01-06",
          url: "https://sintetica.example/avisos/nuevo-zzz",
        }),
        item({
          itemId: "aviso-aaa",
          title: "Otro titular",
          publishedAt: "2026-02-01",
          url: "https://sintetica.example/avisos/aviso-005",
        }),
      ],
      { id: "sintetica-otra" },
    ),
  );
  const hinted = run(["ingest", "--dir", dir, "--input", matching]);
  assert.equal(hinted.status, 0, hinted.stderr);
  assert.equal(
    hinted.stdout,
    "phase3: ingestado recibidos=2 insertados=2 duplicados=0 pistas=2\n",
  );

  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const urlPlan = db
      .prepare("EXPLAIN QUERY PLAN SELECT source_id FROM drafts WHERE source_url = ?")
      .all("https://sintetica.example/avisos/aviso-001") as Array<{ detail: string }>;
    const datePlan = db
      .prepare("EXPLAIN QUERY PLAN SELECT source_id FROM drafts WHERE published_at = ?")
      .all("2026-01-06") as Array<{ detail: string }>;
    assert.match(urlPlan.map((r) => r.detail).join(" "), /idx_drafts_source_url/);
    assert.match(datePlan.map((r) => r.detail).join(" "), /idx_drafts_published_at/);

    const hints = db
      .prepare("SELECT hint_source_id, hint_item_id FROM match_hints ORDER BY rowid ASC")
      .all() as Array<{ hint_source_id: string; hint_item_id: string }>;
    assert.deepEqual(
      hints.map((row) => `${row.hint_source_id}/${row.hint_item_id}`),
      [
        "sintetica-actualidad/aviso-005",
        "sintetica-actualidad/aviso-005",
      ],
    );
  } finally {
    db.close();
  }
  assert.equal(list(dir).length, 222);
});

test("el orden de las pistas es determinista por fuente e itemId", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const base = {
    title: "Phishing simulado repetido",
    publishedAt: "2026-03-01",
  };
  const seedZ = writeFixture(
    t,
    fixture([
      item({
        ...base,
        itemId: "z-001",
        url: "https://sintetica.example/avisos/z-001",
      }),
    ], { id: "sintetica-z" }),
  );
  assert.equal(run(["ingest", "--dir", dir, "--input", seedZ]).status, 0);
  const seedA = writeFixture(
    t,
    fixture([
      item({
        ...base,
        itemId: "a-001",
        url: "https://sintetica.example/avisos/a-001",
      }),
    ], { id: "sintetica-a" }),
  );
  assert.equal(run(["ingest", "--dir", dir, "--input", seedA]).status, 0);
  const third = writeFixture(
    t,
    fixture([
      item({
        ...base,
        itemId: "m-001",
        url: "https://sintetica.example/avisos/m-001",
      }),
    ], { id: "sintetica-m" }),
  );
  const result = run(["ingest", "--dir", dir, "--input", third]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout,
    "phase3: ingestado recibidos=1 insertados=1 duplicados=0 pistas=2\n",
  );
  const db = new DatabaseSync(join(dir, "drafts.sqlite"), { readOnly: true });
  try {
    const hints = db
      .prepare(
        "SELECT hint_source_id, hint_item_id FROM match_hints WHERE source_id = 'sintetica-m' AND item_id = 'm-001' ORDER BY rowid ASC",
      )
      .all() as Array<{ hint_source_id: string; hint_item_id: string }>;
    assert.deepEqual(
      hints.map((row) => `${row.hint_source_id}/${row.hint_item_id}`),
      ["sintetica-a/a-001", "sintetica-z/z-001"],
    );
  } finally {
    db.close();
  }
});

test("varios procesos concurrentes ingieren sin perder filas ni duplicar borradores", async (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const items = Array.from({ length: 40 }, (_, index) => {
    const id = `aviso-${String(index).padStart(3, "0")}`;
    return item({
      itemId: id,
      url: `https://sintetica.example/avisos/${id}`,
      publishedAt: `2026-01-${String((index % 28) + 1).padStart(2, "0")}`,
    });
  });
  const input = writeFixture(t, fixture(items));

  const children = Array.from({ length: 4 }, () =>
    spawn(process.execPath, [CLI, "ingest", "--dir", dir, "--input", input], {
      cwd: REPO_ROOT,
    }),
  );
  const results = await Promise.all(
    children.map(
      (child) =>
        new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
          let stdout = "";
          let stderr = "";
          child.stdout?.setEncoding("utf8");
          child.stderr?.setEncoding("utf8");
          child.stdout?.on("data", (chunk: string) => (stdout += chunk));
          child.stderr?.on("data", (chunk: string) => (stderr += chunk));
          child.once("error", reject);
          child.once("exit", (code) => resolve({ code, stdout, stderr }));
        }),
    ),
  );
  for (const result of results) {
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.match(result.stdout, /^phase3: ingestado recibidos=40 /);
  }
  assert.equal(list(dir).length, 40);
});

test("una escritura espera de forma acotada y falla con diagnóstico saneado sin mutar la base", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const dbPath = join(dir, "drafts.sqlite");
  const input = writeFixture(t, fixture([item()]));
  const before = list(dir);
  const child = startLockHolder(dbPath, null);
  t.after(() => child.kill("SIGTERM"));

  return waitForLocked(child).then(() => {
    const result = run(["ingest", "--dir", dir, "--input", input], {});
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, CONTENTION);
    assert.equal(result.stderr.includes("sintetica"), false);
    child.kill("SIGTERM");
    return new Promise<void>((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", () => resolve());
    }).then(() => {
      assert.deepEqual(list(dir), before);
    });
  });
});

test("una escritura bloqueada brevemente espera y completa la ingesta cuando se libera el bloqueo", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const dbPath = join(dir, "drafts.sqlite");
  const input = writeFixture(t, fixture([item()]));
  const child = startLockHolder(dbPath, 150);
  t.after(() => child.kill("SIGTERM"));

  return waitForLocked(child).then(() => {
    const result = run(["ingest", "--dir", dir, "--input", input], {});
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      result.stdout,
      "phase3: ingestado recibidos=1 insertados=1 duplicados=0 pistas=0\n",
    );
    assert.equal(result.stderr, "");
    assert.equal(list(dir).length, 1);
  });
});

test("permite estado fuera de un cwd no-Git y rechaza ese cwd como frontera protegida", (t) => {
  const arbitraryCwd = tempDir(t, "brechasrd-phase3-cwd-");
  chmodSync(arbitraryCwd, 0o755);
  const outsideState = privateDir(t);
  const allowed = run(["init", "--dir", outsideState], { cwd: arbitraryCwd });
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.equal(allowed.stdout, "phase3: base privada lista\n");
  assert.equal(allowed.stderr, "");
  assert.equal(existsSync(join(outsideState, "drafts.sqlite")), true);

  const insideCwd = join(arbitraryCwd, "privado");
  mkdirSync(insideCwd);
  chmodSync(insideCwd, 0o700);
  const denied = run(["init", "--dir", insideCwd], { cwd: arbitraryCwd });
  assert.equal(denied.status, 1);
  assert.equal(denied.stdout, "");
  assert.equal(
    denied.stderr,
    "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n",
  );
  assert.deepEqual(readdirSync(insideCwd), []);

  const repoFixture = tempDir(t, "brechasrd-phase3-repo-");
  mkdirSync(join(repoFixture, ".git"));
  const buildDir = join(repoFixture, "public", "privado");
  mkdirSync(join(repoFixture, "public"));
  mkdirSync(buildDir);
  chmodSync(buildDir, 0o700);
  const inRepo = run(["init", "--dir", buildDir], { cwd: repoFixture });
  assert.equal(inRepo.status, 1);
  assert.equal(inRepo.stdout, "");
  assert.equal(
    inRepo.stderr,
    "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n",
  );
  assert.deepEqual(readdirSync(buildDir), []);

  const linkedWorktree = tempDir(t, "brechasrd-phase3-worktree-");
  writeFileSync(join(linkedWorktree, ".git"), "gitdir: /tmp/marcador-sintetico\n");
  const linkedPrivate = join(linkedWorktree, "privado");
  mkdirSync(linkedPrivate);
  chmodSync(linkedPrivate, 0o700);
  const inWorktree = run(["init", "--dir", linkedPrivate], { cwd: arbitraryCwd });
  assert.equal(inWorktree.status, 1);
  assert.equal(inWorktree.stdout, "");
  assert.equal(
    inWorktree.stderr,
    "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n",
  );
  assert.deepEqual(readdirSync(linkedPrivate), []);

});

test("rechaza incondicionalmente el estado bajo el home, sin excepción para .brechasrd-phase3", (t) => {
  const fakeHome = tempDir(t, "brechasrd-phase3-home-");
  chmodSync(fakeHome, 0o700);
  const dedicated = join(fakeHome, ".brechasrd-phase3");
  const other = join(fakeHome, "privado");
  for (const dir of [dedicated, other]) {
    mkdirSync(dir);
    chmodSync(dir, 0o700);
  }
  const dirError = "directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)";
  for (const dir of [dedicated, other]) {
    const result = run(["init", "--dir", dir], { cwd: fakeHome });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, `phase3: ${dirError}\n`);
    assert.deepEqual(readdirSync(dir), []);
  }
  const viaEnv = spawnSync(process.execPath, [CLI, "init", "--dir", dedicated], {
    cwd: fakeHome,
    env: { ...process.env, HOME: fakeHome },
    encoding: "utf8",
  });
  assert.equal(viaEnv.status, 1);
  assert.equal(viaEnv.stdout, "");
  assert.equal(viaEnv.stderr, `phase3: ${dirError}\n`);
  assert.deepEqual(readdirSync(dedicated), []);

  const moduleUrl = pathToFileURL(
    fileURLToPath(new URL("../scripts/phase3/private-state.mjs", import.meta.url)),
  ).href;
  const script = `import { validatePrivateDir } from ${JSON.stringify(moduleUrl)};
    try { process.stdout.write(validatePrivateDir(process.argv[1], { homeDir: process.argv[2] })); }
    catch (error) { process.stderr.write(error.message); process.exitCode = 1; }`;
  const direct = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", script, dedicated, fakeHome],
    { cwd: fakeHome, encoding: "utf8" },
  );
  assert.equal(direct.status, 1);
  assert.equal(direct.stdout, "");
  assert.equal(direct.stderr, dirError);
  assert.deepEqual(readdirSync(dedicated), []);
});
test("un symlink en la ruta privada se rechaza sin tocar el destino", (t) => {
  const shared = tempDir(t);
  const realPrivate = join(shared, "real");
  mkdirSync(realPrivate);
  chmodSync(realPrivate, 0o700);
  const link = join(shared, "enlace");
  symlinkSync(realPrivate, link);
  const result = run(["init", "--dir", link]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n",
  );
  assert.deepEqual(readdirSync(realPrivate), []);
  assert.equal(statSync(realPrivate).mode & 0o777, 0o700);
});

test("rechaza un directorio privado exportado dentro de un dist de Astro fuera de Git", (t) => {
  const exported = tempDir(t, "brechasrd-phase3-astro-dist-");
  mkdirSync(join(exported, "_astro"));
  writeFileSync(join(exported, "index.html"), "<!doctype html><html></html>");
  const privateInDist = join(exported, "privado");
  mkdirSync(privateInDist);
  chmodSync(privateInDist, 0o700);
  const otherCwd = tempDir(t, "brechasrd-phase3-cwd-");
  const result = run(["init", "--dir", privateInDist], { cwd: otherCwd });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n",
  );
  assert.deepEqual(readdirSync(privateInDist), []);
});

test("rechaza una base WAL sin crear archivos auxiliares ni modificar bytes", (t) => {
  const dir = privateDir(t);
  const dbPath = join(dir, "drafts.sqlite");
  const userDb = new DatabaseSync(dbPath);
  userDb.exec("PRAGMA journal_mode = WAL");
  userDb.exec("CREATE TABLE user_data (id INTEGER PRIMARY KEY, secret TEXT)");
  userDb.prepare("INSERT INTO user_data (secret) VALUES ('dato-de-usuario')").run();
  userDb.close();
  chmodSync(dbPath, 0o600);
  const filesBefore = readdirSync(dir);
  const bytesBefore = readFileSync(dbPath);

  const init = run(["init", "--dir", dir]);
  assert.equal(init.status, 1);
  assert.equal(init.stdout, "");
  assert.equal(
    init.stderr,
    "phase3: base privada incompatible (se requiere esquema phase3-drafts-v1 válido)\n",
  );
  assert.deepEqual(readdirSync(dir), filesBefore);
  assert.deepEqual(readFileSync(dbPath), bytesBefore);

  for (const command of ["list", "ingest"] as const) {
    const args =
      command === "ingest"
        ? ["ingest", "--dir", dir, "--input", writeFixture(t, fixture([item()]))]
        : ["list", "--dir", dir];
    const result = run(args);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "phase3: base privada no inicializada\n");
    assert.deepEqual(readdirSync(dir), filesBefore);
    assert.deepEqual(readFileSync(dbPath), bytesBefore);
  }
});

test("init rechaza un índice esperado con columna incorrecta sin modificar la base", (t) => {
  const dir = privateDir(t);
  const dbPath = join(dir, "drafts.sqlite");
  legacySchema(dbPath);
  const db = new DatabaseSync(dbPath);
  db.exec("CREATE INDEX idx_drafts_source_url ON drafts (title)");
  db.close();
  chmodSync(dbPath, 0o600);
  const bytesBefore = readFileSync(dbPath);

  const result = run(["init", "--dir", dir]);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(
    result.stderr,
    "phase3: base privada incompatible (se requiere esquema phase3-drafts-v1 válido)\n",
  );
  assert.deepEqual(readFileSync(dbPath), bytesBefore);
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
});

test("list informa contención acotada si la base tiene un bloqueo exclusivo", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const dbPath = join(dir, "drafts.sqlite");
  const child = startLockHolder(dbPath, null, "EXCLUSIVE");
  t.after(() => child.kill("SIGTERM"));

  return waitForLocked(child).then(() => {
    const result = run(["list", "--dir", dir]);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, CONTENTION);
    child.kill("SIGTERM");
    return new Promise<void>((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", () => resolve());
    }).then(() => {
      const listed = run(["list", "--dir", dir]);
      assert.equal(listed.status, 0, listed.stderr);
      assert.equal(listed.stdout, "");
    });
  });
});

test("no expone API pública de snapshot/restore ni acepta comandos CLI de estado real", async (t) => {
  const privateState = (await import(PRIVATE_STATE)) as Record<string, unknown>;
  assert.deepEqual(Object.keys(privateState).sort(), [
    "CONTENTION_MESSAGE",
    "Phase3Error",
    "initializePrivateDb",
    "validatePrivateDir",
    "withPrivateDb",
  ]);
  for (const command of ["snapshot", "restore", "backup"]) {
    const dir = privateDir(t);
    const result = run([command, "--dir", dir]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr,
      `phase3: comando inválido: ${command}\nUsa --help para ver las opciones.\n`,
    );
    assert.deepEqual(readdirSync(dir), []);
  }
});

test("experimento sintético aislado de snapshot y restore preserva filas, fuente y protecciones sin datos públicos", (t) => {
  const sourceDir = seededSyntheticDb(t);
  const snapshotDir = privateDir(t);
  const targetDir = privateDir(t);
  const sourcePath = join(sourceDir, "drafts.sqlite");
  const sourceHash = sha256(readFileSync(sourcePath));
  const rowsBefore = list(sourceDir);
  const catalogBefore = sha256(readFileSync(join(REPO_ROOT, "src/data/incidents.json")));
  const publicBefore = readdirSync(join(REPO_ROOT, "public")).sort();

  testOnlySyntheticSnapshot(sourceDir, snapshotDir);
  const snapshotPath = join(snapshotDir, TEST_SNAPSHOT_NAME);
  const snapshotHash = sha256(readFileSync(snapshotPath));
  assert.equal(statSync(snapshotPath).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(snapshotDir), [TEST_SNAPSHOT_NAME]);
  assert.equal(sha256(readFileSync(sourcePath)), sourceHash);
  assert.deepEqual(readdirSync(sourceDir), ["drafts.sqlite"]);
  const snapshotHeader = readFileSync(snapshotPath);
  assert.equal(snapshotHeader.subarray(0, 16).toString("latin1"), "SQLite format 3\u0000");
  assert.equal(snapshotHeader[18], 1);
  assert.equal(snapshotHeader[19], 1);

  const snapshotDb = new DatabaseSync(snapshotPath, { readOnly: true });
  try {
    assert.deepEqual(
      (snapshotDb.prepare("PRAGMA integrity_check").all() as Array<{ integrity_check: string }>).map(
        (row) => row.integrity_check,
      ),
      ["ok"],
    );
    const draftCount = (
      snapshotDb.prepare("SELECT COUNT(*) AS count FROM drafts").get() as { count: number }
    ).count;
    assert.equal(draftCount, rowsBefore.length);
  } finally {
    snapshotDb.close();
  }

  testOnlySyntheticRestore(snapshotDir, targetDir);
  const targetPath = join(targetDir, "drafts.sqlite");
  assert.deepEqual(readdirSync(targetDir), ["drafts.sqlite"]);
  assert.equal(statSync(targetPath).mode & 0o777, 0o600);
  assert.equal(sha256(readFileSync(targetPath)), snapshotHash);
  assert.equal(sha256(readFileSync(snapshotPath)), snapshotHash);
  assert.deepEqual(list(targetDir), rowsBefore);
  assert.equal(sha256(readFileSync(join(REPO_ROOT, "src/data/incidents.json"))), catalogBefore);
  assert.deepEqual(readdirSync(join(REPO_ROOT, "public")).sort(), publicBefore);
});

test("experimento sintético de snapshot rechaza WAL, bases ajenas o corruptas y sobrescritura sin dejar parciales", (t) => {
  const walSource = privateDir(t);
  const walPath = join(walSource, "drafts.sqlite");
  const walDb = new DatabaseSync(walPath);
  walDb.exec("PRAGMA journal_mode = WAL");
  walDb.exec("CREATE TABLE user_data (id INTEGER PRIMARY KEY, secret TEXT)");
  walDb.prepare("INSERT INTO user_data (secret) VALUES ('dato-de-usuario')").run();
  walDb.close();
  chmodSync(walPath, 0o600);
  const walFiles = readdirSync(walSource);
  const walHash = sha256(readFileSync(walPath));
  const walSnapshotDir = privateDir(t);
  assert.throws(() => testOnlySyntheticSnapshot(walSource, walSnapshotDir), /synthetic source invalid/);
  assert.equal(sha256(readFileSync(walPath)), walHash);
  assert.deepEqual(readdirSync(walSource), walFiles);
  assert.deepEqual(readdirSync(walSnapshotDir), []);

  for (const mode of ["foreign", "corrupt"] as const) {
    const source = privateDir(t);
    const sourcePath = join(source, "drafts.sqlite");
    if (mode === "foreign") {
      const db = new DatabaseSync(sourcePath);
      db.exec("CREATE TABLE user_data (id INTEGER PRIMARY KEY, secret TEXT)");
      db.prepare("INSERT INTO user_data (secret) VALUES ('dato-de-usuario')").run();
      db.close();
    } else {
      writeFileSync(sourcePath, "no es una base sqlite\n", { mode: 0o600 });
    }
    chmodSync(sourcePath, 0o600);
    const sourceHash = sha256(readFileSync(sourcePath));
    const snapshotDir = privateDir(t);
    assert.throws(() => testOnlySyntheticSnapshot(source, snapshotDir), /synthetic source invalid/);
    assert.equal(sha256(readFileSync(sourcePath)), sourceHash);
    assert.deepEqual(readdirSync(source), ["drafts.sqlite"]);
    assert.deepEqual(readdirSync(snapshotDir), []);
  }

  const sourceDir = seededSyntheticDb(t);
  const sourceHash = sha256(readFileSync(join(sourceDir, "drafts.sqlite")));
  const existingSnapshotDir = privateDir(t);
  const existingPath = join(existingSnapshotDir, TEST_SNAPSHOT_NAME);
  writeFileSync(existingPath, "instantanea existente\n", { mode: 0o600 });
  chmodSync(existingPath, 0o600);
  const existingHash = sha256(readFileSync(existingPath));
  assert.throws(() => testOnlySyntheticSnapshot(sourceDir, existingSnapshotDir), /synthetic snapshot exists/);
  assert.equal(sha256(readFileSync(existingPath)), existingHash);
  assert.equal(sha256(readFileSync(join(sourceDir, "drafts.sqlite"))), sourceHash);
  assert.deepEqual(readdirSync(existingSnapshotDir), [TEST_SNAPSHOT_NAME]);
});

test("experimento sintético de restore rechaza instantáneas WAL, ajenas, corruptas o inseguras y sobrescritura sin tocar origen ni destino", (t) => {
  const validSnapshotDir = privateDir(t);
  const seedSource = seededSyntheticDb(t);
  testOnlySyntheticSnapshot(seedSource, validSnapshotDir);
  const validSnapshotPath = join(validSnapshotDir, TEST_SNAPSHOT_NAME);
  const validHash = sha256(readFileSync(validSnapshotPath));

  const invalidCases: Array<(snapshotPath: string) => void> = [
    (path) => writeFileSync(path, "no es una base sqlite\n", { mode: 0o600 }),
    (path) => {
      const db = new DatabaseSync(path);
      db.exec("CREATE TABLE user_data (id INTEGER PRIMARY KEY, secret TEXT)");
      db.prepare("INSERT INTO user_data (secret) VALUES ('dato-de-usuario')").run();
      db.close();
    },
    (path) => {
      const db = new DatabaseSync(path);
      db.exec("PRAGMA journal_mode = WAL");
      db.exec("CREATE TABLE user_data (id INTEGER PRIMARY KEY, secret TEXT)");
      db.close();
    },
    (path) => {
      copyFileSync(validSnapshotPath, path);
      const bytes = readFileSync(path);
      bytes.fill(0, Math.min(bytes.length - 1, 100));
      writeFileSync(path, bytes, { mode: 0o600 });
    },
  ];
  for (const makeInvalid of invalidCases) {
    const snapshotDir = privateDir(t);
    const snapshotPath = join(snapshotDir, TEST_SNAPSHOT_NAME);
    makeInvalid(snapshotPath);
    chmodSync(snapshotPath, 0o600);
    const snapshotHash = sha256(readFileSync(snapshotPath));
    const targetDir = privateDir(t);
    assert.throws(() => testOnlySyntheticRestore(snapshotDir, targetDir), /synthetic snapshot invalid/);
    assert.equal(sha256(readFileSync(snapshotPath)), snapshotHash);
    assert.deepEqual(readdirSync(snapshotDir), [TEST_SNAPSHOT_NAME]);
    assert.deepEqual(readdirSync(targetDir), []);
  }

  const wideDir = privateDir(t);
  const widePath = join(wideDir, TEST_SNAPSHOT_NAME);
  copyFileSync(validSnapshotPath, widePath);
  chmodSync(widePath, 0o644);
  const wideHash = sha256(readFileSync(widePath));
  const wideTarget = privateDir(t);
  assert.throws(() => testOnlySyntheticRestore(wideDir, wideTarget), /synthetic snapshot invalid/);
  assert.equal(sha256(readFileSync(widePath)), wideHash);
  assert.deepEqual(readdirSync(wideTarget), []);

  const linkedDir = privateDir(t);
  symlinkSync(validSnapshotPath, join(linkedDir, TEST_SNAPSHOT_NAME));
  const linkedTarget = privateDir(t);
  assert.throws(() => testOnlySyntheticRestore(linkedDir, linkedTarget), /synthetic snapshot invalid/);
  assert.equal(sha256(readFileSync(validSnapshotPath)), validHash);
  assert.deepEqual(readdirSync(linkedTarget), []);

  const hardlinkBaseDir = privateDir(t);
  const hardlinkBasePath = join(hardlinkBaseDir, "base.sqlite");
  copyFileSync(validSnapshotPath, hardlinkBasePath);
  chmodSync(hardlinkBasePath, 0o600);
  const hardlinkDir = privateDir(t);
  linkSync(hardlinkBasePath, join(hardlinkDir, TEST_SNAPSHOT_NAME));
  const hardlinkTarget = privateDir(t);
  assert.throws(() => testOnlySyntheticRestore(hardlinkDir, hardlinkTarget), /synthetic snapshot invalid/);
  assert.deepEqual(readdirSync(hardlinkTarget), []);

  const existingTarget = seededSyntheticDb(t);
  const existingTargetPath = join(existingTarget, "drafts.sqlite");
  const existingTargetHash = sha256(readFileSync(existingTargetPath));
  assert.throws(() => testOnlySyntheticRestore(validSnapshotDir, existingTarget), /synthetic target exists/);
  assert.equal(sha256(readFileSync(existingTargetPath)), existingTargetHash);
  assert.equal(sha256(readFileSync(validSnapshotPath)), validHash);
  assert.deepEqual(readdirSync(existingTarget), ["drafts.sqlite"]);

  const sidecarTarget = privateDir(t);
  writeFileSync(join(sidecarTarget, "drafts.sqlite-wal"), "wal ajeno\n", { mode: 0o600 });
  chmodSync(join(sidecarTarget, "drafts.sqlite-wal"), 0o600);
  assert.throws(() => testOnlySyntheticRestore(validSnapshotDir, sidecarTarget), /synthetic target exists/);
  assert.equal(readFileSync(join(sidecarTarget, "drafts.sqlite-wal"), "utf8"), "wal ajeno\n");
  assert.equal(existsSync(join(sidecarTarget, "drafts.sqlite")), false);
  assert.equal(sha256(readFileSync(validSnapshotPath)), validHash);
});
