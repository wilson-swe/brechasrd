import {
  isCleanString,
  isPlainObject,
  isValidIsoDate,
  isValidSourceUrl,
  parseIncidents,
  type Incident,
} from "./incidents.ts";
import {
  isSourceActive,
  parseSources,
  type CandidateField,
  type SourceGrant,
} from "./sources.ts";

export interface Candidate {
  sourceId: string;
  externalId: string;
  organization: string;
  organizationKind?: "empresa" | "institucion";
  incidentDate: string;
  sourceUrls: string[];
}

export const SELF_CHECK_ITEMS = [
  "fuente-primaria",
  "fechas-verificadas",
  "sin-datos-personales",
  "derecho-de-respuesta",
  "titular-proporcional",
] as const;

export type SelfCheckItem = (typeof SELF_CHECK_ITEMS)[number];

export const SELF_CHECK_LABELS: Record<SelfCheckItem, string> = {
  "fuente-primaria": "Fuente primaria verificada",
  "fechas-verificadas": "Fechas verificadas",
  "sin-datos-personales": "Sin datos personales ni material comprometido",
  "derecho-de-respuesta": "Derecho de respuesta solicitado o documentado",
  "titular-proporcional": "Titular proporcional y sin exagerar",
};

export type ReviewMode = "independent" | "solo";

export interface ReviewApproval {
  candidateKey: string;
  editor: string;
  reviewer: string;
  reviewMode: ReviewMode;
  selfCheck?: SelfCheckItem[];
  expiresAt: string;
  evidence: string;
  approvedIncident: Incident;
}

export interface IncidentProposal {
  candidateKey: string;
  incident: Incident;
}

export interface PublicationInput {
  sources: unknown;
  candidates: unknown;
  proposals: unknown;
  approvals: unknown;
  existing?: unknown;
  today: string;
}

const CANDIDATE_KEYS = new Set([
  "sourceId",
  "externalId",
  "organization",
  "organizationKind",
  "incidentDate",
  "sourceUrls",
]);
const APPROVAL_KEYS = new Set([
  "candidateKey",
  "editor",
  "reviewer",
  "reviewMode",
  "selfCheck",
  "expiresAt",
  "evidence",
  "approvedIncident",
]);
const SELF_CHECK_SET = new Set<string>(SELF_CHECK_ITEMS);
const PROPOSAL_KEYS = new Set(["candidateKey", "incident"]);

