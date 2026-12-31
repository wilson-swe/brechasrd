import type { Incident, IncidentStatus } from "../lib/incidents";

export type OrganizationKind = "empresa" | "institucion";
export type RiskLevel = "bajo" | "medio" | "alto" | "muy-alto";
export type RegistryView = "brechas" | "empresas" | "instituciones";

export interface RegistryIncident extends Incident {
  organizationKind?: OrganizationKind;
  risk?: RiskLevel;
}

export interface RegistryFilters {
  query?: string;
  sector?: string;
  type?: string;
  status?: IncidentStatus | "";
  from?: string;
  to?: string;
  view?: RegistryView;
}

export interface RegistrySearchable {
  slug: string;
  organization: string;
  title: string;
  incidentDate: string;
  summary: string;
  sector: string;
  type: string;
  status: IncidentStatus;
  compromisedData: readonly string[];
}

export interface PublicIncidentRecord {
  slug: string;
  organization: string;
  organizationKind?: OrganizationKind;
  title: string;
  incidentDate: string;
  summary: string;
  sector: string;
  type: string;
  status: IncidentStatus;
  risk?: RiskLevel;
  compromisedData: string[];
}

export const ORGANIZATION_KIND_LABELS: Record<OrganizationKind, string> = {
  empresa: "Empresa",
  institucion: "Institución",
};

export const RISK_LABELS: Record<RiskLevel, string> = {
  bajo: "Bajo",
  medio: "Medio",
  alto: "Alto",
  "muy-alto": "Muy alto",
};

export const RISK_UNEVALUATED_LABEL = "No evaluado";
export const ORGANIZATION_UNEVALUATED_LABEL = "No evaluado";

export const REGISTRY_VIEWS: readonly { id: RegistryView; label: string }[] = [
  { id: "brechas", label: "Brechas" },
  { id: "empresas", label: "Empresas" },
  { id: "instituciones", label: "Instituciones" },
];

export const EMPTY_STATE_BY_VIEW: Record<
  RegistryView,
  { title: string; detail: string }
> = {
  brechas: {
    title: "Aún no hay incidentes publicados",
    detail: "El registro solo muestra casos sustentados por fuentes verificables.",
  },
  empresas: {
    title: "Aún no hay casos publicados de empresas",
    detail: "El registro solo muestra casos sustentados por fuentes verificables.",
  },
  instituciones: {
    title: "Aún no hay casos publicados de instituciones",
    detail: "El registro solo muestra casos sustentados por fuentes verificables.",
  },
};

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SHORT_MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sept",
  "oct",
  "nov",
  "dic",
];

function isOrganizationKind(value: unknown): value is OrganizationKind {
  return value === "empresa" || value === "institucion";
}

function isRiskLevel(value: unknown): value is RiskLevel {
  return (
    value === "bajo" ||
    value === "medio" ||
    value === "alto" ||
    value === "muy-alto"
  );
}

function readMetadata(incident: object): {
  organizationKind?: unknown;
  risk?: unknown;
} {
  return incident as { organizationKind?: unknown; risk?: unknown };
}

export function getOrganizationKind(
  incident: object,
): OrganizationKind | undefined {
  const value = readMetadata(incident).organizationKind;
  return isOrganizationKind(value) ? value : undefined;
}

export function getRisk(incident: object): RiskLevel | undefined {
  const value = readMetadata(incident).risk;
  return isRiskLevel(value) ? value : undefined;
}

export function organizationKindLabel(
  kind: OrganizationKind | undefined,
): string {
  return kind ? ORGANIZATION_KIND_LABELS[kind] : ORGANIZATION_UNEVALUATED_LABEL;
}

export function riskLabel(risk: RiskLevel | undefined): string {
  return risk ? RISK_LABELS[risk] : RISK_UNEVALUATED_LABEL;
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

export function formatIncidentDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-").map(Number);
  const monthName = SHORT_MONTHS[month - 1];
  if (!monthName) return isoDate;
  return `${day} ${monthName} ${year}`;
}

