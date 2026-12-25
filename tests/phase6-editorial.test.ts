import assert from "node:assert/strict";
import test from "node:test";

const editorialUrl = new URL(
  "../scripts/phase6/editorial.mjs",
  import.meta.url,
).href;
const editorial: any = await import(editorialUrl);

const {
  EDITORIAL_SCHEMA,
  createEditorialState,
  applyEditorialAction,
} = editorial;

const ACTOR = { id: "synthetic-editor-1", kind: "synthetic" };
const REVIEWER = { id: "synthetic-reviewer-1", kind: "synthetic" };
const AT = "2026-02-01T10:00:00Z";

function draft(overrides: Record<string, unknown> = {}) {
  return {
    draftId: "aviso-sintetico-001",
    synthetic: true,
    title: "Phishing simulado contra clínica ficticia",
    summary: "Resumen sintético de prueba sin datos personales.",
    organization: "Clínica Ficticia Norte",
    ...overrides,
  };
}

function initialState(overrides: Record<string, unknown> = {}) {
  return createEditorialState([draft(overrides)]);
}

function reviewAction(overrides: Record<string, unknown> = {}) {
  return {
    type: "review",
    draftId: "aviso-sintetico-001",
    expectedRevision: 1,
    actor: REVIEWER,
    at: AT,
    ...overrides,
  };
}

function editAction(overrides: Record<string, unknown> = {}) {
  return {
    type: "edit",
    draftId: "aviso-sintetico-001",
    expectedRevision: 1,
    actor: ACTOR,
    at: "2026-02-01T10:05:00Z",
    changes: { title: "Título sintético actualizado" },
    ...overrides,
  };
}

function approveAction(overrides: Record<string, unknown> = {}) {
  return {
    type: "approve",
    draftId: "aviso-sintetico-001",
    expectedRevision: 1,
    actor: ACTOR,
    at: "2026-02-01T10:10:00Z",
    ...overrides,
  };
}

function discardAction(overrides: Record<string, unknown> = {}) {
  return {
    type: "discard",
    draftId: "aviso-sintetico-001",
    expectedRevision: 1,
    actor: ACTOR,
    at: "2026-02-01T10:15:00Z",
    ...overrides,
  };
}

function snapshot(value: unknown) {
  return JSON.stringify(value);
}

function cloneState(state: unknown) {
  return JSON.parse(snapshot(state));
}

function assertRejected(
  result: any,
  code: string,
  state: any,
  beforeState: string,
) {
  assert.equal(result.ok, false);
  assert.equal(result.error.code, code);
  assert.equal(snapshot(state), beforeState);
}

test("createEditorialState crea borradores sintéticos pendientes de revisión sin mutar la entrada", () => {
  const input = [draft()];
  const inputBefore = snapshot(input);
  const state = createEditorialState(input);

  assert.equal(EDITORIAL_SCHEMA, "brechasrd.phase6.editorial.v1");
  assert.deepEqual(state, {
    schema: EDITORIAL_SCHEMA,
    drafts: [
      {
        draftId: "aviso-sintetico-001",
        synthetic: true,
        title: "Phishing simulado contra clínica ficticia",
        summary: "Resumen sintético de prueba sin datos personales.",
        organization: "Clínica Ficticia Norte",
        revision: 1,
        status: "pending_review",
        review: null,
        approval: null,
      },
    ],
    audit: [],
  });
  assert.equal(snapshot(input), inputBefore);
  assert.notEqual(state.drafts[0], input[0]);
  assert.equal(Object.isFrozen(state), true);
  assert.equal(Object.isFrozen(state.drafts), true);
  assert.equal(Object.isFrozen(state.drafts[0]), true);
  assert.equal(Object.isFrozen(state.audit), true);
});

test("createEditorialState acepta una lista vacía y rechaza borradores no sintéticos o mal formados", () => {
  assert.deepEqual(createEditorialState([]), {
    schema: EDITORIAL_SCHEMA,
    drafts: [],
    audit: [],
  });

  const invalidCases: unknown[] = [
    null,
    "borrador",
    [null],
    [draft({ synthetic: false })],
    [draft({ kind: "real" })],
    [draft({ status: "approved" })],
    [draft({ revision: 2 })],
    [draft({ draftId: "Aviso Invalido" })],
    [draft({ title: "  título con espacios  " })],
    [draft({ summary: "resumen con control \u0000" })],
    [draft({ organization: 42 })],
    [draft(), draft()],
  ];
  for (const value of invalidCases) {
    assert.throws(
      () => createEditorialState(value),
      /borrador sintético inválido/,
    );
  }
});

