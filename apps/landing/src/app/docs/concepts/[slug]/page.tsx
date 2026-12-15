import { notFound } from 'next/navigation';
import fs from 'fs';
import path from 'path';
import Link from 'next/link';
import MarkdownContent from '@/components/docs/MarkdownContent';
import {
  adrStatusClasses,
  adrStatusLabel,
  adrStatusMeaning,
  type AdrIndexEntry,
  type StatusLegendRow,
} from '@/components/docs/adrStatus';
import conceptsData from '@/data/docs/concepts.json';

interface AdrDoc {
  slug: string;
  number: string;
  title: string;
  status: string;
  description: string;
  content: string;
  meta?: string | null;
  plain?: string | null;
  builders?: string | null;
  filename: string;
}

interface ConceptDoc {
  slug: string;
  title: string;
  description: string;
  content: string;
}

type DocPage = AdrDoc | ConceptDoc;

function isAdr(doc: DocPage): doc is AdrDoc {
  return 'number' in doc && 'status' in doc;
}

const DOCS_DIR = path.join(process.cwd(), 'src', 'data', 'docs', 'concepts');

function getDoc(slug: string): DocPage | null {
  try {
    const filePath = path.join(DOCS_DIR, `${slug}.json`);
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function generateStaticParams() {
  // ADR slugs from concepts.json index
  const adrSlugs = conceptsData.concepts.map((c) => ({ slug: c.slug }));

  // Non-ADR concept page slugs from the concepts/ directory
  const conceptSlugs = fs
    .readdirSync(DOCS_DIR)
    .filter((f) => f.endsWith('.json') && !f.startsWith('adr-'))
    .map((f) => ({ slug: f.replace('.json', '') }));

  return [...adrSlugs, ...conceptSlugs];
}

export default async function ConceptPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = getDoc(slug);
  if (!doc) notFound();
  // The taxonomy (qualifier, successors, legend) is published in the concepts.json index only.
  const entry = (conceptsData.concepts as AdrIndexEntry[]).find((c) => c.slug === slug);
  const statusLegend = conceptsData.statusLegend as StatusLegendRow[];
  const meaning = entry ? adrStatusMeaning(entry.status, statusLegend) : null;

  return (
    <div>
      <Link
        href="/docs/concepts"
        className="text-sm text-karmyq-brown-700 hover:text-karmyq-green-600 transition-colors mb-4 inline-flex items-center gap-1"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Back
      </Link>

      {isAdr(doc) && (
        <div className="flex items-center gap-3 mb-2">
          <span className="text-sm font-mono text-karmyq-green-600 bg-karmyq-green-50 px-2 py-0.5 rounded">
            ADR-{doc.number}
          </span>
          <span className={`text-sm px-2 py-0.5 rounded-full ${adrStatusClasses(doc.status)}`}>
            {adrStatusLabel(doc.status, statusLegend, entry?.statusPartial ?? false)}
          </span>
        </div>
      )}

      {isAdr(doc) && (
        <div className="mb-4 text-sm text-karmyq-brown-700 space-y-1">
          {meaning && <p>{`Status meaning: ${meaning}`}</p>}
          {entry?.statusPartial && <p>Only part of this decision is implemented. The status line below says what remains.</p>}
          {entry && entry.statusSuccessors.length > 0 && (
            <div>
              <p>Superseded by:</p>
              <ul className="list-disc ml-5">
                {entry.statusSuccessors.map((successor) => (
                  <li key={successor.slug}>
                    <Link
                      href={`/docs/concepts/${successor.slug}`}
                      className="text-karmyq-green-800 underline hover:text-karmyq-green-600 transition-colors"
                    >
                      {successor.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p>
            <Link
              href="/docs/concepts#status-legend"
              className="text-karmyq-green-800 underline hover:text-karmyq-green-600 transition-colors"
            >
              What the statuses mean
            </Link>
          </p>
        </div>
      )}

      <h1 className="heading-2 mb-6">{doc.title}</h1>

      {isAdr(doc) && doc.plain && doc.builders ? (
        <>
          {doc.meta && <MarkdownContent content={doc.meta} />}
          <MarkdownContent content={doc.plain} />
          <details className="adr-builders mt-8">
            <summary>For builders: the full technical record</summary>
            <MarkdownContent content={doc.builders} />
          </details>
        </>
      ) : (
        <MarkdownContent content={doc.content} />
      )}
    </div>
  );
}
