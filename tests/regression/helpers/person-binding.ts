/**
 * Sprint 153 (ADR-111, R4): proves that a people-data read projects its response through the named shared
 * allowlist in the handler that serves it, not merely somewhere in the service.
 *
 * A binding names the handler (`file` and the `route` literal it registers) and, for each allowlist, one or
 * more hop chains: the functions the response passes through on its way out. Each hop must be referenced by
 * the block before it; the last block must call `projectPersonRow(s)` with the allowlist name, either as a
 * literal or as a parameter that every hop passes the literal down to (a wrapper such as
 * `shapePartyRow('fusion_proposal', …)`). The checker reads source text only; the contract tests own runtime
 * behaviour.
 */
export type Hop = string; // "fn", or "path/from/repo/root.ts#fn" for a function in another file
export interface PersonBinding {
  /** Repo-relative source file that registers the handler. */
  file: string;
  /** HTTP method of the registration, default GET. */
  method?: string;
  /** The route literal exactly as registered in `file`. */
  route: string;
  /**
   * For a handler registered in a loop (the route literal appears in a table, not in a `.get(` call): the
   * function that builds the handler, where the chains start.
   */
  start?: string;
  /** Allowlist name -> hop chains. An empty chain means the handler block projects it itself. */
  projections: Record<string, Hop[][]>;
}
export type ReadSource = (repoRelativePath: string) => string | null;

/** `s` as a literal inside a RegExp source. */
export const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The lines from `startLine` to the end of the construct it opens (by indentation). */
function blockFrom(lines: string[], startLine: number): string {
  const indent = (lines[startLine].match(/^[ \t]*/) ?? [''])[0].length;
  const out = [lines[startLine]];
  for (let i = startLine + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') { out.push(line); continue; }
    const lineIndent = (line.match(/^[ \t]*/) ?? [''])[0].length;
    if (lineIndent <= indent) {
      if (!/^\s*[})\]]/.test(line)) break;
      out.push(line);
      // `): Type {` after a multi-line parameter list reopens the construct; anything else closes it.
      if (!/[{([]\s*$|=>\s*$/.test(line)) break;
      continue;
    }
    out.push(line);
  }
  return out.join('\n');
}

/** The block of a route registration, or null. */
function handlerBlock(source: string, method: string, route: string): string | null {
  const lines = source.split('\n');
  const re = new RegExp(`\\.${method.toLowerCase()}\\(\\s*['"\`]${escape(route)}['"\`]`);
  const at = lines.findIndex((line) => re.test(line));
  return at < 0 ? null : blockFrom(lines, at);
}

/** The block of a named function (declaration, const arrow, or class method), with its first parameter. */
function functionBlock(source: string, fn: string): { block: string; firstParam: string | null } | null {
  const lines = source.split('\n');
  const name = escape(fn);
  const patterns = [
    new RegExp(`^\\s*(export\\s+)?(async\\s+)?function\\s+${name}\\b`),
    new RegExp(`^\\s*(export\\s+)?const\\s+${name}\\s*[:=]`),
    // a class method: a declaration line that ends by opening its body
    new RegExp(`^\\s+((public|private|protected|static|async)\\s+)*${name}\\s*(<[^(]*>)?\\(.*\\)\\s*(:[^=]*)?\\{\\s*$`),
    // a class method whose parameters run over several lines
    new RegExp(`^\\s+((public|private|protected|static|async)\\s+)+${name}\\s*(<[^(]*>)?\\(\\s*$`),
  ];
  for (const re of patterns) {
    const at = lines.findIndex((line) => re.test(line));
    if (at < 0) continue;
    const block = blockFrom(lines, at);
    const param = block.match(new RegExp(`${name}\\s*(?:<[^(]*>)?\\s*(?:=\\s*(?:async\\s*)?)?\\(\\s*(\\w+)`));
    return { block, firstParam: param ? param[1] : null };
  }
  return null;
}

/**
 * Source with comments blanked (line structure kept), so a comment that names a helper or an allowlist never counts
 * as a call. A `//` after `:` or inside a quote-adjacent position (a URL in a string) is left alone.
 */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\w\\])\/\/.*$/gm, '$1');
}

