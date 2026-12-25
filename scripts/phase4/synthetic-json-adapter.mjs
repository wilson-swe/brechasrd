import {
  ADAPTER_CONTRACT_VERSION,
  CANDIDATE_SCHEMA,
  defineAdapter,
  PHASE3_SYNTHETIC_SCHEMA,
} from "./contract.mjs";

const ADAPTER_ID = "synthetic-json";
const INPUT_SCHEMA = "brechasrd.phase4.synthetic-json.v1";
const RECENCY_WINDOW_DAYS = 30;
const MAX_ITEMS = 100;
const MAX_EVIDENCE = 10;
const MAX_URL = 2048;
const MAX_SOURCE_ID = 64;
const MAX_SOURCE_NAME = 120;
const MAX_ITEM_ID = 80;
const MAX_TITLE = 200;
const MAX_SUMMARY = 1000;
const MAX_ORGANIZATION = 160;
const DAY_MS = 86400000;

const ROOT_KEYS = new Set(["schema", "source", "items"]);
const SOURCE_KEYS = new Set(["id", "name", "kind", "baseUrl"]);
const ITEM_KEYS = new Set([
  "itemId",
  "title",
  "summary",
  "publishedAt",
  "url",
  "organization",
  "evidence",
]);
const OPTIONS_KEYS = new Set(["now"]);
const SOURCE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ITEM_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CLEAN_CONTROL_PATTERN = /[\u0000-\u001f\u007f]/;

const URL_MESSAGE =
  "debe ser URL http(s) sin credenciales en dominio reservado (máx. 2048)";

function isPlainObject(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isCleanText(value, maxLength) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= maxLength &&
    value.trim() === value &&
    !CLEAN_CONTROL_PATTERN.test(value)
  );
}

