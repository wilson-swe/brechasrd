import test from "node:test";
import assert from "node:assert/strict";
import { parseIncidents } from "../src/lib/incidents.ts";
import { parseSources, isSourceActive } from "../src/lib/sources.ts";
import {
  parseCandidates,
  parseApprovals,
  parseProposals,
  publishReviewedCandidates,
  candidateKey,
  SELF_CHECK_ITEMS,
} from "../src/lib/ingestion.ts";

function validSource(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "fuente-oficial",
    name: "Fuente Oficial Ficticia",
    owner: "Entidad Ficticia",
    endpoint: "https://example.org/feed",
    license: "Licencia abierta ficticia",
    terms: "Términos ficticios revisados",
    approvedFields: ["organization", "incidentDate", "sourceUrls"],
    maxRequestsPerDay: 4,
    reviewedAt: "2024-01-01",
    reReviewAt: "2024-12-31",
    ...overrides,
  };
}

function validCandidate(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sourceId: "fuente-oficial",
    externalId: "aviso-001",
    organization: "Organización Ficticia Ejemplo",
    incidentDate: "2024-03-10",
    sourceUrls: ["https://example.org/aviso-001"],
    ...overrides,
  };
}

function validIncident(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    slug: "ficticio-ejemplo",
    organization: "Organización Ficticia Ejemplo",
    title: "Incidente ficticio de prueba",
    incidentDate: "2024-03-10",
    publishedDate: "2024-03-12",
    summary: "Resumen ficticio de prueba.",
    sector: "Salud",
    type: "Phishing",
    status: "verificado",
    compromisedData: ["correos"],
    sources: [{ label: "Aviso ficticio", url: "https://example.org/aviso-001" }],
    ...overrides,
  };
}

function validApproval(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    candidateKey: "fuente-oficial:aviso-001",
    editor: "Editora Ficticia",
    reviewer: "Revisor Independiente Ficticio",
    reviewMode: "independent",
    expiresAt: "2024-06-30",
    evidence: "Evidencia ficticia corroborada y derecho de respuesta documentado.",
    approvedIncident: validIncident(),
    ...overrides,
  };
}

function validSoloApproval(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return validApproval({
    reviewer: "Editora Ficticia",
    reviewMode: "solo",
    selfCheck: [...SELF_CHECK_ITEMS],
    ...overrides,
  });
}

function validProposal(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    candidateKey: "fuente-oficial:aviso-001",
    incident: validIncident(),
    ...overrides,
  };
}

const TODAY = "2024-04-01";

function publishInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sources: [validSource()],
    candidates: [validCandidate()],
    proposals: [validProposal()],
    approvals: [validApproval()],
    existing: [],
    today: TODAY,
    ...overrides,
  };
}

test("parseSources acepta un registro vacío y una concesión válida sin mutar la entrada", () => {
  assert.deepEqual(parseSources([]), []);
  const input = [validSource()];
  const snapshot = structuredClone(input);
  assert.deepEqual(parseSources(input), snapshot);
  assert.deepEqual(input, snapshot);
});

test("parseSources acepta la marca opcional ingestible y rechaza valores no booleanos", () => {
  const manual = validSource({ ingestible: false });
  assert.equal(parseSources([manual])[0].ingestible, false);
  assert.throws(
    () => parseSources([validSource({ ingestible: "no" })]),
    /Invalid source data: \[0\]\.ingestible: must be a boolean/,
  );
});

