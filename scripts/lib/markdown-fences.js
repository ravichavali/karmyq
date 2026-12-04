/**
 * Fenced-code tracking shared by scripts/readability-check.js and scripts/adr-trim-audit.js.
 *
 * Backtick and tilde fences are supported. A closing fence must use the opener's character and be
 * at least as long. `scripts/generate-docs.ts` `maskCode` is deliberately separate: it also masks
 * inline code spans, for link rewriting, and its closer requires the line to end after the fence.
 */

const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})/;

/**
 * A line-by-line tracker. `step(line)` returns:
 *   'open'  the line opens a fence
 *   'body'  the line is inside a fence
 *   'close' the line closes the fence
 *   null    the line is outside any fence
 */
function createFenceTracker() {
  let fence = null;
  return function step(line) {
    const match = line.match(FENCE_RE);
    if (fence) {
      if (match && match[1][0] === fence[0] && match[1].length >= fence.length) {
        fence = null;
        return 'close';
      }
      return 'body';
    }
    if (match) {
      fence = match[1];
      return 'open';
    }
    return null;
  };
}

module.exports = { FENCE_RE, createFenceTracker };
