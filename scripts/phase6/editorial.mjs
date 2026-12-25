export const EDITORIAL_SCHEMA = "brechasrd.phase6.editorial.v1";
export const DRAFT_STATUSES = Object.freeze([
  "pending_review",
  "reviewed",
  "approved",
  "discarded",
]);
export const EDITORIAL_ACTIONS = Object.freeze([
  "review",
  "edit",
  "approve",
  "discard",
]);

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/;
const DRAFT_REQUIRED_KEYS = new Set(["draftId", "synthetic", "title", "summary"]);
const DRAFT_KEYS = new Set([...DRAFT_REQUIRED_KEYS, "organization"]);
const DRAFT_STATE_KEYS = new Set([
  "draftId",
  "synthetic",
  "title",
  "summary",
  "organization",
  "revision",
  "status",
  "review",
  "approval",
]);
const BINDING_KEYS = new Set(["revision", "actorId", "at"]);
const EVENT_KEYS = new Set([
  "sequence",
  "action",
  "draftId",
  "actor",
  "at",
  "revisionBefore",
  "revisionAfter",
  "statusBefore",
  "statusAfter",
  "changedFields",
]);
const ACTOR_KEYS = new Set(["id", "kind"]);
const COMMON_ACTION_KEYS = new Set([
  "type",
  "draftId",
  "expectedRevision",
  "actor",
  "at",
]);
const CHANGE_KEYS = new Set(["title", "summary", "organization"]);
const CHANGE_FIELDS = Object.freeze(["organization", "summary", "title"]);