function isValidIsoDate(value) {
  if (typeof value !== "string" || value.length !== 10 || !ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function dayNumber(value) {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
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
    value.length > MAX_URL ||
    CLEAN_CONTROL_PATTERN.test(value) ||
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

function validateSource(entry, issues) {
  if (!isPlainObject(entry)) {
    issues.push("$.source: debe ser un objeto");
    return null;
  }
  checkUnknownKeys(entry, SOURCE_KEYS, "$.source", issues);
  if (
    typeof entry.id !== "string" ||
    entry.id.length === 0 ||
    entry.id.length > MAX_SOURCE_ID ||
    !SOURCE_ID_PATTERN.test(entry.id)
  ) {
    issues.push("$.source.id: debe ser identificador sintético en minúsculas");
  }
  if (!isCleanText(entry.name, MAX_SOURCE_NAME)) {
    issues.push("$.source.name: debe ser texto limpio no vacío (máx. 120)");
  }
  if (entry.kind !== "synthetic") {
    issues.push("$.source.kind: debe ser synthetic");
  }
  if (!isReservedUrl(entry.baseUrl)) {
    issues.push(`$.source.baseUrl: ${URL_MESSAGE}`);
  }
  return {
    id: entry.id,
    name: entry.name,
    kind: entry.kind,
    baseUrl: entry.baseUrl,
  };
}

function validateEvidence(entry, path, issues) {
  if (entry.evidence === undefined) return [];
  if (!Array.isArray(entry.evidence) || entry.evidence.length > MAX_EVIDENCE) {
    issues.push(`${path}.evidence: debe ser un arreglo de hasta 10 URLs seguras`);
    return [];
  }
  const evidence = [];
  entry.evidence.forEach((url, index) => {
    if (!isReservedUrl(url)) {
      issues.push(`${path}.evidence[${index}]: ${URL_MESSAGE}`);
    } else {
      evidence.push(url);
    }
  });
  return evidence;
}

function validateItem(entry, index, seenIds, nowInfo, sourceId, issues) {
  const path = `$.items[${index}]`;
  if (!isPlainObject(entry)) {
    issues.push(`${path}: debe ser un objeto`);
    return null;
  }
  checkUnknownKeys(entry, ITEM_KEYS, path, issues);

  const itemIdValid =
    typeof entry.itemId === "string" &&
    entry.itemId.length > 0 &&
    entry.itemId.length <= MAX_ITEM_ID &&
    ITEM_ID_PATTERN.test(entry.itemId);
  if (!itemIdValid) {
    issues.push(`${path}.itemId: debe ser identificador sintético estable`);
  } else if (seenIds.has(entry.itemId)) {
    issues.push(`${path}.itemId: duplicado en el lote`);
  } else {
    seenIds.add(entry.itemId);
  }

  if (!isCleanText(entry.title, MAX_TITLE)) {
    issues.push(`${path}.title: debe ser texto limpio no vacío (máx. 200)`);
  }
  if (!isCleanText(entry.summary, MAX_SUMMARY)) {
    issues.push(`${path}.summary: debe ser texto limpio no vacío (máx. 1000)`);
  }
  const publishedAtValid = isValidIsoDate(entry.publishedAt);
  if (!publishedAtValid) {
    issues.push(`${path}.publishedAt: debe ser fecha YYYY-MM-DD válida`);
  } else if (nowInfo.valid) {
    const ageDays = nowInfo.day - dayNumber(entry.publishedAt);
    if (ageDays < 0) {
      issues.push(`${path}.publishedAt: fecha futura rechazada (posterior al reloj)`);
    } else if (ageDays > RECENCY_WINDOW_DAYS) {
      issues.push(
        `${path}.publishedAt: fecha antigua rechazada (fuera de la ventana de 30 días)`,
      );
    }
  }
  if (!isReservedUrl(entry.url)) {
    issues.push(`${path}.url: ${URL_MESSAGE}`);
  }
  if (entry.organization !== undefined && !isCleanText(entry.organization, MAX_ORGANIZATION)) {
    issues.push(`${path}.organization: debe ser texto limpio no vacío (máx. 160)`);
  }
  const evidence = validateEvidence(entry, path, issues);

  return {
    itemId: entry.itemId,
    title: entry.title,
    summary: entry.summary,
    publishedAt: entry.publishedAt,
    url: entry.url,
    organization: entry.organization,
    evidence,
    sourceId,
  };
}

function validateOptions(options, issues) {
  if (!isPlainObject(options)) {
    issues.push("options: debe ser un objeto con reloj explícito now");
    return { valid: false, now: null, day: null };
  }
  checkUnknownKeys(options, OPTIONS_KEYS, "options", issues);
  if (!isValidIsoDate(options.now)) {
    issues.push("options.now: reloj explícito requerido como fecha YYYY-MM-DD válida");
    return { valid: false, now: null, day: null };
  }
  return { valid: true, now: options.now, day: dayNumber(options.now) };
}

function failure(issues) {
  return {
    ok: false,
    contract: ADAPTER_CONTRACT_VERSION,
    adapterId: ADAPTER_ID,
    issues,
  };
}

function collectSyntheticJson(input, options) {
  const issues = [];
  const nowInfo = validateOptions(options, issues);
  let source = null;
  const rawItems = [];

  if (!isPlainObject(input)) {
    issues.push("$: debe ser un objeto");
  } else {
    checkUnknownKeys(input, ROOT_KEYS, "$", issues);
    if (input.schema !== INPUT_SCHEMA) {
      issues.push(`$.schema: debe ser ${INPUT_SCHEMA}`);
    }
    source = validateSource(input.source, issues);
    if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > MAX_ITEMS) {
      issues.push("$.items: debe ser un arreglo no vacío (máx. 100)");
    } else {
      const seenIds = new Set();
      input.items.forEach((entry, index) => {
        const item = validateItem(
          entry,
          index,
          seenIds,
          nowInfo,
          source?.id,
          issues,
        );
        if (item) rawItems.push(item);
      });
    }
  }

  if (issues.length > 0) return failure(issues);

  const items = rawItems.map((item) => ({
    itemId: item.itemId,
    sourceId: source.id,
    title: item.title,
    summary: item.summary,
    organization: item.organization ?? null,
    publishedAt: item.publishedAt,
    url: item.url,
    evidence: [...item.evidence],
    provenance: {
      contract: ADAPTER_CONTRACT_VERSION,
      adapterId: ADAPTER_ID,
      inputSchema: INPUT_SCHEMA,
      sourceId: source.id,
      sourceBaseUrl: source.baseUrl,
      originalUrl: item.url,
      originalPublishedAt: item.publishedAt,
      evaluatedAt: nowInfo.now,
    },
  }));

  const phase3Items = rawItems.map((item) => {
    const projected = {
      itemId: item.itemId,
      title: item.title,
      summary: item.summary,
      publishedAt: item.publishedAt,
      url: item.url,
    };
    if (item.organization !== undefined) {
      projected.organization = item.organization;
    }
    return projected;
  });

  return {
    ok: true,
    contract: ADAPTER_CONTRACT_VERSION,
    adapterId: ADAPTER_ID,
    schema: CANDIDATE_SCHEMA,
    evaluatedAt: nowInfo.now,
    source: {
      id: source.id,
      name: source.name,
      kind: source.kind,
      baseUrl: source.baseUrl,
    },
    items,
    phase3Fixture: {
      schema: PHASE3_SYNTHETIC_SCHEMA,
      source: {
        id: source.id,
        name: source.name,
        kind: source.kind,
        baseUrl: source.baseUrl,
      },
      items: phase3Items,
    },
    issues: [],
  };
}

export const syntheticJsonAdapter = defineAdapter({
  id: ADAPTER_ID,
  kind: "synthetic",
  inputSchema: INPUT_SCHEMA,
  profile: {
    mode: "offline-pure",
    network: false,
    recencyWindowDays: RECENCY_WINDOW_DAYS,
  },
  collect: collectSyntheticJson,
});