test("parseSources rechaza concesiones inválidas con la ruta del campo", () => {
  assert.throws(() => parseSources(null), /Invalid source data: \$: expected an array/);
  assert.throws(() => parseSources([null]), /Invalid source data: \[0\]: expected an object/);
  assert.throws(
    () => parseSources([validSource({ campoInventado: true })]),
    /Invalid source data: \[0\]\.campoInventado: unknown field/,
  );
  assert.throws(
    () => parseSources([validSource({ id: "Con Mayusculas" })]),
    /Invalid source data: \[0\]\.id: /,
  );
  for (const field of ["name", "owner", "license", "terms"]) {
    assert.throws(
      () => parseSources([validSource({ [field]: "  " })]),
      new RegExp(`Invalid source data: \\[0\\]\\.${field}: `),
    );
  }
  for (const endpoint of [
    "http://example.org/feed",
    "ftp://example.org/feed",
    "https://user:pass@example.org/feed",
    "/relativa",
  ]) {
    assert.throws(
      () => parseSources([validSource({ endpoint })]),
      /Invalid source data: \[0\]\.endpoint: /,
      `debía rechazar ${endpoint}`,
    );
  }
  assert.throws(
    () => parseSources([validSource({ approvedFields: [] })]),
    /Invalid source data: \[0\]\.approvedFields: /,
  );
  assert.throws(
    () => parseSources([validSource({ approvedFields: ["email"] })]),
    /Invalid source data: \[0\]\.approvedFields\[0\]: unknown approved field/,
  );
  assert.throws(
    () => parseSources([validSource({ approvedFields: ["organization", "organization"] })]),
    /Invalid source data: \[0\]\.approvedFields\[1\]: duplicate value/,
  );
  for (const maxRequestsPerDay of [0, -1, 1.5, "4"]) {
    assert.throws(
      () => parseSources([validSource({ maxRequestsPerDay })]),
      /Invalid source data: \[0\]\.maxRequestsPerDay: /,
    );
  }
  assert.throws(
    () => parseSources([validSource({ reviewedAt: "2024-02-30" })]),
    /Invalid source data: \[0\]\.reviewedAt: /,
  );
  assert.throws(
    () => parseSources([validSource({ reviewedAt: "2024-06-01", reReviewAt: "2024-01-01" })]),
    /Invalid source data: \[0\]\.reReviewAt: must not be earlier than reviewedAt/,
  );
  assert.throws(
    () => parseSources([validSource(), validSource()]),
    /Invalid source data: \[1\]\.id: duplicate source id "fuente-oficial"/,
  );
});

test("isSourceActive falla cerrado fuera del periodo de revisión", () => {
  const source = parseSources([validSource({ reviewedAt: "2024-01-01", reReviewAt: "2024-12-31" })])[0];
  assert.equal(isSourceActive(source, "2024-01-01"), true);
  assert.equal(isSourceActive(source, "2024-12-31"), true);
  assert.equal(isSourceActive(source, "2023-12-31"), false);
  assert.equal(isSourceActive(source, "2025-01-01"), false);
  assert.throws(() => isSourceActive(source, "2024-02-30"), /Invalid date: today/);
});

test("parseCandidates acepta candidatos de fuentes aprobadas y activas", () => {
  const sources = parseSources([
    validSource({ approvedFields: ["organization", "organizationKind", "incidentDate", "sourceUrls"] }),
  ]);
  const input = [validCandidate(), validCandidate({ externalId: "aviso-002", organizationKind: "institucion" })];
  const snapshot = structuredClone(input);
  const parsed = parseCandidates(input, sources, TODAY);
  assert.deepEqual(parsed, snapshot);
  assert.deepEqual(input, snapshot);
  assert.equal(candidateKey(parsed[0]), "fuente-oficial:aviso-001");
  assert.deepEqual(parseCandidates([], sources, TODAY), []);
});

test("parseCandidates rechaza fuentes no aprobadas o con concesión expirada", () => {
  const sources = parseSources([validSource({ reReviewAt: "2024-03-31" })]);
  assert.throws(
    () => parseCandidates([validCandidate({ sourceId: "fuente-desconocida" })], sources, TODAY),
    /Invalid candidate data: \[0\]\.sourceId: source "fuente-desconocida" is not approved/,
  );
  assert.throws(
    () => parseCandidates([validCandidate()], sources, TODAY),
    /Invalid candidate data: \[0\]\.sourceId: source "fuente-oficial" has an expired or inactive grant/,
  );
  assert.throws(
    () => parseCandidates([validCandidate()], [], TODAY),
    /Invalid candidate data: \[0\]\.sourceId: source "fuente-oficial" is not approved/,
  );
});

