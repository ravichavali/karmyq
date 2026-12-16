/**
 * Landing Page Documentation Generation — Regression Tests
 *
 * These tests validate the doc generation pipeline that feeds the /docs pages.
 * They run `generate-docs` then verify the output JSON files have the correct
 * structure and content. This catches:
 * - Missing services in the catalog
 * - Broken ADR parsing
 * - Missing navigation entries
 * - Schema contract violations in generated data
 */

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { resolveOutDir } from '../../../../scripts/generate-docs';

const LANDING_DIR = path.resolve(__dirname, '..', '..');
const TRACKED_DOCS_DIR = path.join(LANDING_DIR, 'src', 'data', 'docs');
// Generate into a scratch directory. Writing the tracked copy left build.json (wall-clock generatedAt)
// dirty after every run, which an uncached karmyq-landing#test made permanent (PR #347 review).
const DOCS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'karmyq-docs-gen-'));
let trackedBuildBefore: string | null = null;

const readIfExists = (file: string): string | null => (fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : null);

// Recursive removal with Node's bounded native retry (EPERM/EBUSY on Windows while a handle is still
// closing). `rm` is injectable so the persistent-failure paths can be tested without breaking the real fs.
function removeDir(target: string, rm: (p: string, o: fs.RmOptions) => void = fs.rmSync): void {
  rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

// Runs body, then cleanup. A cleanup failure after a body failure is attached to the ORIGINAL error
// (message + stack + `cleanupError`) and the original is rethrown; with no body failure the cleanup error is
// thrown. Synchronous bodies only: a Promise-returning body throws a TypeError, which makes the misuse loud; cleanup has already run by then.
function runThenCleanup<T>(body: () => T, cleanup: () => void): T {
  let result: T;
  try {
    result = body();
    if (result && typeof (result as any).then === 'function') {
      throw new TypeError('runThenCleanup supports synchronous bodies only');
    }
  } catch (primary) {
    try {
      cleanup();
    } catch (cleanupError) {
      const note = `\n(additionally, cleanup failed: ${(cleanupError as Error).message})`;
      if (primary instanceof Error) {
        // Jest prints error.stack (captured at construction), so message alone would be invisible.
        primary.message += note;
        if (primary.stack) primary.stack += note;
        (primary as any).cleanupError = cleanupError;
      } else {
        console.error(`cleanup failed while handling a non-Error failure:${note}`);
      }
    }
    throw primary;
  }
  cleanup();
  return result;
}

// Run doc generation before all tests
beforeAll(() => {
  trackedBuildBefore = readIfExists(path.join(TRACKED_DOCS_DIR, 'build.json'));
  execSync('npm run generate-docs', {
    cwd: LANDING_DIR,
    stdio: 'pipe',
    env: { ...process.env, KARMYQ_DOCS_OUT_DIR: DOCS_DIR },
  });
});

afterAll(() => removeDir(DOCS_DIR));

// BUG-141: Windows intermittently fails a recursive removal with EPERM. Cleanup retries a bounded number of
// times, and a cleanup failure must never replace the assertion error the body threw.
describe('scratch cleanup helpers', () => {
  const failingRm = jest.fn((_target: string, _opts?: fs.RmOptions) => {
    throw new Error('EPERM: persistent');
  });
  beforeEach(() => failingRm.mockClear());

  test('removeDir asks rmSync for a bounded recursive retry on the exact path', () => {
    const rm = jest.fn();
    removeDir('/some/scratch', rm);
    expect(rm).toHaveBeenCalledTimes(1);
    expect(rm).toHaveBeenCalledWith('/some/scratch', {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  });

  test('removeDir lets a persistent failure surface', () => {
    expect(() => removeDir('/some/scratch', failingRm)).toThrow('EPERM: persistent');
  });

  test('runThenCleanup returns the body result and cleans up once', () => {
    const cleanup = jest.fn();
    expect(runThenCleanup(() => 42, cleanup)).toBe(42);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  test('a persistent cleanup failure with no primary failure fails visibly', () => {
    expect(() => runThenCleanup(() => 1, () => removeDir('/x', failingRm))).toThrow('EPERM: persistent');
  });

  test('a persistent cleanup failure keeps the primary error and reports the cleanup error as context', () => {
    const primary = new Error('expected 1 to be 2');
    let caught: any;
    try {
      runThenCleanup(
        () => {
          throw primary;
        },
        () => removeDir('/x', failingRm),
      );
    } catch (e) {
      caught = e;
    }
    expect(caught).toBe(primary);
    expect(caught.message).toContain('expected 1 to be 2');
    expect(caught.message).toContain('EPERM: persistent');
    // Jest renders error.stack, so the cleanup text must be in the stack too.
    expect(caught.stack).toContain('expected 1 to be 2');
    expect(caught.stack).toContain('cleanup failed: EPERM: persistent');
    expect(caught.cleanupError).toBeInstanceOf(Error);
  });

  test('a non-Error primary is rethrown as is and the cleanup failure is logged, not dropped', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      let caught: unknown;
      try {
        runThenCleanup(
          () => {
            throw 'boom';
          },
          () => removeDir('/x', failingRm),
        );
      } catch (e) {
        caught = e;
      }
      expect(caught).toBe('boom');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(String(spy.mock.calls[0][0])).toContain('EPERM: persistent');
    } finally {
      spy.mockRestore();
    }
  });

  test('a Promise-returning body is rejected (synchronous bodies only)', () => {
    expect(() => runThenCleanup(() => Promise.resolve(1), jest.fn())).toThrow(/synchronous bodies only/);
  });

  test('a body failure with successful cleanup is rethrown unchanged', () => {
    const primary = new Error('plain');
    const cleanup = jest.fn();
    expect(() =>
      runThenCleanup(() => {
        throw primary;
      }, cleanup),
    ).toThrow(primary);
    expect(primary.message).toBe('plain');
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});

describe('Doc generation writes to the requested directory only', () => {
  test('the scratch directory holds build.json and the tracked copy is untouched', () => {
    expect(fs.existsSync(path.join(DOCS_DIR, 'build.json'))).toBe(true);
    expect(readIfExists(path.join(TRACKED_DOCS_DIR, 'build.json'))).toBe(trackedBuildBefore);
  });
});

// PR #347 review round 2: main() deletes the output directory recursively, so an unrestricted
// KARMYQ_DOCS_OUT_DIR (e.g. `.`) would delete whatever it names. Only a directory inside the OS
// temp directory is accepted, compared by real path.
describe('KARMYQ_DOCS_OUT_DIR is refused outside the OS temp directory', () => {
  const REPO_ROOT = path.resolve(LANDING_DIR, '..', '..');
  const realTmp = fs.realpathSync.native(os.tmpdir());

  test('resolveOutDir: unset is the tracked copy; a temp subdirectory is accepted by real path', () => {
    expect(resolveOutDir(undefined)).toBe(TRACKED_DOCS_DIR);
    expect(resolveOutDir('')).toBe(TRACKED_DOCS_DIR);
    expect(resolveOutDir(DOCS_DIR)).toBe(fs.realpathSync.native(DOCS_DIR));
  });

  test.each([
    ['the current directory', '.'],
    ['the repository root', REPO_ROOT],
    ['the landing tracked copy', TRACKED_DOCS_DIR],
    ['the OS temp directory itself', os.tmpdir()],
    ['a path that does not exist', path.join(realTmp, 'karmyq-no-such-dir-for-this-test')],
  ])('resolveOutDir refuses %s', (_label, dir) => {
    expect(() => resolveOutDir(dir)).toThrow(/KARMYQ_DOCS_OUT_DIR/);
  });

  test('the generator exits non-zero and deletes nothing when the override is outside temp', () => {
    // A scratch directory deliberately OUTSIDE os.tmpdir(): the only thing a broken guard could delete.
    const guard = fs.mkdtempSync(path.join(LANDING_DIR, 'tests', '.outdir-guard-'));
    const sentinel = path.join(guard, 'sentinel.txt');
    fs.writeFileSync(sentinel, 'must survive');
    runThenCleanup(
      () => {
        expect(() =>
          execSync('npm run generate-docs', {
            cwd: LANDING_DIR,
            stdio: 'pipe',
            env: { ...process.env, KARMYQ_DOCS_OUT_DIR: guard },
          }),
        ).toThrow();
        expect(fs.readFileSync(sentinel, 'utf-8')).toBe('must survive');
        expect(fs.readdirSync(guard)).toEqual(['sentinel.txt']);
      },
      () => removeDir(guard),
    );
  });
});

describe('Doc generation produces expected files', () => {
  const expectedFiles = [
    'services.json',
    'api.json',
    'architecture.json',
    'concepts.json',
    'nav.json',
  ];

  test.each(expectedFiles)('%s exists and is valid JSON', (file) => {
    const filePath = path.join(DOCS_DIR, file);
    expect(fs.existsSync(filePath)).toBe(true);

    const content = fs.readFileSync(filePath, 'utf-8');
    expect(() => JSON.parse(content)).not.toThrow();
  });

  test('services directory contains individual service docs', () => {
    const servicesDir = path.join(DOCS_DIR, 'services');
    expect(fs.existsSync(servicesDir)).toBe(true);

    const files = fs.readdirSync(servicesDir);
    expect(files.length).toBeGreaterThanOrEqual(8);
  });

  test('concepts directory contains ADR docs', () => {
    const conceptsDir = path.join(DOCS_DIR, 'concepts');
    expect(fs.existsSync(conceptsDir)).toBe(true);

    const files = fs.readdirSync(conceptsDir);
    expect(files.length).toBeGreaterThanOrEqual(20);
  });
});

describe('Services catalog structure', () => {
  let data: { services: any[]; statistics: any };

  beforeAll(() => {
    data = JSON.parse(fs.readFileSync(path.join(DOCS_DIR, 'services.json'), 'utf-8'));
  });

  test('contains at least 10 services', () => {
    expect(data.services.length).toBeGreaterThanOrEqual(10);
  });

  test('each service has required fields', () => {
    for (const service of data.services) {
      expect(service).toHaveProperty('name');
      expect(service).toHaveProperty('port');
      expect(service).toHaveProperty('status');
      expect(service).toHaveProperty('criticality');
      expect(service).toHaveProperty('apis');
      expect(service).toHaveProperty('dependencies');
      expect(service).toHaveProperty('infrastructure');
      expect(service).toHaveProperty('events');
      expect(service).toHaveProperty('databaseSchemas');
      expect(Array.isArray(service.apis)).toBe(true);
      expect(Array.isArray(service.dependencies)).toBe(true);
    }
  });

  test('critical services are present', () => {
    const names = data.services.map((s: any) => s.name);
    expect(names).toContain('auth-service');
    expect(names).toContain('community-service');
    expect(names).toContain('request-service');
    expect(names).toContain('reputation-service');
    expect(names).toContain('social-graph-service');
  });

  test('has statistics', () => {
    expect(data.statistics).toBeDefined();
    expect(data.statistics.total_services).toBeGreaterThanOrEqual(10);
  });
});

describe('API reference structure', () => {
  let data: { groups: any[] };

  beforeAll(() => {
    data = JSON.parse(fs.readFileSync(path.join(DOCS_DIR, 'api.json'), 'utf-8'));
  });

  test('has service groups', () => {
    expect(data.groups.length).toBeGreaterThanOrEqual(5);
  });

  test('each group has endpoints with method and path', () => {
    for (const group of data.groups) {
      expect(group).toHaveProperty('service');
      expect(group).toHaveProperty('endpoints');
      expect(Array.isArray(group.endpoints)).toBe(true);

      for (const ep of group.endpoints) {
        expect(ep).toHaveProperty('method');
        expect(ep).toHaveProperty('path');
        expect(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).toContain(ep.method);
        expect(ep.path).toMatch(/^\//);
      }
    }
  });
});

describe('Concepts structure', () => {
  let data: { concepts: any[] };

  beforeAll(() => {
    data = JSON.parse(fs.readFileSync(path.join(DOCS_DIR, 'concepts.json'), 'utf-8'));
  });

  test('has at least 20 ADRs', () => {
    expect(data.concepts.length).toBeGreaterThanOrEqual(20);
  });

  test('each concept has required fields', () => {
    for (const concept of data.concepts) {
      expect(concept).toHaveProperty('slug');
      expect(concept).toHaveProperty('number');
      expect(concept).toHaveProperty('title');
      expect(concept).toHaveProperty('status');
      expect(concept).toHaveProperty('filename');
      expect(concept.slug).toMatch(/^adr-/);
    }
  });

  test('concepts have valid statuses', () => {
    const validStatuses = ['proposed', 'accepted', 'implemented', 'superseded', 'deprecated', 'unknown'];
    for (const concept of data.concepts) {
      expect(validStatuses).toContain(concept.status);
    }
  });

  test('individual concept files exist and have content', () => {
    // Check first 5
    for (const concept of data.concepts.slice(0, 5)) {
      const filePath = path.join(DOCS_DIR, 'concepts', `${concept.slug}.json`);
      expect(fs.existsSync(filePath)).toBe(true);

      const doc = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      expect(doc).toHaveProperty('content');
      expect(doc.content.length).toBeGreaterThan(100);
    }
  });
});

describe('Navigation structure', () => {
  let data: { sections: any[] };

  beforeAll(() => {
    data = JSON.parse(fs.readFileSync(path.join(DOCS_DIR, 'nav.json'), 'utf-8'));
  });

  test('has expected sections', () => {
    const titles = data.sections.map((s: any) => s.title);
    // Non-technical sections
    expect(titles).toContain('Why Karmyq');
    expect(titles).toContain('How It Works');
    expect(titles).toContain('User Guides');
    // Technical sections
    expect(titles).toContain('Architecture Decisions');
    expect(titles).toContain('API Reference');
    expect(titles).toContain('Services');
  });

  test('each section has items with label and href', () => {
    for (const section of data.sections) {
      expect(section.items.length).toBeGreaterThanOrEqual(1);
      for (const item of section.items) {
        expect(item).toHaveProperty('label');
        expect(item).toHaveProperty('href');
        expect(item.href).toMatch(/^\/docs/);
      }
    }
  });

  test('Services section lists all services', () => {
    const servicesSection = data.sections.find((s: any) => s.title === 'Services');
    expect(servicesSection).toBeDefined();
    // "All Services" + individual services
    expect(servicesSection.items.length).toBeGreaterThanOrEqual(11);
  });
});

describe('Architecture doc', () => {
  test('has title and content', () => {
    const data = JSON.parse(fs.readFileSync(path.join(DOCS_DIR, 'architecture.json'), 'utf-8'));
    expect(data).toHaveProperty('title');
    expect(data).toHaveProperty('content');
    expect(data.content.length).toBeGreaterThan(500);
  });
});