const projectionCall = (token: string) =>
  new RegExp(`projectPersonRows?\\(\\s*${token}`);

/** Problems with one allowlist's chain, or [] when the handler provably projects through it. */
function checkChain(binding: PersonBinding, allowlist: string, chain: Hop[], read: ReadSource): string[] {
  const where = `${binding.file} ${binding.route} -> ${allowlist} via [${chain.join(' > ')}]`;
  const readCode: ReadSource = (rel) => {
    const raw = read(rel);
    return raw === null ? null : stripComments(raw);
  };
  const source = readCode(binding.file);
  if (source === null) return [`${where}: ${binding.file} is missing`];
  let block: string | null;
  if (binding.start) {
    if (!new RegExp(`['"\`]${escape(binding.route)}['"\`]`).test(source)) {
      return [`${where}: the route literal is not registered in ${binding.file}`];
    }
    block = functionBlock(source, binding.start)?.block ?? null;
    if (block === null) return [`${where}: start function ${binding.start} not found`];
  } else {
    block = handlerBlock(source, binding.method ?? 'get', binding.route);
    if (block === null) return [`${where}: no ${binding.method ?? 'get'} handler for the route`];
  }

  const literal = `['"]${escape(allowlist)}['"]`;
  // The token the final projection must use: the literal, or a parameter the literal was passed down as.
  let token = literal;
  for (const hop of chain) {
    const [file, fn] = hop.includes('#') ? hop.split('#') : [binding.file, hop];
    // Reached means called, or handed on as a callback (`.map(fn)`), not merely named.
    if (!new RegExp(`\\b${escape(fn)}\\b(?=\\s*[(),])`).test(block)) {
      return [`${where}: ${fn} is not reached from the block before it`];
    }
    const passes = new RegExp(`\\b${escape(fn)}\\(\\s*${token}`).test(block);
    if (token !== literal && !passes) return [`${where}: ${fn} is not passed the allowlist name`];
    const hopSource = readCode(file);
    if (hopSource === null) return [`${where}: ${file} is missing`];
    const found = functionBlock(hopSource, fn);
    if (!found) return [`${where}: function ${fn} not found in ${file}`];
    if (passes) {
      if (!found.firstParam) return [`${where}: ${fn} takes no parameter for the allowlist name`];
      token = `${escape(found.firstParam)}\\b`;
    }
    block = found.block;
  }
  return projectionCall(token).test(block) ? [] : [`${where}: the last block does not project through ${allowlist}`];
}

/** Every problem with a binding against the allowlists an entry names (nested ones may come from a parent). */
export function checkBinding(
  binding: PersonBinding,
  allowlists: string[],
  nestedOf: (name: string) => string[],
  read: ReadSource,
): string[] {
  const problems: string[] = [];
  const bound = Object.keys(binding.projections);
  for (const name of bound) {
    if (!allowlists.includes(name)) problems.push(`${binding.route}: binds ${name}, which the entry does not name`);
    const chains = binding.projections[name];
    if (!chains.length) problems.push(`${binding.route}: ${name} has no chain`);
    for (const chain of chains) problems.push(...checkChain(binding, name, chain, read));
  }
  // A nested allowlist is applied by projectPersonRow inside its parent; it needs a bound parent.
  const reachable = new Set(bound);
  for (let grew = true; grew;) {
    grew = false;
    for (const name of [...reachable]) {
      for (const child of nestedOf(name)) if (!reachable.has(child)) { reachable.add(child); grew = true; }
    }
  }
  for (const name of allowlists) {
    if (!reachable.has(name)) problems.push(`${binding.route}: ${name} is neither bound nor nested in a bound allowlist`);
  }
  return problems;
}

/** Every route a file registers for `method`, in order. */
export function registeredRoutes(source: string, method = 'get'): string[] {
  const re = new RegExp(`\\.${method}\\(\\s*['"\`]([^'"\`]+)['"\`]`, 'g');
  return [...source.matchAll(re)].map((m) => m[1]);
}