function isPlainObject(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasExactKeys(value, allowed, required = allowed) {
  const keys = Object.keys(value);
  for (const key of keys) {
    if (!allowed.has(key)) return false;
  }
  for (const key of required) {
    if (!Object.hasOwn(value, key)) return false;
  }
  return true;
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

function isValidId(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 64 &&
    ID_PATTERN.test(value)
  );
}

function isPositiveRevision(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function isValidTimestamp(value) {
  if (typeof value !== "string") return false;
  const match = TIMESTAMP_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (month < 1 || month > 12 || day < 1) return false;
  const days = [
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  if (day > days[month - 1]) return false;
  return hour <= 23 && minute <= 59 && second <= 59;
}

function normalizeActor(actor) {
  if (
    !isPlainObject(actor) ||
    !hasExactKeys(actor, ACTOR_KEYS) ||
    !isValidId(actor.id) ||
    actor.kind !== "synthetic"
  ) {
    return null;
  }
  return { id: actor.id, kind: "synthetic" };
}

function normalizeContent(entry, { path, allowStateFields }) {
  if (!isPlainObject(entry)) {
    throw new Error(`borrador sintético inválido: ${path}`);
  }
  const allowed = allowStateFields ? DRAFT_STATE_KEYS : DRAFT_KEYS;
  const required = allowStateFields ? DRAFT_STATE_KEYS : DRAFT_REQUIRED_KEYS;
  if (!hasExactKeys(entry, allowed, required)) {
    throw new Error(`borrador sintético inválido: ${path}`);
  }
  if (!isValidId(entry.draftId)) {
    throw new Error(`borrador sintético inválido: ${path}.draftId`);
  }
  if (entry.synthetic !== true) {
    throw new Error(`borrador sintético inválido: ${path}.synthetic`);
  }
  if (!isCleanText(entry.title, 200)) {
    throw new Error(`borrador sintético inválido: ${path}.title`);
  }
  if (!isCleanText(entry.summary, 1000)) {
    throw new Error(`borrador sintético inválido: ${path}.summary`);
  }
  if (
    entry.organization !== undefined &&
    entry.organization !== null &&
    !isCleanText(entry.organization, 160)
  ) {
    throw new Error(`borrador sintético inválido: ${path}.organization`);
  }
  return {
    draftId: entry.draftId,
    synthetic: true,
    title: entry.title,
    summary: entry.summary,
    organization:
      entry.organization === undefined || entry.organization === null
        ? null
        : entry.organization,
  };
}

function validateBinding(value, revision) {
  if (value === null) return true;
  if (
    !isPlainObject(value) ||
    !hasExactKeys(value, BINDING_KEYS) ||
    !isPositiveRevision(value.revision) ||
    value.revision > revision ||
    !isValidId(value.actorId) ||
    !isValidTimestamp(value.at)
  ) {
    return false;
  }
  return true;
}

function validateEvent(event, index) {
  if (
    !isPlainObject(event) ||
    !hasExactKeys(event, EVENT_KEYS) ||
    event.sequence !== index + 1 ||
    !EDITORIAL_ACTIONS.includes(event.action) ||
    !isValidId(event.draftId) ||
    normalizeActor(event.actor) === null ||
    !isValidTimestamp(event.at) ||
    !isPositiveRevision(event.revisionBefore) ||
    !isPositiveRevision(event.revisionAfter) ||
    !DRAFT_STATUSES.includes(event.statusBefore) ||
    !DRAFT_STATUSES.includes(event.statusAfter) ||
    !Array.isArray(event.changedFields)
  ) {
    return false;
  }
  const fields = event.changedFields;
  if (fields.length > 3) return false;
  let previousIndex = -1;
  for (const field of fields) {
    const indexInCanonical = CHANGE_FIELDS.indexOf(field);
    if (indexInCanonical <= previousIndex) return false;
    previousIndex = indexInCanonical;
  }
  if (event.action === "edit") {
    if (
      fields.length === 0 ||
      event.revisionAfter !== event.revisionBefore + 1 ||
      event.statusAfter !== "pending_review" ||
      event.statusBefore === "discarded"
    ) {
      return false;
    }
  } else {
    if (
      fields.length !== 0 ||
      event.revisionAfter !== event.revisionBefore
    ) {
      return false;
    }
    if (event.action === "review") {
      if (
        event.statusAfter !== "reviewed" ||
        (event.statusBefore !== "pending_review" &&
          event.statusBefore !== "reviewed")
      ) return false;
    } else if (event.action === "approve") {
      if (event.statusBefore !== "reviewed" || event.statusAfter !== "approved") {
        return false;
      }
    } else if (event.statusBefore === "discarded" || event.statusAfter !== "discarded") {
      return false;
    }
  }
  return true;
}

function sameBinding(actual, expected) {
  if (actual === null || expected === null) return actual === expected;
  return (
    actual.revision === expected.revision &&
    actual.actorId === expected.actorId &&
    actual.at === expected.at
  );
}

function validateDraftState(draft, index, seenIds) {
  if (!isPlainObject(draft)) return false;
  const normalized = normalizeContent(draft, {
    path: `drafts[${index}]`,
    allowStateFields: true,
  });
  if (seenIds.has(normalized.draftId)) return false;
  seenIds.add(normalized.draftId);
  if (!isPositiveRevision(draft.revision)) return false;
  if (!DRAFT_STATUSES.includes(draft.status)) return false;
  if (!validateBinding(draft.review, draft.revision)) return false;
  if (!validateBinding(draft.approval, draft.revision)) return false;

  if (draft.status === "pending_review") {
    return draft.review === null && draft.approval === null;
  }
  if (draft.status === "reviewed") {
    return (
      draft.review !== null &&
      draft.review.revision === draft.revision &&
      draft.approval === null
    );
  }
  if (draft.status === "approved") {
    return (
      draft.review !== null &&
      draft.review.revision === draft.revision &&
      draft.approval !== null &&
      draft.approval.revision === draft.revision
    );
  }
  return draft.review === null && draft.approval === null;
}

function isValidState(state) {
  try {
    return validateState(state);
  } catch {
    return false;
  }
}

function validateState(state) {
  if (!isPlainObject(state)) return false;
  if (!hasExactKeys(state, new Set(["schema", "drafts", "audit"]))) {
    return false;
  }
  if (
    state.schema !== EDITORIAL_SCHEMA ||
    !Array.isArray(state.drafts) ||
    !Array.isArray(state.audit)
  ) {
    return false;
  }
  const seenIds = new Set();
  if (state.drafts.some((draft, index) => !validateDraftState(draft, index, seenIds))) {
    return false;
  }
  if (
    state.audit.some(
      (event, index) =>
        !validateEvent(event, index) || !seenIds.has(event.draftId),
    )
  ) {
    return false;
  }
  const replay = new Map(
    state.drafts.map((draft) => [
      draft.draftId,
      { revision: 1, status: "pending_review", review: null, approval: null },
    ]),
  );
  for (const event of state.audit) {
    const current = replay.get(event.draftId);
    if (
      current.revision !== event.revisionBefore ||
      current.status !== event.statusBefore
    ) return false;
    if (event.action === "review") {
      current.status = "reviewed";
      current.review = {
        revision: current.revision,
        actorId: event.actor.id,
        at: event.at,
      };
      current.approval = null;
    } else if (event.action === "edit") {
      current.revision += 1;
      current.status = "pending_review";
      current.review = null;
      current.approval = null;
    } else if (event.action === "approve") {
      current.status = "approved";
      current.approval = {
        revision: current.revision,
        actorId: event.actor.id,
        at: event.at,
      };
    } else {
      current.status = "discarded";
      current.review = null;
      current.approval = null;
    }
    if (
      current.revision !== event.revisionAfter ||
      current.status !== event.statusAfter
    ) return false;
  }
  for (const draft of state.drafts) {
    const current = replay.get(draft.draftId);
    if (
      current.revision !== draft.revision ||
      current.status !== draft.status ||
      !sameBinding(current.review, draft.review) ||
      !sameBinding(current.approval, draft.approval)
    ) return false;
  }
  return true;
}

function deepFreeze(value) {
  if (
    value !== null &&
    typeof value === "object" &&
    !Object.isFrozen(value)
  ) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function cloneBinding(binding) {
  return binding === null ? null : { ...binding };
}

function cloneDraft(draft) {
  return {
    draftId: draft.draftId,
    synthetic: true,
    title: draft.title,
    summary: draft.summary,
    organization: draft.organization,
    revision: draft.revision,
    status: draft.status,
    review: cloneBinding(draft.review),
    approval: cloneBinding(draft.approval),
  };
}

function cloneEvent(event) {
  return {
    sequence: event.sequence,
    action: event.action,
    draftId: event.draftId,
    actor: { ...event.actor },
    at: event.at,
    revisionBefore: event.revisionBefore,
    revisionAfter: event.revisionAfter,
    statusBefore: event.statusBefore,
    statusAfter: event.statusAfter,
    changedFields: [...event.changedFields],
  };
}

export function createEditorialState(drafts) {
  if (!Array.isArray(drafts)) {
    throw new Error("borrador sintético inválido: drafts");
  }
  const seenIds = new Set();
  const normalizedDrafts = drafts.map((entry, index) => {
    const content = normalizeContent(entry, {
      path: `drafts[${index}]`,
      allowStateFields: false,
    });
    if (seenIds.has(content.draftId)) {
      throw new Error(`borrador sintético inválido: drafts[${index}].draftId`);
    }
    seenIds.add(content.draftId);
    return {
      ...content,
      revision: 1,
      status: "pending_review",
      review: null,
      approval: null,
    };
  });
  return deepFreeze({
    schema: EDITORIAL_SCHEMA,
    drafts: normalizedDrafts,
    audit: [],
  });
}

function reject(code, message) {
  return Object.freeze({
    ok: false,
    error: Object.freeze({ code, message }),
  });
}

function invalidAction() {
  return reject("INVALID_ACTION", "acción editorial inválida");
}

function actionShapeError(action) {
  if (!isPlainObject(action)) return invalidAction();
  if (typeof action.type !== "string" || !EDITORIAL_ACTIONS.includes(action.type)) {
    return invalidAction();
  }
  const allowed = new Set(COMMON_ACTION_KEYS);
  if (action.type === "edit") allowed.add("changes");
  if (!hasExactKeys(action, allowed)) return invalidAction();
  if (!isValidId(action.draftId)) return invalidAction();
  if (!isPositiveRevision(action.expectedRevision)) return invalidAction();
  return null;
}

function parseChanges(changes, draft) {
  if (!isPlainObject(changes) || !hasExactKeys(changes, CHANGE_KEYS, new Set())) {
    return null;
  }
  const keys = Object.keys(changes);
  if (keys.length === 0) return null;
  const nextValues = {};
  const changedFields = [];
  for (const key of keys) {
    if (!CHANGE_KEYS.has(key)) return null;
    const value = changes[key];
    if (key === "organization") {
      if (value !== null && !isCleanText(value, 160)) return null;
    } else if (key === "title") {
      if (!isCleanText(value, 200)) return null;
    } else if (key === "summary") {
      if (!isCleanText(value, 1000)) return null;
    } else {
      return null;
    }
    nextValues[key] = value;
    if (value !== draft[key]) changedFields.push(key);
  }
  if (changedFields.length === 0) return null;
  changedFields.sort(
    (left, right) => CHANGE_FIELDS.indexOf(left) - CHANGE_FIELDS.indexOf(right),
  );
  return { nextValues, changedFields };
}

export function applyEditorialAction(state, action) {
  if (!isValidState(state)) {
    return reject("INVALID_STATE", "estado editorial inválido");
  }
  const shapeError = actionShapeError(action);
  if (shapeError) return shapeError;
  if (!isValidTimestamp(action.at)) {
    return reject("INVALID_TIMESTAMP", "marca de tiempo sintética inválida");
  }
  const actor = normalizeActor(action.actor);
  if (actor === null) {
    return reject(
      "INVALID_ACTOR",
      "actor sintético inválido (se requiere id válido y kind synthetic)",
    );
  }

  const draftIndex = state.drafts.findIndex(
    (draft) => draft.draftId === action.draftId,
  );
  if (draftIndex === -1) {
    return reject("DRAFT_NOT_FOUND", "borrador no encontrado");
  }
  const draft = state.drafts[draftIndex];
  if (action.expectedRevision !== draft.revision) {
    return reject(
      "STALE_REVISION",
      `revisión obsoleta: se esperaba ${action.expectedRevision}, actual ${draft.revision}`,
    );
  }
  if (draft.status === "discarded") {
    return reject(
      "INVALID_TRANSITION",
      "transición no permitida desde discarded",
    );
  }

  let updated;
  let changedFields = [];
  if (action.type === "review") {
    if (draft.status === "approved") {
      return reject(
        "INVALID_TRANSITION",
        "transición no permitida desde approved",
      );
    }
    updated = {
      ...cloneDraft(draft),
      status: "reviewed",
      review: {
        revision: draft.revision,
        actorId: actor.id,
        at: action.at,
      },
      approval: null,
    };
  } else if (action.type === "edit") {
    const parsed = parseChanges(action.changes, draft);
    if (parsed === null) {
      return reject(
        "INVALID_CHANGES",
        "cambios de borrador inválidos o sin efecto",
      );
    }
    if (!Number.isSafeInteger(draft.revision + 1)) {
      return reject("INVALID_TRANSITION", "límite de revisiones alcanzado");
    }
    changedFields = parsed.changedFields;
    updated = {
      ...cloneDraft(draft),
      ...parsed.nextValues,
      revision: draft.revision + 1,
      status: "pending_review",
      review: null,
      approval: null,
    };
  } else if (action.type === "approve") {
    if (draft.status === "approved") {
      return reject(
        "INVALID_TRANSITION",
        "transición no permitida desde approved",
      );
    }
    if (
      draft.status !== "reviewed" ||
      draft.review === null ||
      draft.review.revision !== draft.revision
    ) {
      return reject(
        "REVIEW_REQUIRED",
        "aprobación requiere revisión vigente de la revisión actual",
      );
    }
    updated = {
      ...cloneDraft(draft),
      status: "approved",
      approval: {
        revision: draft.revision,
        actorId: actor.id,
        at: action.at,
      },
    };
  } else {
    updated = {
      ...cloneDraft(draft),
      status: "discarded",
      review: null,
      approval: null,
    };
  }

  const event = {
    sequence: state.audit.length + 1,
    action: action.type,
    draftId: draft.draftId,
    actor,
    at: action.at,
    revisionBefore: draft.revision,
    revisionAfter: updated.revision,
    statusBefore: draft.status,
    statusAfter: updated.status,
    changedFields,
  };
  const nextState = {
    schema: EDITORIAL_SCHEMA,
    drafts: state.drafts.map((entry, index) =>
      index === draftIndex ? updated : cloneDraft(entry),
    ),
    audit: [...state.audit.map(cloneEvent), event],
  };
  deepFreeze(nextState);
  return Object.freeze({ ok: true, state: nextState, event });
}
