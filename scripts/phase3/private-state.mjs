import {
  chmodSync,
  closeSync,
  existsSync,
  linkSync,
  lstatSync,
  openSync,
  readdirSync,
  readSync,
  realpathSync,
  unlinkSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DB_NAME = "drafts.sqlite";
const TEMP_PREFIX = ".drafts.sqlite.init-";
const TEMP_PATTERN = /^\.drafts\.sqlite\.init-(\d+)-[0-9a-f]+\.tmp$/;
const JOURNAL_PATTERN = /^\.drafts\.sqlite\.init-(\d+)-[0-9a-f]+\.tmp-journal$/;
const BUSY_TIMEOUT_MS = 2000;
const DIR_ERROR =
  "directorio privado inválido o inseguro (requiere directorio real 0700 fuera del repositorio)";
const FILE_ERROR =
  "base privada inválida o insegura (requiere archivo regular 0600 dentro del directorio privado)";
export const CONTENTION_MESSAGE =
  "contención de escritura en la base privada: otro proceso mantiene la base ocupada; reintente cuando la escritura haya terminado";
const INCOMPATIBLE_MESSAGE =
  "base privada incompatible (se requiere esquema phase3-drafts-v1 válido)";
const NOT_INITIALIZED_MESSAGE = "base privada no inicializada";

export class Phase3Error extends Error {}

function realOrResolve(value) {
  try {
    return realpathSync(value);
  } catch {
    return resolve(value);
  }
}

function protectedRoots() {
  return [realOrResolve(REPO_ROOT), realOrResolve(process.cwd())];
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

function hasArtifactAncestor(dir) {
  const artifactNames = new Set(["public", "dist", "build", ".astro"]);
  let current = dir;
  for (;;) {
    if (artifactNames.has(basename(current))) return true;
    if (
      existsSync(join(current, "_astro")) &&
      existsSync(join(current, "index.html"))
    ) {
      return true;
    }
    const parent = dirname(current);
    if (parent === current) return false;
    current = parent;
  }
}

export function validatePrivateDir(dirArg) {
  if (typeof dirArg !== "string" || dirArg.length === 0) {
    throw new Phase3Error(DIR_ERROR);
  }
  const resolved = resolve(dirArg);
  let stat;
  try {
    stat = lstatSync(resolved);
  } catch {
    throw new Phase3Error(DIR_ERROR);
  }
  if (stat.isSymbolicLink() || !stat.isDirectory() || (stat.mode & 0o777) !== 0o700) {
    throw new Phase3Error(DIR_ERROR);
  }
  if (typeof process.getuid === "function" && stat.uid !== process.getuid()) {
    throw new Phase3Error(DIR_ERROR);
  }
  let realDir;
  try {
    realDir = realpathSync(resolved);
  } catch {
    throw new Phase3Error(DIR_ERROR);
  }
  if (
    hasGitAncestor(realDir) ||
    hasArtifactAncestor(realDir) ||
    protectedRoots().some((root) => isInside(realDir, root))
  ) {
    throw new Phase3Error(DIR_ERROR);
  }
  return realDir;
}

function isProcessAlive(pid) {
  if (pid === process.pid) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code !== "ESRCH";
  }
}

function isOwnedStaleFile(filePath, pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0 || isProcessAlive(pid)) return false;
  let stat;
  try {
    stat = lstatSync(filePath);
  } catch {
    return false;
  }
  if (stat.isSymbolicLink() || !stat.isFile()) return false;
  if ((stat.mode & 0o777) !== 0o600) return false;
  if (typeof process.getuid === "function" && stat.uid !== process.getuid()) return false;
  return true;
}

