'use strict';

// Sprint 152 B7 (ADR-110, spec B6): the demo link report, `kg demos [--json]`. It reads the built graph: every curated
// demo story with the concepts and ADRs it demonstrates, and every concept page no story demonstrates. Unknown keys and
// targets have no edge, so they never appear here; the count of DEMONSTRATES_* warnings points to `kg check`.

const { oneLine } = require('./errors');

const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Pure: the graph from buildGraph.
function demoReport(graph) {
  const targets = new Map();
  const demonstrated = new Set();
  for (const edge of graph.edges) {
    if (edge.type !== 'demonstrates') continue;
    if (!targets.has(edge.from)) targets.set(edge.from, []);
    targets.get(edge.from).push(edge.to);
    demonstrated.add(edge.to);
  }
  const stories = graph.nodes.filter(node => node.type === 'DemoStory')
    .map(node => ({ key: node.label, targets: [...(targets.get(node.id) || [])].sort(compareText) }))
    .sort((a, b) => compareText(a.key, b.key));
  const undemonstratedConcepts = graph.nodes
    .filter(node => node.type === 'Concept' && node.attributes.kind === 'concept' && !demonstrated.has(node.id))
    .map(node => node.id)
    .sort(compareText);
  const warnings = graph.diagnostics.filter(item => item.code.startsWith('DEMONSTRATES_')).length;
  return { stories, undemonstratedConcepts, warnings };
}

function renderDemoReport(report) {
  const unlinked = report.stories.filter(story => !story.targets.length).length;
  const lines = [`Demo stories: ${report.stories.length}, ${unlinked} with no link`];
  for (const story of report.stories) {
    lines.push(`  ${oneLine(story.key)}: ${story.targets.length ? story.targets.map(oneLine).join(', ') : 'no link'}`);
  }
  lines.push(`Concept pages no story demonstrates: ${report.undemonstratedConcepts.length}`);
  for (const id of report.undemonstratedConcepts) lines.push(`  ${oneLine(id)}`);
  if (report.warnings) lines.push(`Demo link warnings: ${report.warnings} (kg check lists them)`);
  return `${lines.join('\n')}\n`;
}

module.exports = { demoReport, renderDemoReport };