test("parseCandidates rechaza URLs inseguras, campos desconocidos y campos no aprobados", () => {
  const sources = parseSources([validSource()]);
  assert.throws(
    () => parseCandidates([validCandidate({ description: "texto libre no permitido" })], sources, TODAY),
    /Invalid candidate data: \[0\]\.description: unknown field/,
  );
  assert.throws(
    () => parseCandidates([validCandidate({ organizationKind: "empresa" })], sources, TODAY),
    /Invalid candidate data: \[0\]\.organizationKind: field is not approved for this source/,
  );
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,x",
    "/relativa",
    "ftp://example.org/x",
    "https://user:pass@example.org/x",
    "https://example.org/con espacio",
  ]) {
    assert.throws(
      () => parseCandidates([validCandidate({ sourceUrls: [url] })], sources, TODAY),
      /Invalid candidate data: \[0\]\.sourceUrls\[0\]: /,
      `debía rechazar ${url}`,
    );
  }
  assert.throws(
    () => parseCandidates([validCandidate({ sourceUrls: [] })], sources, TODAY),
    /Invalid candidate data: \[0\]\.sourceUrls: must be a non-empty array/,
  );
  assert.throws(
    () =>
      parseCandidates(
        [validCandidate({ sourceUrls: ["https://example.org/a", "https://example.org/a"] })],
        sources,
        TODAY,
      ),
    /Invalid candidate data: \[0\]\.sourceUrls\[1\]: duplicate value/,
  );
  assert.throws(
    () => parseCandidates([validCandidate({ incidentDate: "2024-02-30" })], sources, TODAY),
    /Invalid candidate data: \[0\]\.incidentDate: /,
  );
  assert.throws(
    () => parseCandidates([validCandidate()], sources, "fecha-inválida"),
    /Invalid date: today/,
  );
});

test("parseCandidates rechaza candidatos duplicados por fuente e incidente", () => {
  const sources = parseSources([validSource()]);
  assert.throws(
    () => parseCandidates([validCandidate(), validCandidate()], sources, TODAY),
    /Invalid candidate data: \[1\]\.externalId: duplicate candidate "fuente-oficial:aviso-001"/,
  );
});

test("publishReviewedCandidates publica solo candidatos revisados y fusiona el registro existente", () => {
  const existing = [
    validIncident({
      slug: "ficticio-anterior",
      organization: "Otra Organización Ficticia",
      incidentDate: "2024-01-05",
      publishedDate: "2024-01-06",
      sources: [{ label: "Fuente previa ficticia", url: "https://example.org/previa" }],
    }),
  ];
  const input = publishInput({ existing });
  const snapshot = structuredClone(input);
  const published = publishReviewedCandidates(input as never);
  assert.deepEqual(
    published.map((incident) => incident.slug),
    ["ficticio-ejemplo", "ficticio-anterior"],
  );
  assert.deepEqual(published, parseIncidents([...existing, validIncident()]));
  assert.deepEqual(input, snapshot);
});

test("publicación rechaza candidatos sin aprobación independiente y propuestas no revisadas", () => {
  assert.throws(
    () => publishReviewedCandidates(publishInput({ approvals: [] }) as never),
    /Invalid publication data: candidate "fuente-oficial:aviso-001" has no independent review approval/,
  );
  assert.throws(
    () =>
      publishReviewedCandidates(
        publishInput({
          proposals: [{ candidateKey: "fuente-oficial:aviso-001", incident: validIncident() }, validProposal({ candidateKey: "fuente-oficial:sin-candidato" })],
        }) as never,
      ),
    /Invalid publication data: candidate "fuente-oficial:sin-candidato" is not in the proposed candidate list/,
  );
  assert.throws(
    () =>
      publishReviewedCandidates(
        publishInput({
          approvals: [validApproval({ candidateKey: "fuente-oficial:otro" })],
        }) as never,
      ),
    /Invalid publication data: approval references unknown candidate "fuente-oficial:otro"/,
  );
});

