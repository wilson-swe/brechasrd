import {
  isCleanString,
  isPlainObject,
  isValidIsoDate,
  isValidSourceUrl,
} from "./incidents.ts";

export const CANDIDATE_FIELDS = [
  "organization",
  "organizationKind",
  "incidentDate",
  "sourceUrls",
] as const;

export type CandidateField = (typeof CANDIDATE_FIELDS)[number];

const FIELD_SET = new Set<string>(CANDIDATE_FIELDS);
const SOURCE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const SOURCE_KEYS = new Set([
  "id",
  "name",
  "owner",
  "endpoint",
  "license",
  "terms",
  "approvedFields",
  "maxRequestsPerDay",
  "reviewedAt",
  "reReviewAt",
  "ingestible",
]);

export interface SourceGrant {
  id: string;
  name: string;
  owner: string;
  endpoint: string;
  license: string;
  terms: string;
  approvedFields: CandidateField[];
  maxRequestsPerDay: number;
  reviewedAt: string;
  reReviewAt: string;
  ingestible?: boolean;
}

function isHttpsEndpoint(value: unknown): value is string {
  return isValidSourceUrl(value) && new URL(value).protocol === "https:";
}

export function parseSources(input: unknown): SourceGrant[] {
  if (!Array.isArray(input)) {
    throw new Error("Invalid source data: $: expected an array");
  }

  const issues: string[] = [];
  const seenIds = new Set<string>();
  const parsed: SourceGrant[] = [];

  (input as unknown[]).forEach((entry, index) => {
    const path = `[${index}]`;
    if (!isPlainObject(entry)) {
      issues.push(`${path}: expected an object`);
      return;
    }
    const startIssues = issues.length;

    for (const key of Object.keys(entry)) {
      if (!SOURCE_KEYS.has(key)) issues.push(`${path}.${key}: unknown field`);
    }

    const id = entry.id;
    if (typeof id !== "string" || !SOURCE_ID_PATTERN.test(id)) {
      issues.push(
        `${path}.id: must be lowercase kebab-case (letters, digits, single hyphens)`,
      );
    } else if (seenIds.has(id)) {
      issues.push(`${path}.id: duplicate source id "${id}"`);
    } else {
      seenIds.add(id);
    }

    for (const field of ["name", "owner", "license", "terms"] as const) {
      if (!isCleanString(entry[field])) {
        issues.push(
          `${path}.${field}: must be a non-empty string without surrounding whitespace`,
        );
      }
    }

    if (!isHttpsEndpoint(entry.endpoint)) {
      issues.push(
        `${path}.endpoint: must be an absolute https URL without credentials`,
      );
    }

    const approvedFields = entry.approvedFields;
    if (!Array.isArray(approvedFields) || approvedFields.length === 0) {
      issues.push(
        `${path}.approvedFields: must be a non-empty array of approved fields`,
      );
    } else {
      const seenFields = new Set<string>();
      (approvedFields as unknown[]).forEach((field, fieldIndex) => {
        if (typeof field !== "string" || !FIELD_SET.has(field)) {
          issues.push(
            `${path}.approvedFields[${fieldIndex}]: unknown approved field`,
          );
        } else if (seenFields.has(field)) {
          issues.push(
            `${path}.approvedFields[${fieldIndex}]: duplicate value "${field}"`,
          );
        } else {
          seenFields.add(field);
        }
      });
    }

    const maxRequestsPerDay = entry.maxRequestsPerDay;
    if (
      !(
        typeof maxRequestsPerDay === "number" &&
        Number.isInteger(maxRequestsPerDay) &&
        maxRequestsPerDay >= 1
      )
    ) {
      issues.push(
        `${path}.maxRequestsPerDay: must be a positive integer`,
      );
    }

    const reviewedAt = entry.reviewedAt;
    if (entry.ingestible !== undefined && typeof entry.ingestible !== "boolean") {
      issues.push(`${path}.ingestible: must be a boolean`);
    }

    const reReviewAt = entry.reReviewAt;
    const validReviewedAt = isValidIsoDate(reviewedAt);
    if (!validReviewedAt) {
      issues.push(
        `${path}.reviewedAt: must be a valid date in YYYY-MM-DD format`,
      );
    }
    const validReReviewAt = isValidIsoDate(reReviewAt);
    if (!validReReviewAt) {
      issues.push(
        `${path}.reReviewAt: must be a valid date in YYYY-MM-DD format`,
      );
    } else if (
      validReviewedAt &&
      typeof reviewedAt === "string" &&
      typeof reReviewAt === "string" &&
      reReviewAt < reviewedAt
    ) {
      issues.push(
        `${path}.reReviewAt: must not be earlier than reviewedAt`,
      );
    }

    if (issues.length > startIssues) return;

    const source: SourceGrant = {
      id: id as string,
      name: entry.name as string,
      owner: entry.owner as string,
      endpoint: entry.endpoint as string,
      license: entry.license as string,
      terms: entry.terms as string,
      approvedFields: [...(approvedFields as CandidateField[])],
      maxRequestsPerDay: maxRequestsPerDay as number,
      reviewedAt: reviewedAt as string,
      reReviewAt: reReviewAt as string,
    };
    if (entry.ingestible !== undefined) {
      source.ingestible = entry.ingestible as boolean;
    }
    parsed.push(source);
  });

  if (issues.length > 0) {
    throw new Error(`Invalid source data: ${issues.join("; ")}`);
  }

  return parsed;
}

export function isSourceActive(source: SourceGrant, today: string): boolean {
  if (!isValidIsoDate(today)) {
    throw new Error(
      `Invalid date: today must be a valid date in YYYY-MM-DD format (received ${JSON.stringify(today)})`,
    );
  }
  return today >= source.reviewedAt && today <= source.reReviewAt;
}
