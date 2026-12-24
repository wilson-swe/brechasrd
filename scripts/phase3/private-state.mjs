import { closeSync, existsSync, lstatSync, openSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DB_NAME = "drafts.sqlite";

export class Phase3Error extends Error {}

function findGitRoot(start) {
  let current = start;
  for (;;) {
    if (existsSync(join(current, ".git"))) return current;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

function protectedRoots() {
  const roots = new Set();
  const add = (value) => {
    if (!value) return;
    try {
      roots.add(realpathSync(value));
    } catch {
      roots.add(resolve(value));
    }
  };
  add(REPO_ROOT);
  try {
    add(process.cwd());
    add(findGitRoot(realpathSync(process.cwd())));
  } catch {
    // cwd is always expected to exist; fail closed below through path validation.
  }
  return [...roots];
}

function isInside(candidate, root) {
  const rel = relative(root, candidate);
  return (
    rel === "" ||
    (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
  );
}

function hasGitAncestor(dir) {
  let current = dir;
  for (;;) {
    if (existsSync(join(current, ".git"))) return true;
    const parent = dirname(current);
    if (parent === current) return false;
    current = parent;
  }
}

export function validatePrivateDir(dirArg) {
  if (typeof dirArg !== "string" || dirArg.length === 0) {
    throw new Phase3Error(
      "directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)",
    );
  }
  const resolved = resolve(dirArg);
  let stat;
  try {
    stat = lstatSync(resolved);
  } catch {
    throw new Phase3Error(
      "directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)",
    );
  }
  if (stat.isSymbolicLink() || !stat.isDirectory() || (stat.mode & 0o777) !== 0o700) {
    throw new Phase3Error(
      "directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)",
    );
  }
  if (typeof process.getuid === "function" && stat.uid !== process.getuid()) {
    throw new Phase3Error(
      "directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)",
    );
  }
  let realDir;
  try {
    realDir = realpathSync(resolved);
  } catch {
    throw new Phase3Error(
      "directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)",
    );
  }
  if (
    hasGitAncestor(realDir) ||
    protectedRoots().some((root) => isInside(realDir, root))
  ) {
    throw new Phase3Error(
      "directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)",
    );
  }
  return realDir;
}

function dbPathFor(realDir, create) {
  const dbPath = join(realDir, DB_NAME);
  if (!existsSync(dbPath)) {
    if (!create) throw new Phase3Error("base privada no inicializada");
    try {
      const fd = openSync(dbPath, "wx", 0o600);
      closeSync(fd);
    } catch {
      throw new Phase3Error(
        "base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)",
      );
    }
  }
  let stat;
  try {
    stat = lstatSync(dbPath);
  } catch {
    throw new Phase3Error(
      "base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)",
    );
  }
  if (
    stat.isSymbolicLink() ||
    !stat.isFile() ||
    stat.nlink !== 1 ||
    (stat.mode & 0o777) !== 0o600 ||
    (typeof process.getuid === "function" && stat.uid !== process.getuid())
  ) {
    throw new Phase3Error(
      "base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)",
    );
  }
  let realDb;
  try {
    realDb = realpathSync(dbPath);
  } catch {
    throw new Phase3Error(
      "base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)",
    );
  }
  if (dirname(realDb) !== realDir || protectedRoots().some((root) => isInside(realDb, root))) {
    throw new Phase3Error(
      "base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)",
    );
  }
  return dbPath;
}

function openDatabase(dbPath, { readOnly = false } = {}) {
  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly });
    db.exec("PRAGMA foreign_keys = ON");
  } catch {
    throw new Phase3Error("base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)");
  }
  return db;
}

const SCHEMA_VERSION = "phase3-drafts-v1";

function requireInitialized(db) {
  try {
    const schema = db.prepare("SELECT value FROM meta WHERE key = 'schema'").get();
    const tables = db
      .prepare(
        "SELECT count(*) AS total FROM sqlite_master WHERE type = 'table' AND name IN ('meta', 'drafts', 'match_hints')",
      )
      .get();
    if (schema?.value !== SCHEMA_VERSION || Number(tables?.total) !== 3) {
      throw new Phase3Error("base privada no inicializada");
    }
  } catch (error) {
    if (error instanceof Phase3Error) throw error;
    throw new Phase3Error("base privada no inicializada");
  }
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS drafts (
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
CREATE TABLE IF NOT EXISTS match_hints (
  source_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  hint_source_id TEXT NOT NULL,
  hint_item_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  PRIMARY KEY (source_id, item_id, hint_source_id, hint_item_id, reason),
  FOREIGN KEY (source_id, item_id) REFERENCES drafts(source_id, item_id),
  FOREIGN KEY (hint_source_id, hint_item_id) REFERENCES drafts(source_id, item_id)
);
`;

export function initializePrivateDb(dirArg) {
  const realDir = validatePrivateDir(dirArg);
  const dbPath = dbPathFor(realDir, true);
  const db = openDatabase(dbPath);
  try {
    db.exec(SCHEMA_SQL);
    db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('schema', ?)").run(
      SCHEMA_VERSION,
    );
  } finally {
    db.close();
  }
}

export function withPrivateDb(dirArg, fn, { readOnly = false } = {}) {
  const realDir = validatePrivateDir(dirArg);
  const dbPath = dbPathFor(realDir, false);
  const db = openDatabase(dbPath, { readOnly });
  try {
    requireInitialized(db);
    return fn(db);
  } finally {
    db.close();
  }
}