test("review vincula la revisión vigente y emite un evento estructurado seguro", () => {
  const state = initialState();
  const before = snapshot(state);
  const action = reviewAction();
  const actionBefore = snapshot(action);

  const result = applyEditorialAction(state, action);
  assert.equal(result.ok, true);
  assert.equal(snapshot(state), before);
  assert.equal(snapshot(action), actionBefore);
  assert.equal(Object.isFrozen(result.state), true);
  assert.equal(Object.isFrozen(result.event), true);

  assert.equal(result.state.drafts[0].status, "reviewed");
  assert.equal(result.state.drafts[0].revision, 1);
  assert.deepEqual(result.state.drafts[0].review, {
    revision: 1,
    actorId: "synthetic-reviewer-1",
    at: AT,
  });
  assert.equal(result.state.drafts[0].approval, null);
  assert.deepEqual(result.event, {
    sequence: 1,
    action: "review",
    draftId: "aviso-sintetico-001",
    actor: { id: "synthetic-reviewer-1", kind: "synthetic" },
    at: AT,
    revisionBefore: 1,
    revisionAfter: 1,
    statusBefore: "pending_review",
    statusAfter: "reviewed",
    changedFields: [],
  });
  assert.deepEqual(result.state.audit, [result.event]);

  const text = snapshot(result.state.audit);
  assert.equal(text.includes("Phishing simulado"), false);
  assert.equal(text.includes("Resumen sintético"), false);
  assert.equal(text.includes("Clínica Ficticia"), false);
});

test("approve exige revisión vigente y nunca publica automáticamente", () => {
  const initial = initialState();
  const before = snapshot(initial);
  const noReview = applyEditorialAction(initial, approveAction());
  assertRejected(noReview, "REVIEW_REQUIRED", initial, before);
  assert.equal(
    noReview.error.message,
    "aprobación requiere revisión vigente de la revisión actual",
  );
  assert.equal(snapshot(initial), before);

  const reviewed = applyEditorialAction(initial, reviewAction());
  assert.equal(reviewed.ok, true);
  const approved = applyEditorialAction(reviewed.state, approveAction());
  assert.equal(approved.ok, true);
  assert.equal(approved.state.drafts[0].status, "approved");
  assert.equal(approved.state.drafts[0].revision, 1);
  assert.deepEqual(approved.state.drafts[0].review, {
    revision: 1,
    actorId: "synthetic-reviewer-1",
    at: AT,
  });
  assert.deepEqual(approved.state.drafts[0].approval, {
    revision: 1,
    actorId: "synthetic-editor-1",
    at: "2026-02-01T10:10:00Z",
  });
  assert.deepEqual(approved.event, {
    sequence: 2,
    action: "approve",
    draftId: "aviso-sintetico-001",
    actor: { id: "synthetic-editor-1", kind: "synthetic" },
    at: "2026-02-01T10:10:00Z",
    revisionBefore: 1,
    revisionAfter: 1,
    statusBefore: "reviewed",
    statusAfter: "approved",
    changedFields: [],
  });
  assert.equal(JSON.stringify(approved.state).includes('"published"'), false);

  const approvedBefore = snapshot(approved.state);
  const publishAttempt = applyEditorialAction(approved.state, {
    type: "publish",
    draftId: "aviso-sintetico-001",
    expectedRevision: 1,
    actor: ACTOR,
    at: "2026-02-01T10:20:00Z",
  });
  assert.equal(publishAttempt.ok, false);
  assert.equal(publishAttempt.error.code, "INVALID_ACTION");
  assert.equal(snapshot(approved.state), approvedBefore);
  assert.equal(approved.state.drafts[0].status, "approved");
  assert.equal(approved.state.audit.length, 2);
});

test("una revisión obsoleta se rechaza en todas las transiciones sin mutar estado ni auditoría", () => {
  const reviewed = applyEditorialAction(initialState(), reviewAction());
  assert.equal(reviewed.ok, true);
  const edited = applyEditorialAction(reviewed.state, editAction());
  assert.equal(edited.ok, true);
  assert.equal(edited.state.drafts[0].revision, 2);

  const state = edited.state;
  const before = snapshot(state);
  const staleActions = [
    reviewAction({ expectedRevision: 1 }),
    editAction({ expectedRevision: 1, changes: { summary: "Otro resumen sintético." } }),
    approveAction({ expectedRevision: 1 }),
    discardAction({ expectedRevision: 1 }),
    approveAction({ expectedRevision: 3 }),
  ];

  for (const action of staleActions) {
    const result = applyEditorialAction(state, action);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, "STALE_REVISION");
    assert.equal(
      result.error.message,
      `revisión obsoleta: se esperaba ${action.expectedRevision}, actual 2`,
    );
    assert.equal(snapshot(state), before);
    assert.equal(state.audit.length, 2);
  }
});

