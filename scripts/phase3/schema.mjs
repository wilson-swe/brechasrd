const SCHEMA = "brechasrd.phase3.synthetic.v1";
const SOURCE_KEYS = new Set(["id", "name", "kind", "baseUrl"]);
const ITEM_KEYS = new Set([
  "itemId",
  "title",
  "summary",
  "publishedAt",
  "url",
  "organization",
]);
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ITEM_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCleanText(value, maxLength) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= maxLength &&
    value.trim() === value &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

function isValidIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isReservedHost(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return (
    host === "example.com" ||
    host === "example.net" ||
    host === "example.org" ||
    host.endsWith(".example") ||
    host.endsWith(".test") ||
    host.endsWith(".invalid")
  );
}

function isReservedUrl(value) {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    /[\u0000-\u001f\u007f]/.test(value) ||
    /\s/.test(value)
  ) {
    return false;
  }
  if (!/^https?:\/\/[^/?#\\]+(?:[/?#]|$)/i.test(value)) return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    (url.protocol === "http:" || url.protocol === "https:") &&
    !url.username &&
    !url.password &&
    url.hostname.length > 0 &&
    isReservedHost(url.hostname)
  );
}

function checkUnknownKeys(value, allowed, path, issues) {
  let unknown = false;
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) unknown = true;
  }
  if (unknown) issues.push(`${path}: campo desconocido`);
}

function validateSource(source, issues) {
  if (!isPlainObject(source)) {
    issues.push("$.source: debe ser un objeto");
    return null;
  }
  checkUnknownKeys(source, SOURCE_KEYS, "$.source", issues);
  if (typeof source.id !== "string" || !ID_PATTERN.test(source.id) || source.id.length > 64) {
    issues.push("$.source.id: debe ser identificador sintético en minúsculas");
  }
  if (!isCleanText(source.name, 120)) {
    issues.push("$.source.name: debe ser texto limpio no vacío");
  }
  if (source.kind !== "synthetic") {
    issues.push("$.source.kind: debe ser synthetic");
  }
  if (!isReservedUrl(source.baseUrl)) {
    issues.push("$.source.baseUrl: debe ser URL http(s) sin credenciales en dominio reservado");
  }
  return {
    id: source.id,
    name: source.name,
    kind: source.kind,
    baseUrl: source.baseUrl,
  };
}

function validateItem(entry, index, seenIds, issues) {
  const path = `items[${index}]`;
  if (!isPlainObject(entry)) {
    issues.push(`${path}: debe ser un objeto`);
    return null;
  }
  checkUnknownKeys(entry, ITEM_KEYS, path, issues);

  const itemIdValid =
    typeof entry.itemId === "string" &&
    ITEM_ID_PATTERN.test(entry.itemId);
  if (!itemIdValid) {
    issues.push(`${path}.itemId: debe ser identificador sintético`);
  } else if (seenIds.has(entry.itemId)) {
    issues.push(`${path}.itemId: duplicado en el lote`);
  } else {
    seenIds.add(entry.itemId);
  }

  if (!isCleanText(entry.title, 200)) {
    issues.push(`${path}.title: debe ser texto limpio no vacío`);
  }
  if (!isCleanText(entry.summary, 1000)) {
    issues.push(`${path}.summary: debe ser texto limpio no vacío`);
  }
  if (!isValidIsoDate(entry.publishedAt)) {
    issues.push(`${path}.publishedAt: debe ser fecha YYYY-MM-DD válida`);
  }
  if (!isReservedUrl(entry.url)) {
    issues.push(`${path}.url: debe ser URL http(s) sin credenciales en dominio reservado`);
  }
  if (entry.organization !== undefined && !isCleanText(entry.organization, 160)) {
    issues.push(`${path}.organization: debe ser texto limpio no vacío`);
  }

  return {
    itemId: itemIdValid ? entry.itemId : null,
    title: entry.title,
    summary: entry.summary,
    publishedAt: entry.publishedAt,
    url: entry.url,
    organization: entry.organization ?? null,
  };
}

export function parseSyntheticBatch(input) {
  const issues = [];
  if (!isPlainObject(input)) {
    return { ok: false, issues: ["$: debe ser un objeto"] };
  }
  const rootKeys = new Set(["schema", "source", "items"]);
  checkUnknownKeys(input, rootKeys, "$", issues);
  if (input.schema !== SCHEMA) {
    issues.push("$.schema: debe ser brechasrd.phase3.synthetic.v1");
  }
  const source = validateSource(input.source, issues);
  const items = [];
  if (!Array.isArray(input.items) || input.items.length === 0) {
    issues.push("$.items: debe ser un arreglo no vacío");
  } else {
    const seenIds = new Set();
    input.items.forEach((entry, index) => {
      const item = validateItem(entry, index, seenIds, issues);
      if (item) items.push(item);
    });
  }

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, source, items };
}
