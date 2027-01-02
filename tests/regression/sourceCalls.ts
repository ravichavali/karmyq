import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as ts from 'typescript';

const root = path.resolve(__dirname, '../..');
export const read = (file: string): string => readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

/** Every source file that runs in a service or is shared by them: tests and built output are left out. */
export const sourceFiles = (): string[] =>
  execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'services/*/src/*.ts', 'packages/shared/*.ts'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter((file) => file && !/\/(?:__tests__|tests|dist)\/|\.(?:test|d)\.ts$/.test(file)).sort();

export interface Call {
  file: string;
  /** The named function, or the route, that it stands in. */
  scope: string;
  /** What is called, as written: `jwt.verify`. */
  callee: string;
  node: ts.CallExpression;
}

function scopeOf(node: ts.Node): string {
  for (let at = node.parent; at; at = at.parent) {
    if ((ts.isFunctionDeclaration(at) || ts.isMethodDeclaration(at)) && at.name) return at.name.getText();
    if (!ts.isArrowFunction(at) && !ts.isFunctionExpression(at)) continue;
    if (ts.isVariableDeclaration(at.parent) || ts.isPropertyAssignment(at.parent)) return at.parent.name.getText();
    const [route] = ts.isCallExpression(at.parent) ? at.parent.arguments : [];
    if (route && ts.isStringLiteralLike(route)) return `${(at.parent as ts.CallExpression).expression.getText()} ${route.text}`;
  }
  return 'the module';
}

/** Every call in the text, from the syntax and not from its words: a comment or a string is no call. */
export function callsIn(file: string, body = read(file)): Call[] {
  const source = ts.createSourceFile(file, body, ts.ScriptTarget.Latest, true);
  const calls: Call[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) calls.push({ file, scope: scopeOf(node), callee: node.expression.getText().replace(/\s+/g, ''), node });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return calls;
}

/** Does the node stand inside an argument of a call to `callee`? */
export function insideCallTo(node: ts.Node, callee: string): boolean {
  for (let at: ts.Node = node; at.parent; at = at.parent) {
    if (ts.isCallExpression(at.parent) && at.parent.expression !== at && at.parent.expression.getText() === callee) return true;
  }
  return false;
}

export const where = ({ file, scope }: Call): string => `${file} ${scope}`;
