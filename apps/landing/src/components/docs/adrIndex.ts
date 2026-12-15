import conceptsData from '@/data/docs/concepts.json';
import type { AdrIndexEntry, StatusLegendRow } from './adrStatus';

/** The published ADR index (concepts.json) with its Sprint 154 status fields, typed once for every docs page. */
export const adrIndex = {
  concepts: conceptsData.concepts as AdrIndexEntry[],
  statusLegend: conceptsData.statusLegend as StatusLegendRow[],
};
