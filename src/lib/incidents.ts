import rawIncidents from "../data/incidents.json" with { type: "json" };

export type IncidentStatus = "verificado" | "en-verificacion" | "no-verificado";

export const STATUS_LABELS: Record<IncidentStatus, string> = {
  verificado: "Verificado",
  "en-verificacion": "En verificación",
  "no-verificado": "No verificado",
};

const STATUS_VALUES = new Set<string>(Object.keys(STATUS_LABELS));

export interface IncidentSource {
  label: string;
  url: string;
}

export interface Incident {
  slug: string;
  organization: string;
  title: string;
  incidentDate: string;
  publishedDate: string;
  summary: string;
  sector: string;
  type: string;
  status: IncidentStatus;
  publicAlertId?: string;
  organizationKind?: "empresa" | "institucion";
  risk?: "bajo" | "medio" | "alto" | "muy-alto";
  affectedPeople?: number;
  compromisedData: string[];
  sources: IncidentSource[];
}

export interface IncidentFilters {
  query?: string;
  sector?: string;
  type?: string;
  status?: IncidentStatus | "";
  from?: string;
  to?: string;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PUBLIC_ALERT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const INCIDENT_KEYS = new Set([
  "slug",
  "organization",
  "title",
  "incidentDate",
  "publishedDate",
  "summary",
  "sector",
  "type",
  "status",
  "publicAlertId",
  "organizationKind",
  "risk",
  "affectedPeople",
  "compromisedData",
  "sources",
]);

const SOURCE_KEYS = new Set(["label", "url"]);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isCleanString(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.trim() === value
  );
}

export function isValidPublicAlertId(value: unknown): value is string {
  return isCleanString(value) && PUBLIC_ALERT_ID_PATTERN.test(value);
}