function cleanupStaleTemps(realDir) {
  let entries;
  try {
    entries = readdirSync(realDir);
  } catch {
    return;
  }
  const staleNames = new Set();
  for (const name of entries) {
    let match = TEMP_PATTERN.exec(name);
    const isJournal = match === null;
    if (isJournal) match = JOURNAL_PATTERN.exec(name);
    if (!match) continue;
    const pid = Number(match[1]);
    if (!isOwnedStaleFile(join(realDir, name), pid)) continue;
    staleNames.add(name);
    const baseName = isJournal ? name.slice(0, -"-journal".length) : name;
    const counterpart = isJournal ? baseName : `${name}-journal`;
    if (isOwnedStaleFile(join(realDir, counterpart), pid)) {
      staleNames.add(counterpart);
    }
  }
  for (const name of staleNames) {
    try {
      unlinkSync(join(realDir, name));
    } catch {
      // A concurrent initializer may have consumed the same stale temp first.
    }
  }
}

function resolvePublicationAlias(realDir, dbPath) {
  let stat;
  try {
    stat = lstatSync(dbPath);
  } catch {
    return;
  }
  if (stat.isSymbolicLink() || !stat.isFile()) return;
  if (stat.nlink <= 1) return;
  if ((stat.mode & 0o777) !== 0o600) return;
  if (typeof process.getuid === "function" && stat.uid !== process.getuid()) return;
  let entries;
  try {
    entries = readdirSync(realDir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (!TEMP_PATTERN.test(name)) continue;
    const aliasPath = join(realDir, name);
    let aliasStat;
    try {
      aliasStat = lstatSync(aliasPath);
    } catch {
      continue;
    }
    if (aliasStat.isSymbolicLink() || !aliasStat.isFile()) continue;
    if (aliasStat.dev !== stat.dev || aliasStat.ino !== stat.ino) continue;
    try {
      unlinkSync(aliasPath);
    } catch {
      // Another process already removed this publication alias.
    }
  }
}

function dbPathFor(realDir) {
  const dbPath = join(realDir, DB_NAME);
  let stat;
  try {
    stat = lstatSync(dbPath);
  } catch (error) {
    if (error?.code === "ENOENT") throw new Phase3Error(NOT_INITIALIZED_MESSAGE);
    throw new Phase3Error(FILE_ERROR);
  }
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Phase3Error(FILE_ERROR);
  if (stat.nlink > 1) {
    resolvePublicationAlias(realDir, dbPath);
    try {
      stat = lstatSync(dbPath);
    } catch {
      throw new Phase3Error(FILE_ERROR);
    }
  }
  if (
    stat.isSymbolicLink() ||
    !stat.isFile() ||
    stat.nlink !== 1 ||
    (stat.mode & 0o777) !== 0o600 ||
    (typeof process.getuid === "function" && stat.uid !== process.getuid())
  ) {
    throw new Phase3Error(FILE_ERROR);
  }
  let realDb;
  try {
    realDb = realpathSync(dbPath);
  } catch {
    throw new Phase3Error(FILE_ERROR);
  }
  if (dirname(realDb) !== realDir || protectedRoots().some((root) => isInside(realDb, root))) {
    throw new Phase3Error(FILE_ERROR);
  }
  return dbPath;
}

function isBusyError(error) {
  return (
    error?.errcode === 5 ||
    error?.errcode === 6 ||
    /database (table )?is locked|database is busy/i.test(String(error?.message ?? ""))
  );
}

function translateBusy(error) {
  if (isBusyError(error)) throw new Phase3Error(CONTENTION_MESSAGE);
  throw error;
}

function hasWalHeader(dbPath) {
  let fd;
  try {
    fd = openSync(dbPath, "r");
    const header = Buffer.alloc(20);
    const bytes = readSync(fd, header, 0, 20, 0);
    if (bytes < 20) return false;
    if (!header.subarray(0, 16).equals(Buffer.from("SQLite format 3\0", "latin1"))) {
      return false;
    }
    return header[18] === 2 || header[19] === 2;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function openDatabase(dbPath, { readOnly = false } = {}) {
  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly, timeout: BUSY_TIMEOUT_MS });
    db.exec("PRAGMA foreign_keys = ON");
  } catch (error) {
    if (isBusyError(error)) throw error;
    throw new Phase3Error(FILE_ERROR);
  }
  return db;
}