test("editar incrementa la revisión e invalida revisión y aprobación previas", () => {
  const reviewed = applyEditorialAction(initialState(), reviewAction());
  const edited = applyEditorialAction(reviewed.state, editAction({
    changes: {
      summary: "Resumen sintético actualizado.",
      title: "Título sintético actualizado",
    },
  }));
  assert.equal(edited.ok, true);
  assert.deepEqual(edited.state.drafts[0], {
    draftId: "aviso-sintetico-001",
    synthetic: true,
    title: "Título sintético actualizado",
    summary: "Resumen sintético actualizado.",
    organization: "Clínica Ficticia Norte",
    revision: 2,
    status: "pending_review",
    review: null,
    approval: null,
  });
  assert.deepEqual(edited.event, {
    sequence: 2,
    action: "edit",
    draftId: "aviso-sintetico-001",
    actor: { id: "synthetic-editor-1", kind: "synthetic" },
    at: "2026-02-01T10:05:00Z",
    revisionBefore: 1,
    revisionAfter: 2,
    statusBefore: "reviewed",
    statusAfter: "pending_review",
    changedFields: ["summary", "title"],
  });
  assert.equal(reviewed.state.drafts[0].status, "reviewed");

  const beforeApprove = snapshot(edited.state);
  const rejected = applyEditorialAction(
    edited.state,
    approveAction({ expectedRevision: 2 }),
  );
  assert.equal(rejected.ok, false);
  assert.equal(rejected.error.code, "REVIEW_REQUIRED");
  assert.equal(snapshot(edited.state), beforeApprove);

  const reviewed2 = applyEditorialAction(
    edited.state,
    reviewAction({ expectedRevision: 2, at: "2026-02-01T10:06:00Z" }),
  );
  assert.equal(reviewed2.ok, true);
  const approved2 = applyEditorialAction(
    reviewed2.state,
    approveAction({ expectedRevision: 2, at: "2026-02-01T10:07:00Z" }),
  );
  assert.equal(approved2.ok, true);
  assert.equal(approved2.state.drafts[0].status, "approved");
  assert.equal(approved2.state.drafts[0].approval.revision, 2);

  const editedAfterApproval = applyEditorialAction(
    approved2.state,
    editAction({
      expectedRevision: 2,
      at: "2026-02-01T10:08:00Z",
      changes: { summary: "Resumen sintético posterior a la aprobación." },
    }),
  );
  assert.equal(editedAfterApproval.ok, true);
  assert.equal(editedAfterApproval.state.drafts[0].revision, 3);
  assert.equal(editedAfterApproval.state.drafts[0].status, "pending_review");
  assert.equal(editedAfterApproval.state.drafts[0].review, null);
  assert.equal(editedAfterApproval.state.drafts[0].approval, null);
  assert.deepEqual(editedAfterApproval.event.changedFields, ["summary"]);

  const approve3 = applyEditorialAction(
    editedAfterApproval.state,
    approveAction({ expectedRevision: 3 }),
  );
  assert.equal(approve3.ok, false);
  assert.equal(approve3.error.code, "REVIEW_REQUIRED");
});

test("discard explícito es terminal, limpia revisión y aprobación y registra solo metadatos seguros", () => {
  const reviewed = applyEditorialAction(initialState(), reviewAction());
  const approved = applyEditorialAction(reviewed.state, approveAction());
  assert.equal(approved.ok, true);

  const discarded = applyEditorialAction(
    approved.state,
    discardAction({ at: "2026-02-01T10:15:00Z" }),
  );
  assert.equal(discarded.ok, true);
  assert.deepEqual(discarded.state.drafts[0], {
    draftId: "aviso-sintetico-001",
    synthetic: true,
    title: "Phishing simulado contra clínica ficticia",
    summary: "Resumen sintético de prueba sin datos personales.",
    organization: "Clínica Ficticia Norte",
    revision: 1,
    status: "discarded",
    review: null,
    approval: null,
  });
  assert.deepEqual(discarded.event, {
    sequence: 3,
    action: "discard",
    draftId: "aviso-sintetico-001",
    actor: { id: "synthetic-editor-1", kind: "synthetic" },
    at: "2026-02-01T10:15:00Z",
    revisionBefore: 1,
    revisionAfter: 1,
    statusBefore: "approved",
    statusAfter: "discarded",
    changedFields: [],
  });

  const before = snapshot(discarded.state);
  const terminalActions = [
    editAction({ changes: { title: "Cambio posterior" } }),
    reviewAction(),
    approveAction(),
    discardAction(),
  ];
  for (const action of terminalActions) {
    const result = applyEditorialAction(discarded.state, action);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, "INVALID_TRANSITION");
    assert.equal(
      result.error.message,
      "transición no permitida desde discarded",
    );
    assert.equal(snapshot(discarded.state), before);
  }

  const directDiscard = applyEditorialAction(initialState(), discardAction());
  assert.equal(directDiscard.ok, true);
  assert.equal(directDiscard.state.drafts[0].status, "discarded");
  assert.equal(directDiscard.event.statusBefore, "pending_review");
});