test("publicación rechaza aprobaciones expiradas y revocadas por revisión", () => {
  assert.throws(
    () =>
      publishReviewedCandidates(
        publishInput({ approvals: [validApproval({ expiresAt: "2024-03-31" })] }) as never,
      ),
    /Invalid publication data: approval for candidate "fuente-oficial:aviso-001" expired on 2024-03-31/,
  );
  assert.throws(
    () => parseApprovals([validApproval({ expiresAt: "no-es-fecha" })]),
    /Invalid approval data: \[0\]\.expiresAt: /,
  );
  assert.throws(
    () => parseApprovals([validApproval({ reviewer: "Editora Ficticia" })]),
    /Invalid approval data: \[0\]\.reviewer: must be independent from editor/,
  );
});

test("modo solo con reviewMode, mismo editor y los 5 ítems de selfCheck publica", () => {
  const approval = validSoloApproval();
  const input = publishInput({ approvals: [approval] });
  const snapshot = structuredClone(input);
  const published = publishReviewedCandidates(input as never);
  assert.deepEqual(published, parseIncidents([validIncident()]));
  assert.deepEqual(input, snapshot);
  const parsed = parseApprovals([validSoloApproval({ selfCheck: [...SELF_CHECK_ITEMS].reverse() })]);
  assert.equal(parsed[0].reviewMode, "solo");
  assert.deepEqual(parsed[0].selfCheck, [...SELF_CHECK_ITEMS]);
});

test("modo solo rechaza selfCheck ausente, incompleto, duplicado o desconocido", () => {
  const withoutSelfCheck = validSoloApproval();
  delete withoutSelfCheck.selfCheck;
  assert.throws(
    () => parseApprovals([withoutSelfCheck]),
    /Invalid approval data: \[0\]\.selfCheck: /,
  );
  assert.throws(
    () => parseApprovals([validSoloApproval({ selfCheck: SELF_CHECK_ITEMS.slice(0, 4) })]),
    /Invalid approval data: \[0\]\.selfCheck: /,
  );
  assert.throws(
    () =>
      parseApprovals([
        validSoloApproval({
          selfCheck: [...SELF_CHECK_ITEMS.slice(0, 4), SELF_CHECK_ITEMS[0]],
        }),
      ]),
    /Invalid approval data: \[0\]\.selfCheck\[4\]: duplicate value/,
  );
  assert.throws(
    () =>
      parseApprovals([
        validSoloApproval({
          selfCheck: [...SELF_CHECK_ITEMS.slice(0, 4), "item-inventado"],
        }),
      ]),
    /Invalid approval data: \[0\]\.selfCheck\[4\]: unknown self-check item/,
  );
});

test("modo solo exige reviewer igual al editor", () => {
  assert.throws(
    () => parseApprovals([validSoloApproval({ reviewer: "Otra Persona" })]),
    /Invalid approval data: \[0\]\.reviewer: must match editor in solo review mode/,
  );
});

test("modo independent rechaza selfCheck y reviewMode inválido o ausente", () => {
  assert.throws(
    () =>
      parseApprovals([
        validApproval({
          reviewer: "Revisor Independiente Ficticio",
          selfCheck: [...SELF_CHECK_ITEMS],
        }),
      ]),
    /Invalid approval data: \[0\]\.selfCheck: only allowed in solo review mode/,
  );
  for (const reviewMode of ["mixto", "", undefined]) {
    const approval = validApproval();
    if (reviewMode === undefined) {
      delete approval.reviewMode;
    } else {
      approval.reviewMode = reviewMode;
    }
    assert.throws(
      () => parseApprovals([approval]),
      /Invalid approval data: \[0\]\.reviewMode: must be "independent" or "solo"/,
    );
  }
});