const SCHEMA_VERSION = "phase3-drafts-v1";

const EXPECTED_COLUMNS = {
  meta: ["key|TEXT|0||1", "value|TEXT|1||0"],
  drafts: [
    "source_id|TEXT|1||1",
    "item_id|TEXT|1||2",
    "source_name|TEXT|1||0",
    "source_url|TEXT|1||0",
    "title|TEXT|1||0",
    "organization|TEXT|0||0",
    "published_at|TEXT|1||0",
    "incident_type|TEXT|1||0",
    "sector|TEXT|1||0",
    "detected|INTEGER|1||0",
    "status|TEXT|1|'draft'|0",
  ],
  match_hints: [
    "source_id|TEXT|1||1",
    "item_id|TEXT|1||2",
    "hint_source_id|TEXT|1||3",
    "hint_item_id|TEXT|1||4",
    "reason|TEXT|1||5",
  ],
};

function hasExpectedIndexKey(db, indexName, column) {
  const columns = db
    .prepare(`PRAGMA index_info(${indexName})`)
    .all()
    .map((row) => row.name);
  if (JSON.stringify(columns) !== JSON.stringify([column])) return false;
  const details = db.prepare(`PRAGMA index_xinfo(${indexName})`).all();
  const keyRows = details.filter((row) => Number(row.key) === 1);
  if (keyRows.length !== 1) return false;
  const [key] = keyRows;
  if (key.name !== column) return false;
  if (Number(key.cid) < 0) return false;
  if (Number(key.desc) !== 0) return false;
  if (String(key.coll ?? "").toUpperCase() !== "BINARY") return false;
  return true;
}

function isCompatibleSchema(db) {
  try {
    const schema = db.prepare("SELECT value FROM meta WHERE key = 'schema'").get();
    if (schema?.value !== SCHEMA_VERSION) return false;
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all()
      .map((row) => row.name);
    if (JSON.stringify(tables) !== JSON.stringify(["drafts", "match_hints", "meta"])) {
      return false;
    }
    for (const [table, expected] of Object.entries(EXPECTED_COLUMNS)) {
      const columns = db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .map((row) => `${row.name}|${row.type}|${row.notnull}|${row.dflt_value ?? ""}|${row.pk}`);
      if (JSON.stringify(columns) !== JSON.stringify(expected)) return false;
    }
    const sqlRows = db
      .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table'")
      .all();
    const normalized = new Map(
      sqlRows.map((row) => [
        row.name,
        String(row.sql ?? "").replace(/\s+/g, " ").toLowerCase(),
      ]),
    );
    for (const fragment of [
      "check (detected in (0, 1))",
      "check (status = 'draft')",
      "primary key (source_id, item_id)",
    ]) {
      if (!normalized.get("drafts")?.includes(fragment)) return false;
    }
    for (const fragment of [
      "foreign key (source_id, item_id) references drafts(source_id, item_id)",
      "foreign key (hint_source_id, hint_item_id) references drafts(source_id, item_id)",
      "primary key (source_id, item_id, hint_source_id, hint_item_id, reason)",
    ]) {
      if (!normalized.get("match_hints")?.includes(fragment)) return false;
    }
    if (!normalized.get("meta")?.includes("primary key")) return false;
    const requiredIndexes = {
      idx_drafts_source_url: "source_url",
      idx_drafts_published_at: "published_at",
    };
    const owners = new Map(
      db
        .prepare(
          "SELECT name, tbl_name FROM sqlite_master WHERE type = 'index' AND name IN ('idx_drafts_source_url', 'idx_drafts_published_at')",
        )
        .all()
        .map((row) => [row.name, row.tbl_name]),
    );
    const draftIndexes = db.prepare("PRAGMA index_list(drafts)").all();
    for (const [indexName, column] of Object.entries(requiredIndexes)) {
      if (owners.has(indexName) && owners.get(indexName) !== "drafts") return false;
      const found = draftIndexes.find((row) => row.name === indexName);
      if (!found) continue;
      if (Number(found.unique) !== 0) return false;
      if ("partial" in found && Number(found.partial) !== 0) return false;
      if (!hasExpectedIndexKey(db, indexName, column)) return false;
    }
    return true;
  } catch (error) {
    if (isBusyError(error)) throw error;
    return false;
  }
}

