import {
  isCleanString,
  isPlainObject,
  isValidIsoDate,
  isValidSourceUrl,
} from "./incidents.ts";
import { isSourceActive, type SourceGrant } from "./sources.ts";

export const MAX_FEED_BYTES = 512 * 1024;
export const MAX_TITLE_LENGTH = 300;
export const MAX_EXTERNAL_ID_LENGTH = 300;

export const BREACH_KEYWORDS = [
  "filtracion",
  "brecha",
  "ciberataque",
  "ataque cibernetico",
  "ataque informatico",
  "ransomware",
  "secuestro de informacion",
  "acceso no autorizado",
  "acceso indebido",
  "incidente de seguridad",
  "incidente cibernetico",
  "phishing",
  "hackeo",
  "hackers",
  "fuga de datos",
  "robo de datos",
  "robo de informacion",
  "robo de identidad",
  "suplantacion de identidad",
  "datos personales expuestos",
  "datos filtrados",
  "informacion comprometida",
  "vulnerabilidad",
  "vulnerabilidad critica",
  "malware",
  "spyware",
  "troyano",
  "estafa digital",
  "fraude digital",
  "ciberdelincuencia",
  "cibercrimen",
  "denegacion de servicio",
  "ddos",
] as const;

export interface FeedItem {
  externalId: string;
  title: string;
  url: string;
  publishedDate?: string;
}

export interface Lead {
  sourceId: string;
  externalId: string;
  title: string;
  url: string;
  publishedDate?: string;
}

export interface RequestState {
  requests: Record<string, Record<string, number>>;
}

export interface FeedResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}

export type FetchFeed = (
  url: string,
  init: { headers: Record<string, string>; redirect: "error" },
) => Promise<FeedResponse>;

