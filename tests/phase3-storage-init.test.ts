import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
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
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const CLI = fileURLToPath(new URL("../scripts/phase3/cli.mjs", import.meta.url));
const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIR_ERROR =
  "phase3: directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)\n";
const INCOMPATIBLE =
  "phase3: base privada incompatible (se requiere esquema phase3-drafts-v1 válido)\n";
const CONTENTION =
  "phase3: contención de escritura en la base privada: otro proceso mantiene la base ocupada; reintente cuando la escritura haya terminado\n";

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

function run(args: string[], options: { cwd?: string } = {}) {
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd: options.cwd ?? REPO_ROOT,
    encoding: "utf8",
  });
}


async function runConcurrentInits(t: { after: (fn: () => void) => void }, count: number, dir: string) {
  const barrierDir = tempDir(t, "brechasrd-phase3-barrier-");
  const runner = join(barrierDir, "runner.mjs");
  writeFileSync(
    runner,
    `import { existsSync, writeFileSync } from "node:fs";
const [cliUrl, ready, go, ...cliArgs] = process.argv.slice(2);
writeFileSync(ready, "ready");
const wait = new Int32Array(new SharedArrayBuffer(4));
while (!existsSync(go)) Atomics.wait(wait, 0, 0, 1);
process.argv = [process.argv[0], cliUrl, ...cliArgs];
await import(cliUrl);
`,
  );
  const go = join(barrierDir, "go");
  const cliArgs = ["init", "--dir", dir];
  const children = Array.from({ length: count }, (_, index) => {
    const ready = join(barrierDir, `ready-${index}`);
    const child = spawn(
      process.execPath,
      [runner, pathToFileURL(CLI).href, ready, go, ...cliArgs],
      { cwd: REPO_ROOT },
    );
    let stdout = "";
    let stderr = "";
    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => (stdout += chunk));
    child.stderr?.on("data", (chunk: string) => (stderr += chunk));
    const promise = new Promise<{
      code: number | null;
      stdout: string;
      stderr: string;
    }>((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (code) => resolve({ code, stdout, stderr }));
    });
    return { ready, promise };
  });
  const deadline = Date.now() + 10000;
  while (!children.every((entry) => existsSync(entry.ready))) {
    if (Date.now() > deadline) throw new Error("barrier timeout");
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  writeFileSync(go, "go");
  return Promise.all(children.map((entry) => entry.promise));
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
      INSERT INTO drafts (
        source_id, item_id, source_name, source_url, title, organization,
        published_at, incident_type, sector, detected, status
      ) VALUES (
        'sintetica-actualidad', 'aviso-001', 'Fuente Sintética de Prueba',
        'https://sintetica.example/avisos/aviso-001', 'Phishing simulado', NULL,
        '2026-01-15', 'Phishing', 'Salud', 1, 'draft'
      );
    `);
  } finally {
    db.close();
  }
}

function deadPid(): string {
  const result = spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], {
    encoding: "utf8",
  });
  const pid = result.stdout.trim();
  assert.match(pid, /^\d+$/);
  return pid;
}

function startLockHolder(dbPath: string, lockMode: string) {
  const script = `
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(process.argv[1], { timeout: 1000 });
    db.exec("BEGIN " + process.argv[2]);
    process.stdout.write("locked\\n");
    setInterval(() => {}, 1000);
    process.on("SIGTERM", () => {
      try { db.exec("ROLLBACK"); } catch {}
      db.close();
      process.exit(0);
    });
  `;
  return spawn(process.execPath, ["-e", script, dbPath, lockMode], {
    stdio: ["ignore", "pipe", "inherit"],
  });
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

test("rechaza fronteras de artefactos públicos/build/served fuera de Git", (t) => {
  const neutralCwd = tempDir(t, "brechasrd-phase3-cwd-");
  for (const [name, marker] of [
    ["public", "index.html"],
    ["dist", "index.html"],
    ["build", "index.html"],
    ["served", "_astro"],
  ] as const) {
    const root = tempDir(t, `brechasrd-phase3-${name}-`);
    const boundary = join(root, name);
    mkdirSync(boundary);
    if (marker === "_astro") {
      mkdirSync(join(boundary, "_astro"));
      writeFileSync(join(boundary, "index.html"), "<!doctype html><html></html>");
    } else {
      writeFileSync(join(boundary, marker), "<!doctype html><html></html>");
    }
    const candidate = join(boundary, "privado");
    mkdirSync(candidate);
    chmodSync(candidate, 0o700);
    const result = run(["init", "--dir", candidate], { cwd: neutralCwd });
    assert.equal(result.status, 1, `${name} must be rejected`);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, DIR_ERROR);
    assert.deepEqual(readdirSync(candidate), []);
  }
});

test("init rechaza una base ajena en cada reintento sin escribir ni crear sidecars", (t) => {
  const dir = privateDir(t);
  const dbPath = join(dir, "drafts.sqlite");
  const userDb = new DatabaseSync(dbPath);
  userDb.exec("CREATE TABLE user_data (id INTEGER PRIMARY KEY, secret TEXT)");
  userDb.prepare("INSERT INTO user_data (secret) VALUES ('dato-de-usuario')").run();
  userDb.close();
  chmodSync(dbPath, 0o600);
  const before = readFileSync(dbPath);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const result = run(["init", "--dir", dir]);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, INCOMPATIBLE);
    assert.deepEqual(readFileSync(dbPath), before);
    assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
  }
});

test("init rechaza índices con colación o dirección incorrectas sin migrar ni modificar la base", (t) => {
  const cases = [
    (db: DatabaseSync) => {
      db.exec("CREATE INDEX idx_drafts_source_url ON drafts (source_url COLLATE NOCASE)");
    },
    (db: DatabaseSync) => {
      db.exec("CREATE INDEX idx_drafts_published_at ON drafts (published_at DESC)");
    },
  ];
  for (const createIndex of cases) {
    const dir = privateDir(t);
    const dbPath = join(dir, "drafts.sqlite");
    legacySchema(dbPath);
    const db = new DatabaseSync(dbPath);
    createIndex(db);
    db.close();
    chmodSync(dbPath, 0o600);
    const before = readFileSync(dbPath);
    const result = run(["init", "--dir", dir]);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, INCOMPATIBLE);
    assert.deepEqual(readFileSync(dbPath), before);
    assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
  }
});

test("init limpia journal y temporal propios abandonados sin borrar archivos ajenos, symlinks, temporales vivos ni sidecars", (t) => {
  const dir = privateDir(t);
  const dead = deadPid();
  const staleBase = `.drafts.sqlite.init-${dead}-deadbeef.tmp`;
  const staleJournal = `${staleBase}-journal`;
  const orphanJournalBase = `.drafts.sqlite.init-${dead}-0badf00d.tmp`;
  const orphanJournal = `${orphanJournalBase}-journal`;
  writeFileSync(join(dir, staleBase), "parcial\n", { mode: 0o600 });
  chmodSync(join(dir, staleBase), 0o600);
  writeFileSync(join(dir, staleJournal), "journal parcial\n", { mode: 0o600 });
  chmodSync(join(dir, staleJournal), 0o600);
  writeFileSync(join(dir, orphanJournal), "journal huerfano\n", { mode: 0o600 });
  chmodSync(join(dir, orphanJournal), 0o600);

  const liveBase = `.drafts.sqlite.init-${process.pid}-cafebabe.tmp`;
  const liveJournal = `${liveBase}-journal`;
  writeFileSync(join(dir, liveBase), "temporal vivo\n", { mode: 0o600 });
  chmodSync(join(dir, liveBase), 0o600);
  writeFileSync(join(dir, liveJournal), "journal vivo\n", { mode: 0o600 });
  chmodSync(join(dir, liveJournal), 0o600);

  const unrelated = join(dir, "notas.txt");
  writeFileSync(unrelated, "no tocar\n");
  const target = join(dir, "objetivo.txt");
  writeFileSync(target, "objetivo\n");
  const symlinkBase = `.drafts.sqlite.init-${dead}-abcdef01.tmp`;
  const symlinkJournal = `${symlinkBase}-journal`;
  symlinkSync(target, join(dir, symlinkBase));
  symlinkSync(target, join(dir, symlinkJournal));

  const publishedSidecars = ["drafts.sqlite-journal", "drafts.sqlite-shm", "drafts.sqlite-wal"];
  for (const name of publishedSidecars) {
    writeFileSync(join(dir, name), `${name} ajeno\n`, { mode: 0o600 });
    chmodSync(join(dir, name), 0o600);
  }

  const result = run(["init", "--dir", dir]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "phase3: base privada lista\n");
  assert.equal(result.stderr, "");
  assert.deepEqual(
    readdirSync(dir).sort(),
    [
      "drafts.sqlite",
      ...publishedSidecars,
      "notas.txt",
      "objetivo.txt",
      liveBase,
      liveJournal,
      symlinkBase,
      symlinkJournal,
    ].sort(),
  );
  assert.equal(existsSync(join(dir, staleBase)), false);
  assert.equal(existsSync(join(dir, staleJournal)), false);
  assert.equal(existsSync(join(dir, orphanJournalBase)), false);
  assert.equal(existsSync(join(dir, orphanJournal)), false);
  assert.equal(readFileSync(join(dir, liveBase), "utf8"), "temporal vivo\n");
  assert.equal(readFileSync(join(dir, liveJournal), "utf8"), "journal vivo\n");
  assert.equal(readFileSync(unrelated, "utf8"), "no tocar\n");
  assert.equal(readFileSync(target, "utf8"), "objetivo\n");
  for (const name of publishedSidecars) {
    assert.equal(readFileSync(join(dir, name), "utf8"), `${name} ajeno\n`);
  }
  assert.equal(lstatSync(join(dir, symlinkBase)).isSymbolicLink(), true);
  assert.equal(lstatSync(join(dir, symlinkJournal)).isSymbolicLink(), true);
  const dbBytes = readFileSync(join(dir, "drafts.sqlite"));
  assert.equal(dbBytes.subarray(0, 16).toString("latin1"), "SQLite format 3\u0000");
});

test("init concurrente sobre directorio vacío converge a una sola base completa", async (t) => {
  const dir = privateDir(t);
  const results = await runConcurrentInits(t, 8, dir);
  for (const result of results) {
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, "phase3: base privada lista\n");
    assert.equal(result.stderr, "");
  }
  const dbPath = join(dir, "drafts.sqlite");
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
  assert.equal(statSync(dbPath).mode & 0o777, 0o600);
  assert.equal(lstatSync(dbPath).nlink, 1);
  assert.deepEqual(indexNames(dbPath), [
    "idx_drafts_published_at",
    "idx_drafts_source_url",
  ]);
  const listed = run(["list", "--dir", dir]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.equal(listed.stdout, "");
});

test("init concurrente sobre base legacy migra índices una sola vez conservando datos", async (t) => {
  const dir = privateDir(t);
  const dbPath = join(dir, "drafts.sqlite");
  legacySchema(dbPath);
  chmodSync(dbPath, 0o600);
  const results = await runConcurrentInits(t, 6, dir);
  for (const result of results) {
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, "phase3: base privada lista\n");
    assert.equal(result.stderr, "");
  }
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
  assert.deepEqual(indexNames(dbPath), [
    "idx_drafts_published_at",
    "idx_drafts_source_url",
  ]);
  const listed = run(["list", "--dir", dir]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.equal(listed.stdout.trimEnd().split("\n").length, 1);
});

test("init recupera un enlace temporal de publicación interrumpida sin perder la base", (t) => {
  const dir = privateDir(t);
  const scratch = privateDir(t);
  assert.equal(run(["init", "--dir", scratch]).status, 0);
  const dbPath = join(dir, "drafts.sqlite");
  const orphan = join(dir, `.drafts.sqlite.init-${process.pid}-0badf00d.tmp`);
  copyFileSync(join(scratch, "drafts.sqlite"), orphan);
  chmodSync(orphan, 0o600);
  linkSync(orphan, dbPath);
  assert.equal(lstatSync(dbPath).nlink, 2);
  assert.equal(existsSync(orphan), true);

  const result = run(["init", "--dir", dir]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "phase3: base privada lista\n");
  assert.equal(result.stderr, "");
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
  assert.equal(lstatSync(dbPath).nlink, 1);
  const listed = run(["list", "--dir", dir]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.equal(listed.stdout, "");
});

test("init reintenta tras una construcción temporal interrumpida sin publicar base parcial", (t) => {
  const dir = privateDir(t);
  const partial = join(dir, `.drafts.sqlite.init-${deadPid()}-deadbeef.tmp`);
  writeFileSync(partial, "parcial no sqlite\n", { mode: 0o600 });
  chmodSync(partial, 0o600);
  const dbPath = join(dir, "drafts.sqlite");
  assert.equal(existsSync(dbPath), false);

  const result = run(["init", "--dir", dir]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "phase3: base privada lista\n");
  assert.equal(result.stderr, "");
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
  assert.deepEqual(indexNames(dbPath), [
    "idx_drafts_published_at",
    "idx_drafts_source_url",
  ]);
});

test("init sobre una base compatible no reescribe bytes ni deja sidecars", (t) => {
  const dir = privateDir(t);
  assert.equal(run(["init", "--dir", dir]).status, 0);
  const dbPath = join(dir, "drafts.sqlite");
  const before = readFileSync(dbPath);
  const repeated = run(["init", "--dir", dir]);
  assert.equal(repeated.status, 0, repeated.stderr);
  assert.equal(repeated.stdout, "phase3: base privada lista\n");
  assert.equal(repeated.stderr, "");
  assert.deepEqual(readFileSync(dbPath), before);
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
});

test("init informa contención acotada ante un bloqueo exclusivo sin mutar la base", async (t) => {
  const dir = privateDir(t);
  const dbPath = join(dir, "drafts.sqlite");
  legacySchema(dbPath);
  chmodSync(dbPath, 0o600);
  const before = readFileSync(dbPath);
  const child = startLockHolder(dbPath, "EXCLUSIVE");
  t.after(() => child.kill("SIGTERM"));
  await waitForLocked(child);
  const result = run(["init", "--dir", dir]);
  child.kill("SIGTERM");
  await new Promise<void>((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once("exit", () => resolve());
  });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, CONTENTION);
  assert.deepEqual(readFileSync(dbPath), before);
  assert.deepEqual(readdirSync(dir), ["drafts.sqlite"]);
});