test("publicación rechaza redacción cambiada después de la aprobación", () => {
  const changed = validProposal({
    incident: validIncident({ summary: "Resumen editado después de la aprobación." }),
  });
  assert.throws(
    () => publishReviewedCandidates(publishInput({ proposals: [changed] }) as never),
    /Invalid publication data: proposal for candidate "fuente-oficial:aviso-001" changed after approval/,
  );
});

test("publicación rechaza fuentes fuera del candidato y registros no verificados", () => {
  const foreignSource = validIncident({
    sources: [{ label: "Aviso inventado", url: "https://example.org/otra-url" }],
  });
  assert.throws(
    () =>
      publishReviewedCandidates(
        publishInput({
          proposals: [validProposal({ incident: foreignSource })],
          approvals: [validApproval({ approvedIncident: foreignSource })],
        }) as never,
      ),
    /Invalid publication data: incident source "https:\/\/example\.org\/otra-url" is not among candidate/,
  );
  const nonverified = validIncident({
    status: "en-verificacion",
    publicAlertId: "e36da1bf-a289-4208-b774-b263d6e11f6a",
  });
  assert.throws(
    () =>
      publishReviewedCandidates(
        publishInput({
          proposals: [validProposal({ incident: nonverified })],
          approvals: [validApproval({ approvedIncident: nonverified })],
        }) as never,
      ),
    /Invalid approval data: \[0\]\.approvedIncident\.status: must be "verificado" before publication/,
  );
});

test("publicación rechaza duplicados por incidente y no muta las entradas", () => {
  const sameIncident = validIncident({ slug: "ficticio-duplicado" });
  const sources = parseSources([validSource()]);
  const duplicateCandidate = validCandidate({ externalId: "aviso-002" });
  assert.throws(
    () =>
      publishReviewedCandidates(
        publishInput({
          candidates: [validCandidate(), duplicateCandidate],
          proposals: [
            validProposal(),
            {
              candidateKey: "fuente-oficial:aviso-002",
              incident: validIncident({
                slug: "ficticio-duplicado",
                sources: [{ label: "Aviso ficticio", url: "https://example.org/aviso-001" }],
              }),
            },
          ],
          approvals: [
            validApproval(),
            validApproval({
              candidateKey: "fuente-oficial:aviso-002",
              approvedIncident: validIncident({
                slug: "ficticio-duplicado",
                sources: [{ label: "Aviso ficticio", url: "https://example.org/aviso-001" }],
              }),
            }),
          ],
        }) as never,
      ),
    /Invalid publication data: duplicate incident for "Organización Ficticia Ejemplo" on 2024-03-10/,
  );
  assert.throws(
    () => publishReviewedCandidates(publishInput({ existing: [sameIncident] }) as never),
    /Invalid publication data: duplicate incident for "Organización Ficticia Ejemplo" on 2024-03-10/,
  );
  assert.throws(
    () =>
      parseCandidates(
        [validCandidate(), validCandidate({ sourceId: "fuente-oficial", externalId: "aviso-001" })],
        sources,
        TODAY,
      ),
    /Invalid candidate data: \[1\]\.externalId: duplicate candidate/,
  );
  assert.throws(
    () => parseProposals([validProposal(), validProposal()]),
    /Invalid proposal data: \[1\]\.candidateKey: duplicate candidate "fuente-oficial:aviso-001"/,
  );
  assert.throws(
    () => parseApprovals([validApproval(), validApproval()]),
    /Invalid approval data: \[1\]\.candidateKey: duplicate candidate "fuente-oficial:aviso-001"/,
  );
});