export function isValidIsoDate(value: unknown): value is string {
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

export function isValidSourceUrl(value: unknown): value is string {
  if (!isCleanString(value) || /\s/.test(value)) return false;
  // WHATWG normalizes backslashes as slashes in paths; reject them only in the raw authority.
  if (!/^https?:\/\/[^/?#\\]+(?:[/?#]|$)/i.test(value)) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    (url.protocol === "http:" || url.protocol === "https:") &&
    url.hostname.length > 0 && !url.username && !url.password
  );
}

function validateIncident(
  entry: unknown,
  index: number,
  seenSlugs: Set<string>,
  seenPublicAlertIds: Set<string>,
  issues: string[],
): Incident | null {
  const path = `[${index}]`;
  if (!isPlainObject(entry)) {
    issues.push(`${path}: expected an object`);
    return null;
  }

  const startIssues = issues.length;

  for (const key of Object.keys(entry)) {
    if (!INCIDENT_KEYS.has(key)) {
      issues.push(`${path}.${key}: unknown field`);
    }
  }

  const slug = entry.slug;
  if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) {
    issues.push(
      `${path}.slug: must be lowercase kebab-case (letters, digits, single hyphens)`,
    );
  } else {
    if (seenSlugs.has(slug)) {
      issues.push(`${path}.slug: duplicate slug "${slug}"`);
    } else {
      seenSlugs.add(slug);
    }
  }

  for (const field of [
    "organization",
    "title",
    "summary",
    "sector",
    "type",
  ] as const) {
    if (!isCleanString(entry[field])) {
      issues.push(
        `${path}.${field}: must be a non-empty string without surrounding whitespace`,
      );
    }
  }

  const incidentDate = entry.incidentDate;
  const publishedDate = entry.publishedDate;
  const validIncidentDate = isValidIsoDate(incidentDate);
  if (!validIncidentDate) {
    issues.push(
      `${path}.incidentDate: must be a valid date in YYYY-MM-DD format`,
    );
  }
  const validPublishedDate = isValidIsoDate(publishedDate);
  if (!validPublishedDate) {
    issues.push(
      `${path}.publishedDate: must be a valid date in YYYY-MM-DD format`,
    );
  } else if (
    validIncidentDate &&
    typeof publishedDate === "string" &&
    typeof incidentDate === "string" &&
    publishedDate < incidentDate
  ) {
    issues.push(
      `${path}.publishedDate: must not be earlier than incidentDate`,
    );
  }

  const organizationKind = entry.organizationKind;
  if (organizationKind !== undefined && organizationKind !== "empresa" && organizationKind !== "institucion") issues.push(`${path}.organizationKind: invalid organization category`);
  const risk = entry.risk;
  if (risk !== undefined && risk !== "bajo" && risk !== "medio" && risk !== "alto" && risk !== "muy-alto") issues.push(`${path}.risk: invalid risk`);
  const status = entry.status;
  if (typeof status !== "string" || !STATUS_VALUES.has(status)) {
    issues.push(
      `${path}.status: must be one of "verificado", "en-verificacion", "no-verificado"`,
    );
  }

  const publicAlertId = entry.publicAlertId;
  if (publicAlertId === undefined) {
    if (status === "en-verificacion" || status === "no-verificado") {
      issues.push(`${path}.publicAlertId: required for nonverified incidents`);
    }
  } else if (!isValidPublicAlertId(publicAlertId)) {
    issues.push(`${path}.publicAlertId: must be a lowercase UUIDv4`);
  } else if (seenPublicAlertIds.has(publicAlertId)) {
    issues.push(`${path}.publicAlertId: duplicate ID`);
  } else {
    seenPublicAlertIds.add(publicAlertId);
  }

  const affectedPeople = entry.affectedPeople;
  if (
    affectedPeople !== undefined &&
    !(
      typeof affectedPeople === "number" &&
      Number.isInteger(affectedPeople) &&
      affectedPeople >= 0
    )
  ) {
    issues.push(
      `${path}.affectedPeople: must be a non-negative integer when present`,
    );
  }

  const compromisedData = entry.compromisedData;
  if (!Array.isArray(compromisedData) || compromisedData.length === 0) {
    issues.push(
      `${path}.compromisedData: must be a non-empty array of strings`,
    );
  } else {
    const seenData = new Set<string>();
    compromisedData.forEach((item, itemIndex) => {
      if (!isCleanString(item)) {
        issues.push(
          `${path}.compromisedData[${itemIndex}]: must be a non-empty string without surrounding whitespace`,
        );
      } else if (seenData.has(item)) {
        issues.push(
          `${path}.compromisedData[${itemIndex}]: duplicate value "${item}"`,
        );
      } else {
        seenData.add(item);
      }
    });
  }

  const sources = entry.sources;
  if (!Array.isArray(sources) || sources.length === 0) {
    issues.push(`${path}.sources: must be a non-empty array of sources`);
  } else {
    sources.forEach((source, sourceIndex) => {
      const sourcePath = `${path}.sources[${sourceIndex}]`;
      if (!isPlainObject(source)) {
        issues.push(`${sourcePath}: expected an object with label and url`);
        return;
      }
      for (const key of Object.keys(source)) {
        if (!SOURCE_KEYS.has(key)) {
          issues.push(`${sourcePath}.${key}: unknown field`);
        }
      }
      if (!isCleanString(source.label)) {
        issues.push(
          `${sourcePath}.label: must be a non-empty string without surrounding whitespace`,
        );
      }
      if (!isValidSourceUrl(source.url)) {
        issues.push(
          `${sourcePath}.url: must be an absolute http or https URL`,
        );
      }
    });
  }

  if (issues.length > startIssues) return null;

  const incident: Incident = {
    slug: slug as string,
    organization: entry.organization as string,
    title: entry.title as string,
    incidentDate: incidentDate as string,
    publishedDate: publishedDate as string,
    summary: entry.summary as string,
    sector: entry.sector as string,
    type: entry.type as string,
    status: status as IncidentStatus,
    ...(typeof publicAlertId === "string" && { publicAlertId }),
    ...(organizationKind !== undefined && { organizationKind: organizationKind as Incident["organizationKind"] }),
    ...(risk !== undefined && { risk: risk as Incident["risk"] }),
    compromisedData: [...(compromisedData as string[])],
    sources: (sources as IncidentSource[]).map((source) => ({
      label: source.label,
      url: source.url,
    })),
  };
  if (typeof affectedPeople === "number") {
    incident.affectedPeople = affectedPeople;
  }
  return incident;
}

function compareIncidents(a: Incident, b: Incident): number {
  return (
    b.incidentDate.localeCompare(a.incidentDate) ||
    b.publishedDate.localeCompare(a.publishedDate) ||
    a.slug.localeCompare(b.slug)
  );
}

export function parseIncidents(input: unknown): Incident[] {
  if (!Array.isArray(input)) {
    throw new Error("Invalid incident data: $: expected an array");
  }

  const issues: string[] = [];
  const seenSlugs = new Set<string>();
  const seenPublicAlertIds = new Set<string>();
  const parsed: Incident[] = [];

  (input as unknown[]).forEach((entry, index) => {
    const incident = validateIncident(entry, index, seenSlugs, seenPublicAlertIds, issues);
    if (incident) parsed.push(incident);
  });

  if (issues.length > 0) {
    throw new Error(`Invalid incident data: ${issues.join("; ")}`);
  }

  return parsed.sort(compareIncidents);
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase();
}

function validateFilterDate(
  value: string | undefined,
  field: "from" | "to",
): string | undefined {
  if (value === undefined) return undefined;
  if (!isValidIsoDate(value)) {
    throw new Error(
      `Invalid filter date: ${field} must be a valid date in YYYY-MM-DD format (received ${JSON.stringify(value)})`,
    );
  }
  return value;
}

export function filterIncidents(
  items: readonly Incident[],
  filters: IncidentFilters = {},
): Incident[] {
  const from = validateFilterDate(filters.from, "from");
  const to = validateFilterDate(filters.to, "to");
  const rawQuery = filters.query?.trim() ?? "";
  const query = rawQuery ? normalizeSearch(rawQuery) : "";
  const sector = filters.sector?.trim() ?? "";
  const type = filters.type?.trim() ?? "";
  const status = filters.status ?? "";

  return items.filter((incident) => {
    if (sector && incident.sector !== sector) return false;
    if (type && incident.type !== type) return false;
    if (status && incident.status !== status) return false;
    if (from && incident.incidentDate < from) return false;
    if (to && incident.incidentDate > to) return false;
    if (query) {
      const haystack = normalizeSearch(
        [
          incident.title,
          incident.organization,
          incident.summary,
          incident.sector,
          incident.type,
          ...incident.compromisedData,
        ].join("\n"),
      );
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export const incidents: Incident[] = parseIncidents(rawIncidents);
