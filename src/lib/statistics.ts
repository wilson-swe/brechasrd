import { filterIncidents, type Incident } from './incidents.ts';

function countBy(records: readonly Incident[], labelFor: (record: Incident) => string) {
  const counts = new Map<string, number>();
  for (const record of records) {
    const label = labelFor(record);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts];
}

const byCountThenLabel = ([a, countA]: [string, number], [b, countB]: [string, number]) =>
  countB - countA || a.localeCompare(b, 'es-DO');

export interface HomeStatisticRow {
  label: string;
  verified: number;
  pending: number;
  total: number;
}

export function summarizeHomeStatistics(incidents: readonly Incident[]) {
  const verifiedRecords = filterIncidents(incidents, { status: 'verificado' });
  const pendingRecords = incidents.filter((incident) => incident.status !== 'verificado');
  const countRows = (labelFor: (record: Incident) => string): HomeStatisticRow[] => {
    const counts = new Map<string, { verified: number; pending: number }>();
    for (const record of verifiedRecords) {
      const label = labelFor(record);
      const entry = counts.get(label) ?? { verified: 0, pending: 0 };
      entry.verified += 1;
      counts.set(label, entry);
    }
    for (const record of pendingRecords) {
      const label = labelFor(record);
      const entry = counts.get(label) ?? { verified: 0, pending: 0 };
      entry.pending += 1;
      counts.set(label, entry);
    }
    return [...counts.entries()].map(([label, entry]) => ({
      label,
      verified: entry.verified,
      pending: entry.pending,
      total: entry.verified + entry.pending,
    }));
  };

  const byYear = countRows(({ incidentDate }) => incidentDate.slice(0, 4))
    .sort((a, b) => b.label.localeCompare(a.label));

  return {
    verified: verifiedRecords.length,
    pending: pendingRecords.length,
    total: verifiedRecords.length + pendingRecords.length,
    byYear,
    maxYearTotal: byYear.reduce((max, row) => Math.max(max, row.total), 0),
    byType: countRows(({ type }) => type)
      .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'es-DO')),
  };
}

export function summarizeStatistics(incidents: readonly Incident[]) {
  const records = filterIncidents(incidents, { status: 'verificado' });
  const latestPublication = records.reduce<string | null>(
    (latest, { publishedDate }) => latest === null || publishedDate > latest ? publishedDate : latest,
    null,
  );

  return {
    total: records.length,
    latestPublication,
    byYear: countBy(records, ({ incidentDate }) => incidentDate.slice(0, 4))
      .sort(([a], [b]) => a.localeCompare(b)),
    bySector: countBy(records, ({ sector }) => sector).sort(byCountThenLabel),
    byType: countBy(records, ({ type }) => type).sort(byCountThenLabel),
    withAffectedPeople: records.filter(({ affectedPeople }) => affectedPeople !== undefined).length,
  };
}