const LEAD_KEYS = new Set([
  "sourceId",
  "externalId",
  "title",
  "url",
  "publishedDate",
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  ndash: "–",
  mdash: "—",
};

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase();
}

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code.startsWith("#")) {
      const hex = code[1] === "x" || code[1] === "X";
      const num = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isInteger(num) && num > 0 && num <= 0x10ffff
        ? String.fromCodePoint(num)
        : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

function cleanText(raw: string): string {
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const withoutTags = unwrapped.replace(/<[^>]*>/g, " ");
  return decodeEntities(withoutTags).replace(/\s+/g, " ").trim();
}

function truncate(value: string, limit: number): string {
  return value.length > limit ? value.slice(0, limit).trimEnd() : value;
}

function tagText(block: string, tag: string): string | undefined {
  const match = new RegExp(
    `<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`,
    "i",
  ).exec(block);
  if (!match) return undefined;
  const value = cleanText(match[1]);
  return value.length > 0 ? value : undefined;
}

function atomLink(block: string): string | undefined {
  const links = [...block.matchAll(/<link\b([^>]*)\/?>/gi)].map(
    (match) => match[1],
  );
  const picked =
    links.find((attributes) => /rel\s*=\s*["']alternate["']/i.test(attributes)) ??
    links.find((attributes) => !/\brel\s*=/i.test(attributes)) ??
    links[0];
  if (picked === undefined) return undefined;
  const href = /href\s*=\s*["']([^"']+)["']/i.exec(picked)?.[1];
  return href ? decodeEntities(href).trim() : undefined;
}

function rssLink(block: string): string | undefined {
  const text = tagText(block, "link");
  if (text && /^https?:\/\//i.test(text)) return text;
  return atomLink(block);
}

function feedDate(block: string): string | undefined {
  const raw =
    tagText(block, "pubDate") ??
    tagText(block, "published") ??
    tagText(block, "updated");
  if (raw === undefined) return undefined;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return undefined;
  const date = parsed.toISOString().slice(0, 10);
  return isValidIsoDate(date) ? date : undefined;
}

export function parseFeed(xml: string): FeedItem[] {
  if (typeof xml !== "string") {
    throw new Error("Invalid feed: expected a string");
  }
  if (new TextEncoder().encode(xml).length > MAX_FEED_BYTES) {
    throw new Error("Invalid feed: content exceeds the maximum size");
  }

  const blocks: Array<{ block: string; atom: boolean }> = [];
  for (const match of xml.matchAll(
    /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi,
  )) {
    blocks.push({ block: match[1], atom: false });
  }
  for (const match of xml.matchAll(
    /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi,
  )) {
    blocks.push({ block: match[1], atom: true });
  }
  if (blocks.length === 0) {
    if (/<html[\s>]/i.test(xml.slice(0, 1024))) {
      throw new Error("Invalid feed: content is not RSS or Atom");
    }
    return [];
  }

  const items: FeedItem[] = [];
  for (const { block, atom } of blocks) {
    const title = tagText(block, "title");
    const url = atom ? atomLink(block) : rssLink(block);
    if (title === undefined || url === undefined || !isValidSourceUrl(url)) {
      continue;
    }
    const rawId = tagText(block, "guid") ?? tagText(block, "id") ?? url;
    const externalId = truncate(rawId, MAX_EXTERNAL_ID_LENGTH);
    const item: FeedItem = {
      externalId: isCleanString(externalId) ? externalId : url,
      title: truncate(title, MAX_TITLE_LENGTH),
      url,
    };
    const publishedDate = feedDate(block);
    if (publishedDate !== undefined) item.publishedDate = publishedDate;
    items.push(item);
  }
  return items;
}

export function selectBreachLeads(
  items: readonly FeedItem[],
  sourceId: string,
  keywords: readonly string[] = BREACH_KEYWORDS,
): Lead[] {
  if (!isCleanString(sourceId)) {
    throw new Error(
      "Invalid lead data: sourceId must be a non-empty string without surrounding whitespace",
    );
  }
  const normalizedKeywords = keywords
    .map(normalizeText)
    .filter((keyword) => keyword.length > 0);
  const leads: Lead[] = [];
  for (const item of items) {
    const haystack = normalizeText(item.title);
    if (!normalizedKeywords.some((keyword) => haystack.includes(keyword))) {
      continue;
    }
    const lead: Lead = {
      sourceId,
      externalId: item.externalId,
      title: item.title,
      url: item.url,
    };
    if (item.publishedDate !== undefined) {
      lead.publishedDate = item.publishedDate;
    }
    leads.push(lead);
  }
  return leads;
}

export function parseLeads(input: unknown): Lead[] {
  if (!Array.isArray(input)) {
    throw new Error("Invalid lead data: $: expected an array");
  }
  const issues: string[] = [];
  const parsed: Lead[] = [];
  (input as unknown[]).forEach((entry, index) => {
    const path = `[${index}]`;
    if (!isPlainObject(entry)) {
      issues.push(`${path}: expected an object`);
      return;
    }
    const startIssues = issues.length;
    for (const key of Object.keys(entry)) {
      if (!LEAD_KEYS.has(key)) issues.push(`${path}.${key}: unknown field`);
    }
    for (const field of ["sourceId", "externalId", "title"] as const) {
      if (!isCleanString(entry[field])) {
        issues.push(
          `${path}.${field}: must be a non-empty string without surrounding whitespace`,
        );
      }
    }
    if (!isValidSourceUrl(entry.url)) {
      issues.push(`${path}.url: must be an absolute http or https URL`);
    }
    if (
      entry.publishedDate !== undefined &&
      !isValidIsoDate(entry.publishedDate)
    ) {
      issues.push(
        `${path}.publishedDate: must be a valid date in YYYY-MM-DD format`,
      );
    }
    if (issues.length > startIssues) return;
    const lead: Lead = {
      sourceId: entry.sourceId as string,
      externalId: entry.externalId as string,
      title: entry.title as string,
      url: entry.url as string,
    };
    if (entry.publishedDate !== undefined) {
      lead.publishedDate = entry.publishedDate as string;
    }
    parsed.push(lead);
  });
  if (issues.length > 0) {
    throw new Error(`Invalid lead data: ${issues.join("; ")}`);
  }
  return parsed;
}

export function mergeLeads(
  existing: readonly Lead[],
  incoming: readonly Lead[],
): Lead[] {
  const merged: Lead[] = [];
  const seenKeys = new Set<string>();
  const seenUrls = new Set<string>();
  for (const lead of [...existing, ...incoming]) {
    const key = `${lead.sourceId}\u0000${lead.externalId}`;
    const urlKey = `${lead.sourceId}\u0000${lead.url}`;
    if (seenKeys.has(key) || seenUrls.has(urlKey)) continue;
    seenKeys.add(key);
    seenUrls.add(urlKey);
    merged.push({ ...lead });
  }
  return merged;
}

export function parseRequestState(input: unknown): RequestState {
  if (!isPlainObject(input)) {
    throw new Error("Invalid request state: $: expected an object");
  }
  const issues: string[] = [];
  const requests: Record<string, Record<string, number>> = {};
  for (const key of Object.keys(input)) {
    if (key !== "requests") issues.push(`$.${key}: unknown field`);
  }
  const requestsInput = input.requests;
  if (!isPlainObject(requestsInput)) {
    issues.push("$.requests: must be an object");
  } else {
    for (const [date, counts] of Object.entries(requestsInput)) {
      if (!isValidIsoDate(date)) {
        issues.push(`$.requests.${date}: invalid date`);
        continue;
      }
      if (!isPlainObject(counts)) {
        issues.push(`$.requests.${date}: must be an object`);
        continue;
      }
      const clean: Record<string, number> = {};
      for (const [sourceId, count] of Object.entries(counts)) {
        if (
          typeof count === "number" &&
          Number.isInteger(count) &&
          count >= 0
        ) {
          clean[sourceId] = count;
        } else {
          issues.push(
            `$.requests.${date}.${sourceId}: must be a non-negative integer`,
          );
        }
      }
      requests[date] = clean;
    }
  }
  if (issues.length > 0) {
    throw new Error(`Invalid request state: ${issues.join("; ")}`);
  }
  return { requests };
}

export function canRequestSource(
  state: RequestState,
  source: SourceGrant,
  today: string,
): boolean {
  if (!isValidIsoDate(today)) {
    throw new Error(
      `Invalid date: today must be a valid date in YYYY-MM-DD format (received ${JSON.stringify(today)})`,
    );
  }
  const used = state.requests[today]?.[source.id] ?? 0;
  return used < source.maxRequestsPerDay;
}

export function recordSourceRequest(
  state: RequestState,
  sourceId: string,
  today: string,
): RequestState {
  if (!isCleanString(sourceId)) {
    throw new Error(
      "Invalid request state: sourceId must be a non-empty string without surrounding whitespace",
    );
  }
  if (!isValidIsoDate(today)) {
    throw new Error(
      `Invalid date: today must be a valid date in YYYY-MM-DD format (received ${JSON.stringify(today)})`,
    );
  }
  const forDate = { ...(state.requests[today] ?? {}) };
  const previous = forDate[sourceId];
  forDate[sourceId] = typeof previous === "number" ? previous + 1 : 1;
  return { requests: { ...state.requests, [today]: forDate } };
}

export async function fetchSourceLeads(
  source: SourceGrant,
  fetchImpl: FetchFeed,
  today: string,
  keywords: readonly string[] = BREACH_KEYWORDS,
): Promise<Lead[]> {
  if (!isValidIsoDate(today)) {
    throw new Error(
      `Invalid date: today must be a valid date in YYYY-MM-DD format (received ${JSON.stringify(today)})`,
    );
  }
  if (!isSourceActive(source, today)) {
    throw new Error(
      `Source "${source.id}" has an expired or inactive grant on ${today}`,
    );
  }
  if (
    !isValidSourceUrl(source.endpoint) ||
    new URL(source.endpoint).protocol !== "https:"
  ) {
    throw new Error(
      `Source "${source.id}" endpoint must be an absolute https URL`,
    );
  }
  const response = await fetchImpl(source.endpoint, {
    headers: {
      accept:
        "application/rss+xml, application/atom+xml, application/xml, text/xml",
    },
    redirect: "error",
  });
  if (!response.ok) {
    throw new Error(
      `Source "${source.id}" responded with HTTP ${response.status}`,
    );
  }
  const body = await response.text();
  return selectBreachLeads(parseFeed(body), source.id, keywords);
}
