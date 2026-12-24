import { readFileSync } from "node:fs";
import { initializePrivateDb, Phase3Error, withPrivateDb } from "./private-state.mjs";
import { parseSyntheticBatch } from "./schema.mjs";
import { ingestBatch, listDrafts } from "./ingest.mjs";

const HELP = `Uso: node scripts/phase3/cli.mjs <comando> [opciones]

Motor privado de borradores de fase 3. Funciona sin red y solo acepta
fixtures sintéticas con dominios reservados. No publica, no exporta al
catálogo público y no consulta URLs.

Comandos:
  init --dir <ruta>                 Crea la base SQLite privada en un directorio 0700 existente
  ingest --dir <ruta> --input <archivo>
                                    Valida e inserta borradores de forma idempotente
  list --dir <ruta>                 Lista borradores privados en JSONL
  help                              Muestra esta ayuda

Opciones:
  --dir <ruta>      Directorio privado explícito, fuera del repositorio, con permisos 0700
  --input <archivo> Fixture JSON con esquema brechasrd.phase3.synthetic.v1
  --help            Muestra esta ayuda

Códigos de salida: 0 = correcto; 1 = validación o estado privado rechazado; 2 = argumentos inválidos.
Limitaciones: Node 24 usa node:sqlite (experimental); sin aprobación, sin fetch en vivo,
sin exportación al catálogo público.
`;

function usageError(message) {
  process.stderr.write(`phase3: ${message}\nUsa --help para ver las opciones.\n`);
  process.exitCode = 2;
}

function parseOptions(args, allowed) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const token = args[index];
    if (!allowed.has(token)) {
      usageError(`opción inválida: ${token}`);
      return null;
    }
    if (Object.hasOwn(options, token)) {
      usageError(`opción repetida: ${token}`);
      return null;
    }
    const value = args[index + 1];
    if (value === undefined || value.startsWith("--")) {
      usageError(`falta valor para ${token}`);
      return null;
    }
    options[token] = value;
    index += 1;
  }
  return options;
}

function readBatchFile(path) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new Phase3Error("no se pudo leer la entrada");
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Phase3Error("entrada rechazada: JSON inválido");
  }
  const result = parseSyntheticBatch(parsed);
  if (!result.ok) {
    throw new Phase3Error(`entrada rechazada: ${result.issues.join("; ")}`);
  }
  return result;
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args[0] === "help" || args[0] === "--help" || args[0] === "-h") {
    process.stdout.write(HELP);
    return;
  }
  const command = args[0];
  const rest = args.slice(1);

  if (command === "init") {
    const options = parseOptions(rest, new Set(["--dir"]));
    if (!options) return;
    if (!options["--dir"]) {
      usageError("falta --dir <ruta>");
      return;
    }
    initializePrivateDb(options["--dir"]);
    process.stdout.write("phase3: base privada lista\n");
    return;
  }

  if (command === "ingest") {
    const options = parseOptions(rest, new Set(["--dir", "--input"]));
    if (!options) return;
    if (!options["--dir"]) {
      usageError("falta --dir <ruta>");
      return;
    }
    if (!options["--input"]) {
      usageError("falta --input <archivo>");
      return;
    }
    const batch = readBatchFile(options["--input"]);
    const result = withPrivateDb(options["--dir"], (db) =>
      ingestBatch(db, batch.source, batch.items),
    );
    process.stdout.write(
      `phase3: ingestado recibidos=${result.received} insertados=${result.inserted} duplicados=${result.duplicates} pistas=${result.hints}\n`,
    );
    return;
  }

  if (command === "list") {
    const options = parseOptions(rest, new Set(["--dir"]));
    if (!options) return;
    if (!options["--dir"]) {
      usageError("falta --dir <ruta>");
      return;
    }
    const rows = withPrivateDb(options["--dir"], (db) => listDrafts(db), {
      readOnly: true,
    });
    for (const row of rows) {
      process.stdout.write(`${JSON.stringify(row)}\n`);
    }
    return;
  }

  usageError(`comando inválido: ${command}`);
}

try {
  main();
} catch (error) {
  if (error instanceof Phase3Error) {
    process.stderr.write(`phase3: ${error.message}\n`);
    process.exitCode = 1;
  } else {
    process.stderr.write("phase3: error interno\n");
    process.exitCode = 1;
  }
}
