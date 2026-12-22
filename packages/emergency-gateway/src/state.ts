/**
 * The gateway's private state (Sprint 158, plan Task 7): its keys, what an admin provisioned and the
 * outbound queue. Everything lives in one folder that the caller names: the production entry passes the
 * fixed GATEWAY_STATE_DIR, tests pass a private mkdtemp folder. No path comes from the environment or
 * a request, and no fixed temporary file name is used.
 *
 * The folder must be owned by this user and closed to everyone else (mode 0700); files are written
 * 0600 through a uniquely named temporary file, flushed, renamed, and the folder flushed.
 *
 * Windows has no POSIX modes or owners (Node reports 0o666-style modes there), so those two checks
 * apply on POSIX systems only. The gateway itself does not run on Windows: main() refuses before it
 * opens a state folder (Sprint 159 Task 1a). The class still opens one on Windows so the package's
 * tests and the mobile drill fixtures run on a Windows checkout.
 */
import { closeSync, fsyncSync, lstatSync, openSync, readFileSync, renameSync, writeSync } from 'fs';
import { randomBytes } from 'crypto';
import { join } from 'path';

export const GATEWAY_STATE_DIR = '/var/lib/karmyq-emergency-gateway';
const NAMES = ['identity.json', 'provisioned.json', 'queue.json'] as const;
export type StateFile = (typeof NAMES)[number];

/** True where folder modes and owners mean something: every platform but Windows. */
export const hasPosixModes = (platform: NodeJS.Platform = process.platform): boolean => platform !== 'win32';

export class GatewayStateFolder {
  constructor(private readonly dir: string, private readonly platform: NodeJS.Platform = process.platform) {
    const st = lstatSync(dir);
    if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('gateway state folder must be a real folder');
    if (hasPosixModes(this.platform)) {
      if ((st.mode & 0o077) !== 0) throw new Error('gateway state folder must not be readable by other users');
      if (typeof process.getuid === 'function' && st.uid !== process.getuid()) throw new Error('gateway state folder must belong to this user');
    }
  }

  private path(name: StateFile): string {
    if (!NAMES.includes(name)) throw new Error('unknown state file');
    return join(this.dir, name);
  }

  read<T>(name: StateFile): T | null {
    let text: string;
    try {
      text = readFileSync(this.path(name), 'utf8');
    } catch (error: any) {
      if (error?.code === 'ENOENT') return null;
      throw error;
    }
    return JSON.parse(text) as T;
  }

  /** Durable write: throws if any step fails, so a caller never acknowledges unsaved data. */
  write(name: StateFile, value: unknown): void {
    const target = this.path(name);
    const temp = join(this.dir, `.${name}.${randomBytes(8).toString('hex')}.tmp`);
    const fd = openSync(temp, 'wx', 0o600);
    try {
      writeSync(fd, JSON.stringify(value));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temp, target);
    if (hasPosixModes(this.platform)) {
      const dirFd = openSync(this.dir, 'r');
      try {
        fsyncSync(dirFd);
      } finally {
        closeSync(dirFd);
      }
    }
  }
}
