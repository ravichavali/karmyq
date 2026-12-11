'use strict';

// Sprint 151 H1 (spec D7): an operational failure prints only structured fields, in one grammar:
//   <CODE> <path>:<line> (<type>)
// `code` comes from a closed pattern, `path` is a safe repo-relative path, `line` is a positive integer, and `type` is
// `<family>.<code>` from the closed allow-list below. Anything else prints as `-` or `unclassified`. The formatter
// never reads `error.message`, parser messages or source text: a parser message can quote the input it rejected.

const CODE_PATTERN = /^(?:KG_[A-Z0-9_]+|SOURCE_READ_ERROR|UNSAFE_SOURCE_PATH|UNSAFE_GRAPH_OUTPUT|ONTOLOGY_INPUT_ERROR)$/;
const FALLBACK_CODE = 'KG_OPERATIONAL_ERROR';
const UNCLASSIFIED = 'unclassified';

// The `yaml` package's ErrorCode union (node_modules/yaml/dist/errors.d.ts), plus the two failures parseOntology names.
const YAML_CODES = [
  'ALIAS_PROPS', 'BAD_ALIAS', 'BAD_COLLECTION_TYPE', 'BAD_DIRECTIVE', 'BAD_DQ_ESCAPE', 'BAD_INDENT', 'BAD_PROP_ORDER',
  'BAD_SCALAR_START', 'BLOCK_AS_IMPLICIT_KEY', 'BLOCK_IN_FLOW', 'DUPLICATE_KEY', 'IMPOSSIBLE', 'KEY_OVER_1024_CHARS',
  'MISSING_CHAR', 'MULTILINE_IMPLICIT_KEY', 'MULTIPLE_ANCHORS', 'MULTIPLE_DOCS', 'MULTIPLE_TAGS', 'NON_STRING_KEY',
  'RESOURCE_EXHAUSTION', 'TAB_AS_INDENT', 'TAG_RESOLVE_FAILED', 'UNEXPECTED_TOKEN',
  'PARSE_FAILED', 'CONVERSION_FAILED',
];
// Node's file-system error codes that a read, a realpath or a write can raise.
const FS_CODES = [
  'EACCES', 'EBUSY', 'EEXIST', 'EIO', 'EISDIR', 'ELOOP', 'EMFILE', 'ENAMETOOLONG', 'ENFILE', 'ENOENT', 'ENOSPC',
  'ENOTDIR', 'EPERM', 'EROFS', 'READ', 'WRITE',
];

const TYPES = new Set([
  ...YAML_CODES.map(code => `yaml.${code}`),
  ...FS_CODES.map(code => `fs.${code}`),
  'ontology.NOT_TEXT', 'ontology.VALIDATION',
  'json.SYNTAX', 'json.SHAPE',
  'typescript.PARSE',
  'path.UNSAFE', 'path.UNSAFE_OUTPUT',
  'git.LS_FILES',
  'schema.REGISTRY', 'schema.GOTCHA', 'schema.PUBLIC_OUTPUT', 'schema.DEMO_MANIFEST', 'schema.DESCRIBES',
  'schema.ADR_NAV', 'schema.REALIZES', 'schema.DEMONSTRATES',
  'graph.EVIDENCE',
  'input.MISSING', 'input.ARGUMENT',
  'loader.MODULE_NOT_FOUND', 'loader.REQUIRE',
]);

function isAllowedType(type) {
  return typeof type === 'string' && TYPES.has(type);
}

// A Node file-system error's own code, as an allow-listed type, or the fallback the caller names.
function fsType(cause, fallback = 'fs.READ') {
  const candidate = cause && typeof cause.code === 'string' ? `fs.${cause.code}` : '';
  return isAllowedType(candidate) ? candidate : fallback;
}

function safePath(value) {
  if (typeof value !== 'string' || value === '' || value.includes('\0')) return null;
  if (value.startsWith('/') || value.includes('\\') || /^[a-z]:/i.test(value)) return null;
  if (value.split('/').some(segment => segment === '..' || segment === '')) return null;
  return value;
}

function safeLine(value) {
  return Number.isInteger(value) && value > 0 ? value : null;
}

// Attach the structured fields to an error. `message` is the developer text; it may name the path and line, but the
// formatter never prints it.
function kgError(code, { path = null, line = null, type = UNCLASSIFIED, message } = {}, ErrorClass = Error) {
  const location = path === null ? '' : ` ${path}:${line === null ? '-' : line}`;
  const error = new ErrorClass(message === undefined ? `${code}${location}` : message);
  return attach(error, { code, path, line, type });
}

function attach(error, { code, path = null, line = null, type = UNCLASSIFIED }) {
  error.code = code;
  error.path = path;
  error.line = line;
  error.type = type;
  return error;
}

// Make a single line of a value that is already known to be safe (a code or a repo-relative path): a Git path may
// contain a newline or other control characters, which would forge a second output line.
function oneLine(value) {
  return String(value).replace(/[\u0000-\u001f\u007f]/g, ch => `\\x${ch.charCodeAt(0).toString(16).padStart(2, '0')}`);
}

function classify(error) {
  const code = error && typeof error.code === 'string' && CODE_PATTERN.test(error.code) ? error.code : null;
  if (!code) return { code: FALLBACK_CODE, path: null, line: null, type: UNCLASSIFIED };
  return {
    code,
    path: safePath(error.path),
    line: safeLine(error.line),
    type: isAllowedType(error.type) ? error.type : UNCLASSIFIED,
  };
}

function formatOperationalError(error) {
  const { code, path, line, type } = classify(error);
  return `${code} ${path === null ? '-' : oneLine(path)}:${line === null ? '-' : line} (${type})`;
}

module.exports = {
  CODE_PATTERN,
  FALLBACK_CODE,
  UNCLASSIFIED,
  attach,
  classify,
  formatOperationalError,
  fsType,
  isAllowedType,
  kgError,
  oneLine,
};