export function toRegistryIncident(incident: Incident): RegistryIncident {
  const copy: RegistryIncident = {
    slug: incident.slug,
    organization: incident.organization,
    title: incident.title,
    incidentDate: incident.incidentDate,
    publishedDate: incident.publishedDate,
    summary: incident.summary,
    sector: incident.sector,
    type: incident.type,
    status: incident.status,
    compromisedData: [...incident.compromisedData],
    sources: incident.sources.map((source) => ({
      label: source.label,
      url: source.url,
    })),
  };
  if (incident.affectedPeople !== undefined) {
    copy.affectedPeople = incident.affectedPeople;
  }
  const organizationKind = getOrganizationKind(incident);
  if (organizationKind) copy.organizationKind = organizationKind;
  const risk = getRisk(incident);
  if (risk) copy.risk = risk;
  return copy;
}

export function toPublicIncidents(
  items: readonly Incident[],
): RegistryIncident[] {
  return items
    .filter((incident) => incident.status === "verificado")
    .map(toRegistryIncident);
}

export function toClientRecords(
  items: readonly RegistrySearchable[],
): PublicIncidentRecord[] {
  return items
    .filter((incident) => incident.status === "verificado")
    .map((incident) => {
      const record: PublicIncidentRecord = {
        slug: incident.slug,
        organization: incident.organization,
        title: incident.title,
        incidentDate: incident.incidentDate,
        summary: incident.summary,
        sector: incident.sector,
        type: incident.type,
        status: incident.status,
        compromisedData: [...incident.compromisedData],
      };
      const organizationKind = getOrganizationKind(incident);
      if (organizationKind) record.organizationKind = organizationKind;
      const risk = getRisk(incident);
      if (risk) record.risk = risk;
      return record;
    });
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

export function filterRegistryIncidents<T extends RegistrySearchable>(
  items: readonly T[],
  filters: RegistryFilters = {},
): T[] {
  const from = validateFilterDate(filters.from, "from");
  const to = validateFilterDate(filters.to, "to");
  const rawQuery = filters.query?.trim() ?? "";
  const query = rawQuery ? normalizeSearch(rawQuery) : "";
  const sector = filters.sector?.trim() ?? "";
  const type = filters.type?.trim() ?? "";
  const status = filters.status ?? "";
  const view = filters.view ?? "brechas";

  return items.filter((incident) => {
    if (view === "empresas" && getOrganizationKind(incident) !== "empresa") {
      return false;
    }
    if (
      view === "instituciones" &&
      getOrganizationKind(incident) !== "institucion"
    ) {
      return false;
    }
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

const FEATURED_LIMIT = 4;

export function featuredIncidents<T extends Incident>(
  items: readonly T[],
): { kind: "severe" | "latest"; incidents: T[] } | undefined {
  const verified = items.filter((incident) => incident.status === "verificado");
  if (!verified.length) return undefined;

  const severe = verified
    .filter((incident) => {
      const risk = getRisk(incident);
      return risk === "alto" || risk === "muy-alto";
    })
    .sort(
      (a, b) =>
        Number(getRisk(b) === "muy-alto") - Number(getRisk(a) === "muy-alto") ||
        b.incidentDate.localeCompare(a.incidentDate) ||
        a.slug.localeCompare(b.slug),
    );
  if (severe.length) {
    return { kind: "severe", incidents: severe.slice(0, FEATURED_LIMIT) };
  }

  const latest = verified.sort(
    (a, b) =>
      b.incidentDate.localeCompare(a.incidentDate) ||
      b.publishedDate.localeCompare(a.publishedDate) ||
      a.slug.localeCompare(b.slug),
  );
  return { kind: "latest", incidents: latest.slice(0, FEATURED_LIMIT) };
}