test("el historial conserva eventos ordenados y rechaza actor real, campos extra y datos inválidos sin mutar estado", () => {
  const reviewed = applyEditorialAction(initialState(), reviewAction());
  const edited = applyEditorialAction(reviewed.state, editAction());
  const reviewed2 = applyEditorialAction(
    edited.state,
    reviewAction({ expectedRevision: 2, at: "2026-02-01T10:06:00Z" }),
  );
  const approved = applyEditorialAction(
    reviewed2.state,
    approveAction({ expectedRevision: 2, at: "2026-02-01T10:07:00Z" }),
  );
  assert.equal(approved.ok, true);
  assert.deepEqual(
    approved.state.audit.map((event: any) => [
      event.sequence,
      event.action,
      event.revisionBefore,
      event.revisionAfter,
      event.statusBefore,
      event.statusAfter,
      event.changedFields,
    ]),
    [
      [1, "review", 1, 1, "pending_review", "reviewed", []],
      [2, "edit", 1, 2, "reviewed", "pending_review", ["title"]],
      [3, "review", 2, 2, "pending_review", "reviewed", []],
      [4, "approve", 2, 2, "reviewed", "approved", []],
    ],
  );
  const auditText = snapshot(approved.state.audit);
  for (const secret of [
    "Phishing simulado",
    "Resumen sintético",
    "Clínica Ficticia",
    "Título sintético actualizado",
  ]) {
    assert.equal(auditText.includes(secret), false);
  }

  const state = approved.state;
  const before = snapshot(state);
  const invalidActions: Array<{ action: unknown; code: string }> = [
    {
      action: reviewAction({
        expectedRevision: 2,
        actor: { id: "persona-real", kind: "human" },
      }),
      code: "INVALID_ACTOR",
    },
    {
      action: reviewAction({
        expectedRevision: 2,
        actor: { id: "synthetic-editor-1", kind: "synthetic", email: "x@example.test" },
      }),
      code: "INVALID_ACTOR",
    },
    {
      action: reviewAction({
        expectedRevision: 2,
        at: "2026-02-30T10:00:00Z",
      }),
      code: "INVALID_TIMESTAMP",
    },
    {
      action: reviewAction({
        expectedRevision: 2,
        note: "texto libre sensible",
      }),
      code: "INVALID_ACTION",
    },
    {
      action: editAction({
        expectedRevision: 2,
        changes: {},
      }),
      code: "INVALID_CHANGES",
    },
    {
      action: editAction({
        expectedRevision: 2,
        changes: { title: "Título sintético actualizado" },
      }),
      code: "INVALID_CHANGES",
    },
    {
      action: editAction({
        expectedRevision: 2,
        changes: { status: "approved" },
      }),
      code: "INVALID_CHANGES",
    },
    {
      action: editAction({
        expectedRevision: 2,
        changes: { title: "Título con control \u0007" },
      }),
      code: "INVALID_CHANGES",
    },
    {
      action: {
        type: "review",
        draftId: "aviso-inexistente",
        expectedRevision: 1,
        actor: ACTOR,
        at: AT,
      },
      code: "DRAFT_NOT_FOUND",
    },
    {
      action: { type: "review" },
      code: "INVALID_ACTION",
    },
    {
      action: null,
      code: "INVALID_ACTION",
    },
  ];

  for (const { action, code } of invalidActions) {
    const result = applyEditorialAction(state, action);
    assert.equal(result.ok, false, JSON.stringify(action));
    assert.equal(result.error.code, code, JSON.stringify(action));
    assert.equal(snapshot(state), before);
    assert.equal(
      result.error.message.includes("texto libre sensible"),
      false,
    );
  }

  const malformedState = applyEditorialAction({ schema: EDITORIAL_SCHEMA }, reviewAction());
  assert.equal(malformedState.ok, false);
  assert.equal(malformedState.error.code, "INVALID_STATE");
});

