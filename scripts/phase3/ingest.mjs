import { classifyMetadata, normalizeTitle } from "./taxonomy.mjs";

function candidateKey(row) {
  return `${row.source_id}\u0000${row.item_id}`;
}

function compareCandidate(left, right) {
  if (left.source_id !== right.source_id) return left.source_id < right.source_id ? -1 : 1;
  if (left.item_id !== right.item_id) return left.item_id < right.item_id ? -1 : 1;
  return 0;
}

export function ingestBatch(db, source, items) {
  const classified = items.map((item) => ({
    ...item,
    ...classifyMetadata(item.title, item.summary),
  }));

  let inserted = 0;
  let duplicates = 0;
  let hints = 0;

  const existingStmt = db.prepare(
    "SELECT 1 AS found FROM drafts WHERE source_id = ? AND item_id = ?",
  );
  const urlCandidateStmt = db.prepare(`
    SELECT source_id, item_id, source_url, title, published_at
    FROM drafts
    WHERE source_url = ?
    ORDER BY source_id ASC, item_id ASC
  `);
  const dateCandidateStmt = db.prepare(`
    SELECT source_id, item_id, source_url, title, published_at
    FROM drafts
    WHERE published_at = ?
    ORDER BY source_id ASC, item_id ASC
  `);
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO drafts (
      source_id, item_id, source_name, source_url, title, organization,
      published_at, incident_type, sector, detected, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')
  `);
  const hintStmt = db.prepare(`
    INSERT OR IGNORE INTO match_hints (
      source_id, item_id, hint_source_id, hint_item_id, reason
    ) VALUES (?, ?, ?, ?, ?)
  `);

  db.exec("BEGIN IMMEDIATE");
  try {
    for (const item of classified) {
      if (existingStmt.get(source.id, item.itemId)) {
        duplicates += 1;
        continue;
      }
      const normalizedTitle = normalizeTitle(item.title);
      const matches = new Map();
      for (const candidate of urlCandidateStmt.all(item.url)) {
        matches.set(candidateKey(candidate), { candidate, urlMatch: true });
      }
      for (const candidate of dateCandidateStmt.all(item.publishedAt)) {
        const key = candidateKey(candidate);
        if (matches.has(key)) continue;
        if (normalizeTitle(candidate.title) === normalizedTitle) {
          matches.set(key, { candidate, urlMatch: false });
        }
      }
      const run = insertStmt.run(
        source.id,
        item.itemId,
        source.name,
        item.url,
        item.title,
        item.organization,
        item.publishedAt,
        item.type,
        item.sector,
        item.detected ? 1 : 0,
      );
      if (Number(run.changes) === 0) {
        duplicates += 1;
        continue;
      }
      inserted += 1;
      const ordered = [...matches.values()]
        .map((entry) => entry.candidate)
        .sort(compareCandidate);
      for (const candidate of ordered) {
        const urlMatch = matches.get(candidateKey(candidate)).urlMatch;
        let reason = null;
        if (urlMatch) {
          reason = "url_coincidente";
        } else if (
          candidate.published_at === item.publishedAt &&
          normalizeTitle(candidate.title) === normalizedTitle
        ) {
          reason = "titulo_y_fecha_coincidentes";
        }
        if (reason) {
          const hintRun = hintStmt.run(
            source.id,
            item.itemId,
            candidate.source_id,
            candidate.item_id,
            reason,
          );
          if (Number(hintRun.changes) > 0) hints += 1;
        }
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Preserve the original failure without exposing payload data.
    }
    throw error;
  }

  return { received: items.length, inserted, duplicates, hints };
}

export function listDrafts(db) {
  const rows = db
    .prepare(`
      SELECT source_id, source_name, item_id, source_url, published_at,
             title, organization, incident_type, sector, detected, status
      FROM drafts
      ORDER BY source_id ASC, item_id ASC
    `)
    .all();
  return rows.map((row) => ({
    sourceId: row.source_id,
    sourceName: row.source_name,
    itemId: row.item_id,
    sourceUrl: row.source_url,
    publishedAt: row.published_at,
    title: row.title,
    organization: row.organization ?? null,
    type: row.incident_type,
    sector: row.sector,
    detected: Boolean(row.detected),
    status: row.status,
  }));
}
