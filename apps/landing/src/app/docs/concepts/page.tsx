import Link from 'next/link';
import {
  adrStatusClasses,
  adrStatusLabel,
  adrStatusSummary,
  type AdrIndexEntry,
  type StatusLegendRow,
} from '@/components/docs/adrStatus';
import conceptsData from '@/data/docs/concepts.json';

export default function ConceptsPage() {
  const concepts = conceptsData.concepts as AdrIndexEntry[];
  const statusLegend = conceptsData.statusLegend as StatusLegendRow[];
  const summary = adrStatusSummary(concepts, statusLegend);

  return (
    <div>
      <h1 className="heading-2 mb-2">Concepts & Decisions</h1>
      <p className="body-large mb-8">
        These are our decision records. Each one explains a choice we made and why. Every record opens in plain words anyone can follow. The full technical record is one click away, at the bottom of each page.
      </p>

      {/* Status summary: text labels with counts, in legend order */}
      <div className="flex flex-wrap gap-3 mb-8">
        {summary.map((item) => (
          <span key={item.status} className={`text-sm px-3 py-1 rounded-full ${adrStatusClasses(item.status)}`}>
            {item.partialCount > 0
              ? `${item.count} ${item.label} (${item.partialCount} partial)`
              : `${item.count} ${item.label}`}
          </span>
        ))}
      </div>

      {/* Legend, sourced from the ADR index Status Lifecycle table */}
      <section id="status-legend" className="mb-8">
        <h2 className="heading-3 mb-3">What the statuses mean</h2>
        <dl className="space-y-2">
          {statusLegend.map((row) => (
            <div key={row.status} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <dt>
                <span className={`text-xs px-2 py-0.5 rounded-full ${adrStatusClasses(row.status)}`}>{row.label}</span>
              </dt>
              <dd className="text-sm text-karmyq-brown-700">{row.meaning}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-karmyq-brown-700 mt-3">
          A record marked (partial) is implemented in part. Its status line says what remains.
        </p>
      </section>

      {/* All ADRs */}
      <div className="space-y-3">
        {concepts.map((concept) => (
          <Link
            key={concept.slug}
            href={`/docs/concepts/${concept.slug}`}
            className="block card !p-4 group"
          >
            <div className="flex items-start gap-3">
              <span className="text-xs font-mono text-karmyq-green-600 bg-karmyq-green-50 px-2 py-0.5 rounded shrink-0 mt-0.5">
                ADR-{concept.number}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-karmyq-brown-800 group-hover:text-karmyq-green-600 transition-colors">
                  {concept.title}
                </p>
                {concept.description && (
                  <p className="text-xs text-karmyq-brown-700 mt-1 line-clamp-2">
                    {concept.description}
                  </p>
                )}
                {concept.statusSuccessors.length > 0 && (
                  <p className="text-xs text-karmyq-brown-700 mt-1">
                    {`Superseded by ${concept.statusSuccessors.map((s) => `ADR-${s.number}`).join(', ')}`}
                  </p>
                )}
              </div>
              <span
                className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${
                  adrStatusClasses(concept.status)
                }`}
              >
                {adrStatusLabel(concept.status, statusLegend, concept.statusPartial)}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