test("organization es opcional en createEditorialState y se normaliza a null sin mutar la entrada", () => {
  const { organization, ...withoutOrganization } = draft();
  const input = [withoutOrganization];
  const before = snapshot(input);
  const state = createEditorialState(input);
  assert.equal(state.drafts[0].organization, null);
  assert.equal(snapshot(input), before);
  assert.equal(Object.isFrozen(state.drafts[0]), true);

  const explicitNull = createEditorialState([draft({ organization: null })]);
  assert.equal(explicitNull.drafts[0].organization, null);
});

test("estados mal formados devuelven INVALID_STATE sin lanzar ni mutar estado o auditoría", () => {
  const base = initialState();
  const cases = [
    { schema: EDITORIAL_SCHEMA, drafts: [{ draftId: "aviso-sintetico-001" }], audit: [] },
    { schema: EDITORIAL_SCHEMA, drafts: [null], audit: [] },
    { schema: EDITORIAL_SCHEMA, drafts: [{ ...base.drafts[0], extra: true }], audit: [] },
    { schema: EDITORIAL_SCHEMA, drafts: [{ ...base.drafts[0], title: 42 }], audit: [] },
  ];
  for (const state of cases) {
    const before = snapshot(state);
    const auditBefore = state.audit;
    const result = applyEditorialAction(state, reviewAction());
    assert.deepEqual(result, {
      ok: false,
      error: { code: "INVALID_STATE", message: "estado editorial inválido" },
    });
    assert.equal(snapshot(state), before);
    assert.equal(state.audit, auditBefore);
  }
});

test("la auditoría rechaza transiciones imposibles y discrepancias con el borrador actual", () => {
  const rejected = (state: any) => {
    const before = snapshot(state);
    const result = applyEditorialAction(state, reviewAction());
    assert.deepEqual(result, {
      ok: false,
      error: { code: "INVALID_STATE", message: "estado editorial inválido" },
    });
    assert.equal(snapshot(state), before);
  };
  const reviewed = applyEditorialAction(initialState(), reviewAction());
  const approved = applyEditorialAction(reviewed.state, approveAction());

  const impossible = cloneState(reviewed.state);
  impossible.audit[0].statusBefore = "pending_review";
  impossible.audit[0].statusAfter = "pending_review";
  impossible.drafts[0].status = "pending_review";
  impossible.drafts[0].review = null;
  rejected(impossible);

  const reviewedPending = cloneState(reviewed.state);
  reviewedPending.drafts[0].status = "pending_review";
  reviewedPending.drafts[0].review = null;
  rejected(reviewedPending);

  const missingReview = cloneState(approved.state);
  missingReview.audit = [cloneState(approved.state.audit[1])];
  missingReview.audit[0].sequence = 1;
  rejected(missingReview);

  const discardedThenApproved = cloneState(approved.state);
  discardedThenApproved.audit = [
    cloneState(approved.state.audit[0]),
    {
      sequence: 2,
      action: "discard",
      draftId: "aviso-sintetico-001",
      actor: { ...ACTOR },
      at: "2026-02-01T10:08:00Z",
      revisionBefore: 1,
      revisionAfter: 1,
      statusBefore: "reviewed",
      statusAfter: "discarded",
      changedFields: [],
    },
    cloneState(approved.state.audit[1]),
  ];
  discardedThenApproved.audit[2].sequence = 3;
  rejected(discardedThenApproved);
});

test("una transición sobre un borrador conserva intactos los demás borradores y el estado previo", () => {
  const state = createEditorialState([
    draft(),
    draft({
      draftId: "aviso-sintetico-002",
      title: "Estafa simulada en comercio ficticio",
    }),
  ]);
  const before = snapshot(state);
  const result = applyEditorialAction(
    state,
    reviewAction({ draftId: "aviso-sintetico-002" }),
  );
  assert.equal(result.ok, true);
  assert.equal(snapshot(state), before);
  assert.deepEqual(result.state.drafts[0], state.drafts[0]);
  assert.notEqual(result.state.drafts[0], state.drafts[0]);
  assert.equal(result.state.drafts[1].draftId, "aviso-sintetico-002");
  assert.equal(result.state.drafts[1].status, "reviewed");
  assert.equal(result.state.audit.length, 1);
  assert.equal(result.state.audit[0].draftId, "aviso-sintetico-002");
});
