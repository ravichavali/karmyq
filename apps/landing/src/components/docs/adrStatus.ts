/**
 * Shared status badge classes for ADR pages (the index and the [slug] page).
 * Every pair is a karmyq palette pair; the Sprint 149 contrast gate checks each one.
 */
export function adrStatusClasses(status: string): string {
  switch (status) {
    case 'implemented':
      return 'bg-karmyq-green-50 text-karmyq-green-800';
    case 'accepted':
      return 'bg-karmyq-teal-50 text-karmyq-teal-800';
    case 'proposed':
      return 'bg-karmyq-orange-50 text-karmyq-orange-800';
    default:
      // superseded, deprecated and anything unknown
      return 'bg-karmyq-brown-100 text-karmyq-brown-800';
  }
}

/** One row of the concepts.json `statusLegend`, parsed from the ADR index Status Lifecycle table by the generator. */
export interface StatusLegendRow {
  status: string;
  label: string;
  meaning: string;
}

/** A resolved successor of a superseded ADR, as the generator publishes it. */
export interface AdrSuccessor {
  number: string;
  slug: string;
  title: string;
}

export const PARTIAL_MARKER = 'partial';

/** The legend row for a status, or undefined when the status is outside the legend. */
function legendRow(status: string, legend: StatusLegendRow[]): StatusLegendRow | undefined {
  return legend.find((row) => row.status === status);
}

/**
 * The visible status text: the legend label, plus a visible "(partial)" marker for a partially implemented ADR.
 * A status outside the legend shows as written. Colour never carries either fact.
 */
export function adrStatusLabel(status: string, legend: StatusLegendRow[], partial = false): string {
  const label = legendRow(status, legend)?.label ?? status;
  return partial ? `${label} (${PARTIAL_MARKER})` : label;
}

/** The legend's meaning for a status, or null when the status is outside the legend. */
export function adrStatusMeaning(status: string, legend: StatusLegendRow[]): string | null {
  return legendRow(status, legend)?.meaning ?? null;
}

export interface AdrStatusCount {
  status: string;
  label: string;
  count: number;
  partialCount: number;
}

/** Counts per legend status in legend order (empty ones omitted), then an `other` entry for any status outside it. */
export function adrStatusSummary(
  concepts: Array<{ status: string; statusPartial: boolean }>,
  legend: StatusLegendRow[],
): AdrStatusCount[] {
  const known = new Set(legend.map((row) => row.status));
  const tally = (status: string, label: string, items: typeof concepts): AdrStatusCount => ({
    status,
    label,
    count: items.length,
    partialCount: items.filter((c) => c.statusPartial).length,
  });
  const rows = legend.map((row) => tally(row.status, row.label, concepts.filter((c) => c.status === row.status)));
  rows.push(tally('other', 'other', concepts.filter((c) => !known.has(c.status))));
  return rows.filter((row) => row.count > 0);
}

/** One concepts.json index entry, with the Sprint 154 status fields. */
export interface AdrIndexEntry {
  slug: string;
  number: string;
  title: string;
  status: string;
  description: string;
  statusDetail: string | null;
  statusPartial: boolean;
  statusSuccessors: AdrSuccessor[];
}
