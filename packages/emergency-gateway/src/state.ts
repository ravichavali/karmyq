/**
 * The gateway's private state (Sprint 158, plan Task 7): its keys, what an admin provisioned and the
 * outbound queue. Everything lives in one folder that the caller names: the production entry passes the
 * fixed GATEWAY_STATE_DIR, tests pass a private mkdtemp folder. No path comes from the environment or
 * a request, and no fixed temporary file name is used.
 *
 * The folder must be owned by this user and closed to everyone else (mode 0700); files are written
 * 0600 through a uniquely named temporary file, flushed, renamed, and the folder flushed.
 */
import { closeSync, fsyncSync, lstatSync, openSync, readFileSync, renameSync, writeSync } from 'fs';
import { randomBytes } from 'crypto';
import { join } from 'path';

export const GATEWAY_STATE_DIR = '/var/lib/karmyq-emergency-gateway';
const NAMES = ['identity.json', 'provisioned.json', 'queue.json'] as const;
export type StateFile = (typeof NAMES)[number];

export class GatewayStateFolder {
  constructor(private readonly dir: string) {
    const st = lstatSync(dir);
    if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('gateway state folder must be a real folder');
    if ((st.mode & 0o077) !== 0) throw new Error('gateway state folder must not be readable by other users');
    if (typeof process.getuid === 'function' && st.uid !== process.getuid()) throw new Error('gateway state folder must belong to this user');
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
    if (process.platform !== 'win32') {
      const dirFd = openSync(this.dir, 'r');
      try {
        fsyncSync(dirFd);
      } finally {
        closeSync(dirFd);
      }
    }
  }
}
