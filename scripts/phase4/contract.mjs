export const ADAPTER_CONTRACT_VERSION = "brechasrd.phase4.adapter.v1";
export const CANDIDATE_SCHEMA = "brechasrd.phase4.candidates.v1";
export const PHASE3_SYNTHETIC_SCHEMA = "brechasrd.phase3.synthetic.v1";

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KIND_PATTERN = /^[a-z][a-z0-9-]*$/;
const SCHEMA_PATTERN = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;

function isPlainObject(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function invalidAdapter() {
  return new Error("adaptador inválido");
}

export function defineAdapter(definition) {
  if (!isPlainObject(definition)) throw invalidAdapter();
  const allowed = new Set(["id", "kind", "inputSchema", "profile", "collect"]);
  for (const key of Object.keys(definition)) {
    if (!allowed.has(key)) throw invalidAdapter();
  }
  const { id, kind, inputSchema, collect } = definition;
  const profile = definition.profile ?? {};
  if (
    typeof id !== "string" ||
    id.length === 0 ||
    id.length > 64 ||
    !ID_PATTERN.test(id)
  ) {
    throw invalidAdapter();
  }
  if (
    typeof kind !== "string" ||
    kind.length === 0 ||
    kind.length > 32 ||
    !KIND_PATTERN.test(kind)
  ) {
    throw invalidAdapter();
  }
  if (
    typeof inputSchema !== "string" ||
    inputSchema.length === 0 ||
    inputSchema.length > 120 ||
    !SCHEMA_PATTERN.test(inputSchema)
  ) {
    throw invalidAdapter();
  }
  if (typeof collect !== "function") throw invalidAdapter();
  if (!isPlainObject(profile)) throw invalidAdapter();
  return Object.freeze({
    contract: ADAPTER_CONTRACT_VERSION,
    id,
    kind,
    inputSchema,
    profile: Object.freeze({ ...profile }),
    collect,
  });
}