export function candidateKey(candidate: {
  sourceId: string;
  externalId: string;
}): string {
  return `${candidate.sourceId}:${candidate.externalId}`;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(",")}]`;
  }
  if (isPlainObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function parseIncidentValue(
  value: unknown,
  path: string,
  issues: string[],
): Incident | null {
  try {
    return parseIncidents([value])[0];
  } catch (error) {
    issues.push(
      `${path}: ${error instanceof Error ? error.message : "invalid incident"}`,
    );
    return null;
  }
}

export function parseCandidates(
  input: unknown,
  sources: readonly SourceGrant[],
  today: string,
): Candidate[] {
  if (!Array.isArray(input)) {
    throw new Error("Invalid candidate data: $: expected an array");
  }

  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const issues: string[] = [];
  const seenKeys = new Set<string>();
  const parsed: Candidate[] = [];

  (input as unknown[]).forEach((entry, index) => {
    const path = `[${index}]`;
    if (!isPlainObject(entry)) {
      issues.push(`${path}: expected an object`);
      return;
    }
    const startIssues = issues.length;

    for (const key of Object.keys(entry)) {
      if (!CANDIDATE_KEYS.has(key)) issues.push(`${path}.${key}: unknown field`);
    }

    const sourceId = entry.sourceId;
    let source: SourceGrant | undefined;
    if (!isCleanString(sourceId)) {
      issues.push(`${path}.sourceId: must be a non-empty string`);
    } else {
      source = sourceById.get(sourceId);
      if (!source) {
        issues.push(`${path}.sourceId: source "${sourceId}" is not approved`);
      } else if (!isSourceActive(source, today)) {
        issues.push(
          `${path}.sourceId: source "${sourceId}" has an expired or inactive grant on ${today}`,
        );
      }
    }

    const externalId = entry.externalId;
    if (!isCleanString(externalId)) {
      issues.push(`${path}.externalId: must be a non-empty string`);
    } else if (isCleanString(sourceId)) {
      const key = candidateKey({ sourceId, externalId });
      if (seenKeys.has(key)) {
        issues.push(`${path}.externalId: duplicate candidate "${key}"`);
      } else {
        seenKeys.add(key);
      }
    }

    if (!isCleanString(entry.organization)) {
      issues.push(
        `${path}.organization: must be a non-empty string without surrounding whitespace`,
      );
    }

    const organizationKind = entry.organizationKind;
    if (
      organizationKind !== undefined &&
      organizationKind !== "empresa" &&
      organizationKind !== "institucion"
    ) {
      issues.push(`${path}.organizationKind: invalid organization category`);
    }

    if (!isValidIsoDate(entry.incidentDate)) {
      issues.push(
        `${path}.incidentDate: must be a valid date in YYYY-MM-DD format`,
      );
    }

    const sourceUrls = entry.sourceUrls;
    if (!Array.isArray(sourceUrls) || sourceUrls.length === 0) {
      issues.push(
        `${path}.sourceUrls: must be a non-empty array of public source URLs`,
      );
    } else {
      const seenUrls = new Set<string>();
      (sourceUrls as unknown[]).forEach((url, urlIndex) => {
        if (!isValidSourceUrl(url)) {
          issues.push(
            `${path}.sourceUrls[${urlIndex}]: must be an absolute http or https URL`,
          );
        } else if (seenUrls.has(url)) {
          issues.push(
            `${path}.sourceUrls[${urlIndex}]: duplicate value "${url}"`,
          );
        } else {
          seenUrls.add(url);
        }
      });
    }

    if (source) {
      const presentFields: CandidateField[] = [
        "organization",
        "incidentDate",
        "sourceUrls",
      ];
      if (organizationKind !== undefined) presentFields.push("organizationKind");
      for (const field of presentFields) {
        if (!source.approvedFields.includes(field)) {
          issues.push(
            `${path}.${field}: field is not approved for this source`,
          );
        }
      }
    }

    if (issues.length > startIssues) return;

    const candidate: Candidate = {
      sourceId: sourceId as string,
      externalId: externalId as string,
      organization: entry.organization as string,
      incidentDate: entry.incidentDate as string,
      sourceUrls: [...(sourceUrls as string[])],
    };
    if (organizationKind !== undefined) {
      candidate.organizationKind = organizationKind as Candidate["organizationKind"];
    }
    parsed.push(candidate);
  });

  if (issues.length > 0) {
    throw new Error(`Invalid candidate data: ${issues.join("; ")}`);
  }

  return parsed;
}

export function parseApprovals(input: unknown): ReviewApproval[] {
  if (!Array.isArray(input)) {
    throw new Error("Invalid approval data: $: expected an array");
  }

  const issues: string[] = [];
  const seenKeys = new Set<string>();
  const parsed: ReviewApproval[] = [];

  (input as unknown[]).forEach((entry, index) => {
    const path = `[${index}]`;
    if (!isPlainObject(entry)) {
      issues.push(`${path}: expected an object`);
      return;
    }
    const startIssues = issues.length;

    for (const key of Object.keys(entry)) {
      if (!APPROVAL_KEYS.has(key)) issues.push(`${path}.${key}: unknown field`);
    }

    const key = entry.candidateKey;
    if (!isCleanString(key)) {
      issues.push(`${path}.candidateKey: must be a non-empty string`);
    } else if (seenKeys.has(key)) {
      issues.push(`${path}.candidateKey: duplicate candidate "${key}"`);
    } else {
      seenKeys.add(key);
    }

    for (const field of ["editor", "reviewer", "evidence"] as const) {
      if (!isCleanString(entry[field])) {
        issues.push(
          `${path}.${field}: must be a non-empty string without surrounding whitespace`,
        );
      }
    }
    const reviewMode = entry.reviewMode;
    const validReviewMode =
      reviewMode === "independent" || reviewMode === "solo";
    if (!validReviewMode) {
      issues.push(`${path}.reviewMode: must be "independent" or "solo"`);
    }

    let selfCheck: SelfCheckItem[] | undefined;
    if (reviewMode === "independent") {
      if (
        isCleanString(entry.editor) &&
        isCleanString(entry.reviewer) &&
        entry.editor === entry.reviewer
      ) {
        issues.push(`${path}.reviewer: must be independent from editor`);
      }
      if (entry.selfCheck !== undefined) {
        issues.push(`${path}.selfCheck: only allowed in solo review mode`);
      }
    } else if (reviewMode === "solo") {
      if (
        isCleanString(entry.editor) &&
        isCleanString(entry.reviewer) &&
        entry.editor !== entry.reviewer
      ) {
        issues.push(`${path}.reviewer: must match editor in solo review mode`);
      }
      const rawCheck = entry.selfCheck;
      if (rawCheck === undefined) {
        issues.push(`${path}.selfCheck: required in solo review mode`);
      } else if (!Array.isArray(rawCheck)) {
        issues.push(`${path}.selfCheck: must be an array of self-check items`);
      } else {
        let selfCheckOk = true;
        const seen = new Set<string>();
        rawCheck.forEach((item, itemIndex) => {
          if (typeof item !== "string" || !SELF_CHECK_SET.has(item)) {
            selfCheckOk = false;
            issues.push(
              `${path}.selfCheck[${itemIndex}]: unknown self-check item`,
            );
          } else if (seen.has(item)) {
            selfCheckOk = false;
            issues.push(
              `${path}.selfCheck[${itemIndex}]: duplicate value "${item}"`,
            );
          } else {
            seen.add(item);
          }
        });
        const missing = SELF_CHECK_ITEMS.filter((item) => !seen.has(item));
        if (missing.length > 0) {
          selfCheckOk = false;
          issues.push(
            `${path}.selfCheck: missing required self-check items: ${missing.join(", ")}`,
          );
        }
        if (selfCheckOk) {
          selfCheck = SELF_CHECK_ITEMS.filter((item) => seen.has(item));
        }
      }
    }

    if (!isValidIsoDate(entry.expiresAt)) {
      issues.push(
        `${path}.expiresAt: must be a valid date in YYYY-MM-DD format`,
      );
    }

    const approvedIncident = parseIncidentValue(
      entry.approvedIncident,
      `${path}.approvedIncident`,
      issues,
    );
    if (approvedIncident && approvedIncident.status !== "verificado") {
      issues.push(
        `${path}.approvedIncident.status: must be "verificado" before publication`,
      );
    }

    if (issues.length > startIssues || !approvedIncident) return;

    const approval: ReviewApproval = {
      candidateKey: key as string,
      editor: entry.editor as string,
      reviewer: entry.reviewer as string,
      reviewMode: reviewMode as ReviewMode,
      expiresAt: entry.expiresAt as string,
      evidence: entry.evidence as string,
      approvedIncident,
    };
    if (reviewMode === "solo" && selfCheck) {
      approval.selfCheck = selfCheck;
    }
    parsed.push(approval);
  });

  if (issues.length > 0) {
    throw new Error(`Invalid approval data: ${issues.join("; ")}`);
  }

  return parsed;
}

export function parseProposals(input: unknown): IncidentProposal[] {
  if (!Array.isArray(input)) {
    throw new Error("Invalid proposal data: $: expected an array");
  }

  const issues: string[] = [];
  const seenKeys = new Set<string>();
  const parsed: IncidentProposal[] = [];

  (input as unknown[]).forEach((entry, index) => {
    const path = `[${index}]`;
    if (!isPlainObject(entry)) {
      issues.push(`${path}: expected an object`);
      return;
    }
    const startIssues = issues.length;

    for (const key of Object.keys(entry)) {
      if (!PROPOSAL_KEYS.has(key)) issues.push(`${path}.${key}: unknown field`);
    }

    const key = entry.candidateKey;
    if (!isCleanString(key)) {
      issues.push(`${path}.candidateKey: must be a non-empty string`);
    } else if (seenKeys.has(key)) {
      issues.push(`${path}.candidateKey: duplicate candidate "${key}"`);
    } else {
      seenKeys.add(key);
    }

    const incident = parseIncidentValue(
      entry.incident,
      `${path}.incident`,
      issues,
    );

    if (issues.length > startIssues || !incident) return;

    parsed.push({ candidateKey: key as string, incident });
  });

  if (issues.length > 0) {
    throw new Error(`Invalid proposal data: ${issues.join("; ")}`);
  }

  return parsed;
}

export function publishReviewedCandidates(input: PublicationInput): Incident[] {
  if (!isValidIsoDate(input.today)) {
    throw new Error(
      `Invalid publication data: today must be a valid date in YYYY-MM-DD format (received ${JSON.stringify(input.today)})`,
    );
  }

  const sources = parseSources(input.sources);
  const candidates = parseCandidates(input.candidates, sources, input.today);
  const proposals = parseProposals(input.proposals);
  const approvals = parseApprovals(input.approvals);
  const existing = parseIncidents(input.existing ?? []);

  const candidateByKey = new Map(
    candidates.map((candidate) => [candidateKey(candidate), candidate]),
  );
  const approvalByKey = new Map(
    approvals.map((approval) => [approval.candidateKey, approval]),
  );
  const proposalKeys = new Set(proposals.map((proposal) => proposal.candidateKey));

  for (const approval of approvals) {
    if (!proposalKeys.has(approval.candidateKey)) {
      throw new Error(
        `Invalid publication data: approval references unknown candidate "${approval.candidateKey}"`,
      );
    }
  }

  const published: Incident[] = [];
  for (const proposal of proposals) {
    const candidate = candidateByKey.get(proposal.candidateKey);
    if (!candidate) {
      throw new Error(
        `Invalid publication data: candidate "${proposal.candidateKey}" is not in the proposed candidate list`,
      );
    }
    const approval = approvalByKey.get(proposal.candidateKey);
    if (!approval) {
      throw new Error(
        `Invalid publication data: candidate "${proposal.candidateKey}" has no independent review approval`,
      );
    }
    if (input.today > approval.expiresAt) {
      throw new Error(
        `Invalid publication data: approval for candidate "${proposal.candidateKey}" expired on ${approval.expiresAt}`,
      );
    }
    if (
      canonical(approval.approvedIncident) !== canonical(proposal.incident)
    ) {
      throw new Error(
        `Invalid publication data: proposal for candidate "${proposal.candidateKey}" changed after approval; approvals are version-bound`,
      );
    }
    const candidateUrls = new Set(candidate.sourceUrls);
    for (const source of proposal.incident.sources) {
      if (!candidateUrls.has(source.url)) {
        throw new Error(
          `Invalid publication data: incident source "${source.url}" is not among candidate "${proposal.candidateKey}" approved URLs`,
        );
      }
    }
    published.push(proposal.incident);
  }

  const merged = [...existing, ...published];
  const seenIncidents = new Map<string, string>();
  for (const incident of merged) {
    const incidentIdentity = `${incident.organization}\u0000${incident.incidentDate}`;
    const previous = seenIncidents.get(incidentIdentity);
    if (previous) {
      throw new Error(
        `Invalid publication data: duplicate incident for "${incident.organization}" on ${incident.incidentDate} (${previous} and ${incident.slug})`,
      );
    }
    seenIncidents.set(incidentIdentity, incident.slug);
  }

  return parseIncidents(merged);
}