function indexesPresent(db) {
  const owners = new Map(
    db
      .prepare(
        "SELECT name, tbl_name FROM sqlite_master WHERE type = 'index' AND name IN ('idx_drafts_source_url', 'idx_drafts_published_at')",
      )
      .all()
      .map((row) => [row.name, row.tbl_name]),
  );
  return (
    owners.get("idx_drafts_source_url") === "drafts" &&
    owners.get("idx_drafts_published_at") === "drafts"
  );
}

function requireInitialized(db) {
  if (!isCompatibleSchema(db)) {
    throw new Phase3Error(NOT_INITIALIZED_MESSAGE);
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

const INDEX_SQL = `
CREATE INDEX IF NOT EXISTS idx_drafts_source_url ON drafts (source_url);
CREATE INDEX IF NOT EXISTS idx_drafts_published_at ON drafts (published_at);
`;

function ensureIndexes(db) {
  db.exec(INDEX_SQL);
}

function initializeExistingDb(realDir, dbPath) {
  if (hasWalHeader(dbPath)) throw new Phase3Error(INCOMPATIBLE_MESSAGE);
  let probe;
  try {
    probe = openDatabase(dbPath, { readOnly: true });
  } catch (error) {
    if (isBusyError(error)) throw new Phase3Error(CONTENTION_MESSAGE);
    throw new Phase3Error(INCOMPATIBLE_MESSAGE);
  }
  let compatible = false;
  let needsMigration = false;
  try {
    compatible = isCompatibleSchema(probe);
    if (compatible) needsMigration = !indexesPresent(probe);
  } catch (error) {
    if (isBusyError(error)) throw new Phase3Error(CONTENTION_MESSAGE);
    compatible = false;
  } finally {
    probe.close();
  }
  if (!compatible) throw new Phase3Error(INCOMPATIBLE_MESSAGE);
  if (!needsMigration) return;

  let db;
  try {
    db = openDatabase(dbPath);
  } catch (error) {
    if (isBusyError(error)) throw new Phase3Error(CONTENTION_MESSAGE);
    throw new Phase3Error(INCOMPATIBLE_MESSAGE);
  }
  let inTransaction = false;
  try {
    try {
      db.exec("BEGIN IMMEDIATE");
      inTransaction = true;
      if (!isCompatibleSchema(db)) throw new Phase3Error(INCOMPATIBLE_MESSAGE);
      if (!indexesPresent(db)) ensureIndexes(db);
      if (!isCompatibleSchema(db)) throw new Phase3Error(INCOMPATIBLE_MESSAGE);
      db.exec("COMMIT");
      inTransaction = false;
    } catch (error) {
      if (inTransaction) {
        try {
          db.exec("ROLLBACK");
        } catch {
          // Preserve the original failure without exposing payload data.
        }
      }
      if (error instanceof Phase3Error) throw error;
      if (isBusyError(error)) throw new Phase3Error(CONTENTION_MESSAGE);
      throw new Phase3Error(INCOMPATIBLE_MESSAGE);
    }
  } finally {
    db.close();
  }
}

function createInitializedTempDb(realDir) {
  const tempPath = join(
    realDir,
    `${TEMP_PREFIX}${process.pid}-${randomBytes(8).toString("hex")}.tmp`,
  );
  let fd;
  try {
    fd = openSync(tempPath, "wx", 0o600);
    closeSync(fd);
    fd = undefined;
  } catch {
    if (fd !== undefined) {
      try {
        closeSync(fd);
      } catch {
        // Ignore cleanup failure for an unusable temp path.
      }
    }
    throw new Phase3Error(FILE_ERROR);
  }
  let db;
  try {
    db = openDatabase(tempPath);
    db.exec("BEGIN IMMEDIATE");
    db.exec(SCHEMA_SQL);
    db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('schema', ?)").run(
      SCHEMA_VERSION,
    );
    ensureIndexes(db);
    if (!isCompatibleSchema(db)) throw new Phase3Error(INCOMPATIBLE_MESSAGE);
    db.exec("COMMIT");
    db.close();
    db = undefined;
    chmodSync(tempPath, 0o600);
    return tempPath;
  } catch (error) {
    if (db !== undefined) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // Preserve the original failure without exposing payload data.
      }
      try {
        db.close();
      } catch {
        // Ignore cleanup failure.
      }
    }
    try {
      unlinkSync(tempPath);
    } catch {
      // Ignore cleanup failure; the temp path is never the primary database.
    }
    translateBusy(error);
    throw error;
  }
}

