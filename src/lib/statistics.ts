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