export function initializePrivateDb(dirArg) {
  const realDir = validatePrivateDir(dirArg);
  cleanupStaleTemps(realDir);
  const dbPath = join(realDir, DB_NAME);

  let primaryExists = true;
  try {
    lstatSync(dbPath);
  } catch (error) {
    if (error?.code === "ENOENT") primaryExists = false;
  }
  if (primaryExists) {
    dbPathFor(realDir);
    initializeExistingDb(realDir, dbPath);
    return;
  }

  const tempPath = createInitializedTempDb(realDir);
  try {
    try {
      linkSync(tempPath, dbPath);
    } catch (error) {
      if (error?.code !== "EEXIST") {
        throw new Phase3Error(FILE_ERROR);
      }
      try {
        unlinkSync(tempPath);
      } catch {
        // Ignore cleanup failure for our own unpublished temp.
      }
      dbPathFor(realDir);
      initializeExistingDb(realDir, dbPath);
      return;
    }
    try {
      unlinkSync(tempPath);
    } catch (error) {
      if (error?.code !== "ENOENT") {
        // The primary copy is already complete; a later command resolves the alias.
      }
    }
  } catch (error) {
    try {
      unlinkSync(tempPath);
    } catch {
      // Ignore cleanup failure; never remove or replace the primary database.
    }
    throw error;
  }
}

export function withPrivateDb(dirArg, fn, { readOnly = false } = {}) {
  const realDir = validatePrivateDir(dirArg);
  const dbPath = dbPathFor(realDir);
  if (hasWalHeader(dbPath)) throw new Phase3Error(NOT_INITIALIZED_MESSAGE);
  let db;
  try {
    db = openDatabase(dbPath, { readOnly });
  } catch (error) {
    translateBusy(error);
  }
  try {
    try {
      requireInitialized(db);
    } catch (error) {
      translateBusy(error);
    }
    if (!readOnly) {
      try {
        if (!indexesPresent(db)) {
          let inTransaction = false;
          try {
            db.exec("BEGIN IMMEDIATE");
            inTransaction = true;
            if (!isCompatibleSchema(db)) throw new Phase3Error(NOT_INITIALIZED_MESSAGE);
            ensureIndexes(db);
            if (!isCompatibleSchema(db)) throw new Phase3Error(NOT_INITIALIZED_MESSAGE);
            db.exec("COMMIT");
            inTransaction = false;
          } catch (error) {
            if (inTransaction) {
              try {
                db.exec("ROLLBACK");
              } catch {
                // Preserve the original failure without exposing payload data.
              }
            }
            throw error;
          }
        }
      } catch (error) {
        translateBusy(error);
      }
    }
    try {
      return fn(db);
    } catch (error) {
      translateBusy(error);
    }
  } finally {
    db.close();
  }
}
