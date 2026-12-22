/**
 * Sprint 158 (plan Task 7): the local one-radio gateway on a fake radio and in-process links, plus one
 * real loopback TCP run. A hardware gateway run needs a radio and a gateway computer (not run here).
 */
import { chmodSync, statSync } from 'fs';
import { connect as tcpConnect } from 'net';
import { LINK_PURPOSE, LinkMessageReader, frameLinkMessage, fromHex, startClientHandshake, toHex } from '@karmyq/shared/emergency';
import {
  GATEWAY_ADMIN_SETUP_RELEASE_GATE,
  GATEWAY_FORWARDING_RELEASE_GATE,
  GatewayStateFolder,
  PUMP_RETRY_MS,
  hasPosixModes,
  isLocalAddress,
  listen,
} from '../../src';
import { nodeLinkCrypto } from '../../src/nodeCrypto';
import { CHANNEL_KEY, NOW, OPEN, community, connect, fakeRadio, flush, goodRadio, member, memberLink, openGateway, privateFolder, provision, sealTo, setupMessage } from '../helpers/fixtures';

const CLOSED = { forwarding: GATEWAY_FORWARDING_RELEASE_GATE, adminSetup: GATEWAY_ADMIN_SETUP_RELEASE_GATE };

describe('gates', () => {
  it('ship closed', () => {
    expect(CLOSED).toEqual({ forwarding: false, adminSetup: false });
  });

  it('with setup closed: no setup code, no setup connection, no bind', async () => {
    const c = community();
    const { gateway } = openGateway(c, CLOSED);
    expect(() => gateway.setupCode()).toThrow(/not available/);
    expect(() => gateway.connection(LINK_PURPOSE.setup, { write: () => undefined, close: () => undefined })).toThrow(/not available/);
    await expect(listen({ gateway, gates: CLOSED, purpose: LINK_PURPOSE.setup, address: '127.0.0.1', port: 0 })).rejects.toThrow(/not available/);
  });

  it('with forwarding closed, a provisioned gateway still refuses members and the radio', async () => {
    const c = community();
    const dir = privateFolder();
    await provision(c, openGateway(c, { forwarding: false, adminSetup: true }, dir).gateway);
    const { gateway } = openGateway(c, { forwarding: false, adminSetup: true }, dir);
    expect(gateway.isProvisioned).toBe(true);
    expect(() => gateway.connection(LINK_PURPOSE.member, { write: () => undefined, close: () => undefined })).toThrow(/not available/);
    await expect(listen({ gateway, gates: { forwarding: false, adminSetup: true }, purpose: LINK_PURPOSE.member, address: '127.0.0.1', port: 0 })).rejects.toThrow(/not available/);
    const r = goodRadio();
    await expect(gateway.attachRadio(r.radio)).rejects.toThrow(/not available/);
  });

  it('an unprovisioned gateway refuses members even with forwarding open', async () => {
    const { gateway } = openGateway(community());
    expect(() => gateway.connection(LINK_PURPOSE.member, { write: () => undefined, close: () => undefined })).toThrow(/not available/);
    await expect(gateway.attachRadio(goodRadio().radio)).rejects.toThrow(/not available/);
  });

  it('binds one local address only', async () => {
    const { gateway } = openGateway(community());
    for (const address of ['0.0.0.0', '::', '8.8.8.8', 'gateway.local']) {
      await expect(listen({ gateway, gates: OPEN, purpose: LINK_PURPOSE.setup, address, port: 0 })).rejects.toThrow(/local network address/);
    }
    expect(['192.168.1.20', '10.0.0.5', '172.20.1.1', 'fe80::1', '127.0.0.1'].every(isLocalAddress)).toBe(true);
  });
});

/** Folder and file modes exist on POSIX only; on a Windows checkout these assertions do not apply (Sprint 159 Task 1a). */
const itPosix = hasPosixModes() ? it : it.skip;

describe('state folder', () => {
  itPosix('refuses a folder other users can read, and writes files only this user can read', async () => {
    const dir = privateFolder();
    chmodSync(dir, 0o755);
    expect(() => new GatewayStateFolder(dir)).toThrow(/other users/);
    chmodSync(dir, 0o700);
    openGateway(community(), OPEN, dir);
    expect(statSync(`${dir}/identity.json`).mode & 0o777).toBe(0o600);
  });

  it('checks modes and owner only where they exist: a Windows folder opens, a POSIX one is still checked', () => {
    const dir = privateFolder();
    // Node reports 0o666-style modes on Windows, which would otherwise read as open to everyone.
    chmodSync(dir, 0o755);
    expect(() => new GatewayStateFolder(dir, 'win32')).not.toThrow();
    expect(() => new GatewayStateFolder(dir, 'linux')).toThrow(/other users/);
    expect(() => new GatewayStateFolder(dir, 'darwin')).toThrow(/other users/);
  });

  it('a gateway pinned to one release key will not open with another', () => {
    const c = community();
    const dir = privateFolder();
    openGateway(c, OPEN, dir);
    expect(() => openGateway({ ...c, release: community().release }, OPEN, dir)).toThrow(/pinned release key differs/);
  });

  it('a gateway made for one community will not open for another', () => {
    const dir = privateFolder();
    openGateway(community(), OPEN, dir);
    expect(() => openGateway(community(), OPEN, dir)).toThrow(/another community/);
  });
});

describe('admin setup', () => {
  it('provisions from a live admin\'s approval and the gateway\'s own envelope', async () => {
    const c = community();
    const { gateway } = openGateway(c);
    await provision(c, gateway);
    expect(gateway.isProvisioned).toBe(true);
    const pairing = gateway.memberPairingCode('192.168.1.20', 7357);
    expect(Object.keys(pairing).sort()).toEqual(['address', 'epoch', 'gateway_device_id', 'kind', 'local_link_fingerprint', 'port', 'v']);
  });

  it.each([
    ['a reused setup code', 'reuse'],
    ['an admin key that is not in the bundle', 'outsider'],
    ['an approval for another gateway', 'approval'],
    ['an envelope wrapped to another holder', 'envelope'],
    ['a public channel name', 'channel'],
    ['an admin key bundle signature over other bytes', 'bundle'],
    ['admin and release keys brought by whoever scanned the code', 'own-keys'],
    ['a release key other than the one pinned on the gateway', 'release'],
    ['a region the backend did not sign', 'region'],
    ['a proof made in another session', 'proof'],
  ])('refuses %s', async (_name, kind) => {
    const c = community();
    const { gateway } = openGateway(c);
    const code = gateway.setupCode();
    if (kind === 'reuse') await provisionWith(c, gateway, code);
    const link = await connect(gateway, LINK_PURPOSE.setup, code.local_link_fingerprint);
    const other = community();
    const base = setupMessage(c, code, link.session);
    const otherGateway = async () => {
      const og = openGateway(c).gateway;
      return (await connect(og, LINK_PURPOSE.setup, og.setupCode().local_link_fingerprint)).session;
    };
    const other3 = '11111111-1111-4111-8111-111111111111';
    const overs: Record<string, () => Promise<Record<string, unknown>>> = {
      reuse: async () => ({}),
      outsider: async () => ({ admin_public_key: toHex(other.admins[0].publicKey), proof: setupMessage(other, code, link.session).proof }),
      approval: async () => ({ signed_approval: setupMessage(c, { ...code, gateway_device_id: other3 }, link.session).signed_approval }),
      envelope: async () => ({ encrypted_channel_key: setupMessage(c, { ...code, gateway_device_id: other3 }, link.session).encrypted_channel_key }),
      channel: async () => ({ channel_name: 'LongFast' }),
      bundle: async () => ({ signed_admin_key_bundle: toHex(c.admins[1].sign(Uint8Array.of(1, 2, 3))) }),
      'own-keys': async () => ({ ...setupMessage({ ...c, admins: other.admins, release: other.release }, code, link.session), release_public_key: toHex(c.release.publicKey) }),
      release: async () => ({ release_public_key: toHex(other.release.publicKey) }),
      region: async () => ({ region: 'EU_868' }),
      proof: async () => ({ proof: setupMessage(c, code, await otherGateway()).proof }),
    };
    const over = await overs[kind]();
    const reply = await link.send({ ...base, ...over });
    expect(reply?.t).toBe('refused');
    if (kind !== 'reuse') expect(gateway.isProvisioned).toBe(false);
  });

  it('the setup link carries one setup message and closes; it takes no member hello', async () => {
    const c = community();
    const { gateway } = openGateway(c);
    const code = gateway.setupCode();
    const link = await connect(gateway, LINK_PURPOSE.setup, code.local_link_fingerprint);
    const m = await member(c);
    expect((await link.send(m.hello(link.session)))?.t).toBe('refused');
    expect(link.closed).toBe(true);
  });
});

async function provisionWith(c: ReturnType<typeof community>, gateway: ReturnType<typeof openGateway>['gateway'], code: Record<string, string>) {
  const link = await connect(gateway, LINK_PURPOSE.setup, code.local_link_fingerprint);
  return link.send(setupMessage(c, code, link.session));
}

async function ready() {
  const c = community();
  const dir = privateFolder();
  const { gateway } = openGateway(c, OPEN, dir);
  const code = await provision(c, gateway);
  return { c, dir, gateway, fingerprint: code.local_link_fingerprint };
}

async function joined(g: Awaited<ReturnType<typeof ready>>, m?: Awaited<ReturnType<typeof member>>) {
  const who = m ?? (await member(g.c));
  const link = await memberLink(g.gateway, g.fingerprint);
  const welcome = await link.send(who.hello(link.session));
  return { who, link, welcome };
}

describe('member service', () => {
  it('admits a member with a current admin-signed introduction, lease and key proof', async () => {
    const g = await ready();
    const { welcome } = await joined(g);
    expect(welcome).toMatchObject({ t: 'welcome', gateway_device_id: g.gateway.gatewayDeviceId, epoch: 1 });
  });

  it.each([
    ['another epoch\'s credential', { epoch: 2 }],
    ['an expired credential', { expiresAt: NOW - 1 }],
    ['a lease for another device', { leaseDevice: '22222222-2222-4222-8222-222222222222' }],
  ])('refuses %s', async (_name, over) => {
    const g = await ready();
    const { welcome, link } = await joined(g, await member(g.c, over));
    expect(welcome?.t).toBe('refused');
    expect(link.closed).toBe(true);
  });

  it('refuses a member introduction signed by someone outside the admin bundle', async () => {
    const g = await ready();
    const { welcome } = await joined(g, await member(community()));
    expect(welcome?.t).toBe('refused');
  });

  it('refuses a hello whose proof is signed by another key', async () => {
    const g = await ready();
    const m = await member(g.c);
    const link = await memberLink(g.gateway, g.fingerprint);
    expect(await link.send(m.hello(link.session, (await member(g.c)).key))).toMatchObject({ t: 'refused', reason: expect.stringMatching(/proof/) });
  });

  it('a member link is refused before hello on a setup-only purpose mismatch', async () => {
    const g = await ready();
    const hs = startClientHandshake(nodeLinkCrypto, LINK_PURPOSE.setup, fromHex(g.fingerprint));
    let closed = false;
    const h = g.gateway.connection(LINK_PURPOSE.member, { write: () => undefined, close: () => { closed = true; } });
    await h.onData(frameLinkMessage(hs.hello));
    expect(closed).toBe(true);
  });

  it('stores a member\'s own status before acknowledging, and only then hands it to the radio', async () => {
    const g = await ready();
    const { who, link } = await joined(g);
    const frame = await who.status();
    expect(await link.send({ t: 'frame', frame: toHex(frame) })).toMatchObject({ t: 'accepted' });
    expect(g.gateway.pendingCount).toBe(1);
    const r = goodRadio();
    await g.gateway.attachRadio(r.radio);
    expect(r.sent).toEqual([frame]);
    expect(g.gateway.pendingCount).toBe(0);
  });

  it('stops taking frames once the member\'s credential or lease expires mid-session', async () => {
    const c = community();
    let now = NOW;
    const { gateway } = openGateway(c, OPEN, privateFolder(), () => now);
    const code = await provision(c, gateway);
    const m = await member(c, { expiresAt: NOW + 60 });
    const link = await memberLink(gateway, code.local_link_fingerprint);
    expect((await link.send(m.hello(link.session)))?.t).toBe('welcome');
    now = NOW + 60;
    expect(await link.send({ t: 'frame', frame: toHex(await m.status()) })).toMatchObject({ t: 'refused', reason: 'credential or lease expired' });
    expect(gateway.pendingCount).toBe(0);
  });

  it('a failed write is never acknowledged', async () => {
    const g = await ready();
    const { who, link } = await joined(g);
    const spy = jest.spyOn(GatewayStateFolder.prototype, 'write').mockImplementation(() => { throw new Error('disk full'); });
    try {
      await expect(link.send({ t: 'frame', frame: toHex(await who.status()) })).rejects.toThrow(/disk full/);
    } finally {
      spy.mockRestore();
    }
    expect(g.gateway.pendingCount).toBe(0);
  });

  it.each([
    ['another member\'s status', 'other'],
    ['a frame for another epoch', 'epoch'],
    ['an oversized frame', 'big'],
  ])('refuses %s', async (_name, kind) => {
    const g = await ready();
    const { link } = await joined(g);
    const frame = kind === 'other' ? await (await member(g.c)).status()
      : kind === 'epoch' ? await (await member(g.c, { epoch: 2 })).status()
        : new Uint8Array(300);
    expect((await link.send({ t: 'frame', frame: toHex(frame) }))?.t).toBe('refused');
    expect(g.gateway.pendingCount).toBe(0);
  });

  it('retries and a second phone sending the same frame make one radio packet, even after it was sent', async () => {
    const g = await ready();
    const a = await joined(g);
    const frame = await a.who.status();
    const r = goodRadio();
    await g.gateway.attachRadio(r.radio);
    await a.link.send({ t: 'frame', frame: toHex(frame) });
    await a.link.send({ t: 'frame', frame: toHex(frame) });
    await flush();
    const b = await joined(g, a.who);
    await b.link.send({ t: 'frame', frame: toHex(frame) });
    await flush();
    expect(r.sent).toHaveLength(1);
  });

  it('a disconnected radio leaves frames queued, across a gateway restart, until the radio returns', async () => {
    const g = await ready();
    const { who, link } = await joined(g);
    const r = goodRadio();
    await g.gateway.attachRadio(r.radio);
    r.setConnected(false);
    const frame = await who.status();
    await link.send({ t: 'frame', frame: toHex(frame) });
    await flush();
    expect(r.sent).toHaveLength(0);
    const restarted = openGateway(g.c, OPEN, g.dir).gateway;
    expect(restarted.pendingCount).toBe(1);
    const r2 = goodRadio();
    await restarted.attachRadio(r2.radio);
    expect(r2.sent).toEqual([frame]);
  });

  it('passes radio frames from the community channel to connected members', async () => {
    const g = await ready();
    const { link } = await joined(g);
    const r = goodRadio();
    await g.gateway.attachRadio(r.radio);
    r.hear(1, Uint8Array.of(1, 2, 3));
    r.hear(0, Uint8Array.of(9));
    expect(link.received()).toEqual([{ t: 'frame', frame: '010203' }]);
  });
});

describe('the drain loop (Codex round 1)', () => {
  it('keeps a frame accepted while another is being sent, and sends it next', async () => {
    const g = await ready();
    const { who, link } = await joined(g);
    const r = goodRadio();
    let release: () => void = () => undefined;
    const realSend = r.radio.send;
    let held = true;
    r.radio.send = async (ch, payload) => {
      if (held) { held = false; await new Promise<void>((res) => { release = res; }); }
      return realSend(ch, payload);
    };
    await g.gateway.attachRadio(r.radio);
    const first = await who.status();
    await link.send({ t: 'frame', frame: toHex(first) });
    await flush();
    const second = await who.status();
    expect(await link.send({ t: 'frame', frame: toHex(second) })).toMatchObject({ t: 'accepted' });
    expect(g.gateway.pendingCount).toBe(2);
    release();
    for (let i = 0; i < 5; i++) await flush();
    expect(r.sent).toEqual([first, second]);
    expect(g.gateway.pendingCount).toBe(0);
    // The completed send must not have written back the queue as it stood before the second frame.
    expect(openGateway(g.c, OPEN, g.dir).gateway.pendingCount).toBe(0);
  });

  it('does not send a queued frame once the credential or lease it was accepted under has run out', async () => {
    const c = community();
    let now = NOW;
    const dir = privateFolder();
    const { gateway } = openGateway(c, OPEN, dir, () => now);
    const code = await provision(c, gateway);
    const m = await member(c, { expiresAt: NOW + 60 });
    const link = await memberLink(gateway, code.local_link_fingerprint);
    expect((await link.send(m.hello(link.session)))?.t).toBe('welcome');
    const r = goodRadio();
    await gateway.attachRadio(r.radio);
    r.setConnected(false);
    await link.send({ t: 'frame', frame: toHex(await m.status()) });
    expect(gateway.pendingCount).toBe(1);
    now = NOW + 60;
    r.setConnected(true);
    for (let i = 0; i < 5; i++) await flush();
    expect(r.sent).toHaveLength(0);
    expect(gateway.pendingCount).toBe(0);
    // A restarted gateway does not send it either.
    const r2 = goodRadio();
    const restarted = openGateway(c, OPEN, dir, () => now).gateway;
    await restarted.attachRadio(r2.radio);
    expect(r2.sent).toHaveLength(0);
  });
});

describe('the drain loop after a failure (Codex round 2)', () => {
  afterEach(() => { jest.useRealTimers(); });

  it('a send that fails while the radio stays connected is retried later, not in a loop', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    const g = await ready();
    const { who, link } = await joined(g);
    const r = goodRadio();
    let attempts = 0;
    const realSend = r.radio.send;
    r.radio.send = async (ch, payload) => {
      attempts += 1;
      if (attempts === 1) throw new Error('radio busy');
      return realSend(ch, payload);
    };
    await g.gateway.attachRadio(r.radio);
    const frame = await who.status();
    await link.send({ t: 'frame', frame: toHex(frame) });
    for (let i = 0; i < 20; i++) await flush();
    expect(attempts).toBe(1);
    expect(g.gateway.pendingCount).toBe(1);
    jest.advanceTimersByTime(PUMP_RETRY_MS);
    for (let i = 0; i < 5; i++) await flush();
    expect(attempts).toBe(2);
    expect(r.sent).toEqual([frame]);
    expect(g.gateway.pendingCount).toBe(0);
  });

  it('a failed queue write after a send does not resend in a loop', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    const g = await ready();
    const { who, link } = await joined(g);
    const r = goodRadio();
    await g.gateway.attachRadio(r.radio);
    r.setConnected(false);
    await link.send({ t: 'frame', frame: toHex(await who.status()) });
    const spy = jest.spyOn(GatewayStateFolder.prototype, 'write').mockImplementation(() => { throw new Error('disk full'); });
    try {
      r.setConnected(true);
      for (let i = 0; i < 20; i++) await flush();
      // Sent once; the removal could not be recorded, so it stays queued for a later try (at least once).
      expect(r.sent).toHaveLength(1);
      expect(g.gateway.pendingCount).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('re-provisioning for a new epoch', () => {
  it('drops frames queued for the old epoch and resumes forwarding on the attached radio', async () => {
    const g = await ready();
    const { who, link } = await joined(g);
    const r = goodRadio();
    await g.gateway.attachRadio(r.radio);
    r.setConnected(false);
    await link.send({ t: 'frame', frame: toHex(await who.status()) });
    expect(g.gateway.pendingCount).toBe(1);
    r.radio.connected = true;
    // The admin renews the keys: epoch 2 with a new channel key, and the radio follows.
    const next = { ...g.c, epoch: 2 };
    const newKey = new Uint8Array(32).fill(8);
    r.state.psk = newKey;
    r.state.name = 'karmyq-e2';
    const code = g.gateway.setupCode();
    const setup = await connect(g.gateway, LINK_PURPOSE.setup, code.local_link_fingerprint);
    const msg = setupMessage(next, code, setup.session, { channel_name: 'karmyq-e2' });
    const fields = { communityId: g.c.communityId, epoch: 2, holderId: code.gateway_device_id };
    expect((await setup.send({ ...msg, encrypted_channel_key: toHex(sealTo(fromHex(code.encryption_public_key), newKey, fields)) }))?.t).toBe('setup_ok');
    await flush();
    expect(g.gateway.pendingCount).toBe(0);
    const m2 = await member(next);
    const link2 = await memberLink(g.gateway, g.fingerprint);
    expect((await link2.send(m2.hello(link2.session)))?.t).toBe('welcome');
    const frame = await m2.status();
    await link2.send({ t: 'frame', frame: toHex(frame) });
    await flush();
    expect(r.sent).toEqual([frame]);
  });
});

describe('re-provisioning when the queue write fails (Codex round 3)', () => {
  it('stops forwarding and re-checks the radio before any send under the new key', async () => {
    const g = await ready();
    const { who, link } = await joined(g);
    const r = goodRadio();
    await g.gateway.attachRadio(r.radio);
    r.setConnected(false);
    await link.send({ t: 'frame', frame: toHex(await who.status()) });
    r.radio.connected = true;
    const reads: string[] = [];
    const realRead = r.radio.readConfig;
    r.radio.readConfig = async (ch) => { const c = await realRead(ch); reads.push(c.channel?.name ?? ''); return c; };
    const newKey = new Uint8Array(32).fill(8);
    r.state.psk = newKey;
    r.state.name = 'karmyq-e2';
    const code = g.gateway.setupCode();
    const setup = await connect(g.gateway, LINK_PURPOSE.setup, code.local_link_fingerprint);
    const msg = setupMessage({ ...g.c, epoch: 2 }, code, setup.session, { channel_name: 'karmyq-e2' });
    const fields = { communityId: g.c.communityId, epoch: 2, holderId: code.gateway_device_id };
    // provisioned.json saves; the queue write that drops the old epoch's frame fails.
    const real = GatewayStateFolder.prototype.write;
    const spy = jest.spyOn(GatewayStateFolder.prototype, 'write').mockImplementation(function (this: GatewayStateFolder, name: string, value: unknown) {
      if (name === 'queue.json') throw new Error('disk full');
      return real.call(this, name as never, value as never);
    });
    try {
      expect((await setup.send({ ...msg, encrypted_channel_key: toHex(sealTo(fromHex(code.encryption_public_key), newKey, fields)) }))?.t).toBe('setup_ok');
      for (let i = 0; i < 5; i++) await flush();
    } finally {
      spy.mockRestore();
    }
    // The radio was read back for the new channel, and the old epoch's frame never went out.
    expect(reads).toContain('karmyq-e2');
    expect(r.sent).toHaveLength(0);
  });
});

describe('radio checks across re-provisioning (Codex narrow check)', () => {
  it('a check still reading when the gateway is re-provisioned never configures the old channel, and the new one is read back', async () => {
    const g = await ready();
    const r = goodRadio();
    r.state.acceptsConfig = true;
    await g.gateway.attachRadio(r.radio);
    const configured: string[] = [];
    const realConfigure = r.radio.configure;
    r.radio.configure = async (cfg) => { configured.push(cfg.channelName); return realConfigure(cfg); };
    // The next read is held, and when released it reports a radio on defaults (as after a factory reset).
    let release: (() => void) | null = null;
    const realRead = r.radio.readConfig;
    let held = true;
    r.radio.readConfig = async (ch) => {
      if (!held) return realRead(ch);
      held = false;
      await new Promise<void>((resolve) => { release = resolve; });
      return { region: 'US', channel: { enabled: true, name: 'LongFast', psk: new Uint8Array(32).fill(1) } };
    };
    r.setConnected(false);
    r.setConnected(true);
    await flush();
    expect(release).not.toBeNull();
    // Re-provision for epoch 2 while that read is still out.
    const newKey = new Uint8Array(32).fill(8);
    const code = g.gateway.setupCode();
    const setup = await connect(g.gateway, LINK_PURPOSE.setup, code.local_link_fingerprint);
    const msg = setupMessage({ ...g.c, epoch: 2 }, code, setup.session, { channel_name: 'karmyq-e2' });
    const fields = { communityId: g.c.communityId, epoch: 2, holderId: code.gateway_device_id };
    expect((await setup.send({ ...msg, encrypted_channel_key: toHex(sealTo(fromHex(code.encryption_public_key), newKey, fields)) }))?.t).toBe('setup_ok');
    release!();
    for (let i = 0; i < 10; i++) await flush();
    // The stale check stopped at its readback; only the new provisioning configured the radio.
    expect(configured).toEqual(['karmyq-e2']);
    expect(r.state.name).toBe('karmyq-e2');
    expect(r.state.psk).toEqual(newKey);
  });
});

describe('gateway radio configuration', () => {
  it.each([
    ['wrong region', { region: 'EU_868' }],
    ['default channel', { name: 'LongFast' }],
    ['another epoch\'s key', { psk: new Uint8Array(32).fill(5) }],
  ])('%s that will not change: refused, nothing sent', async (_name, change) => {
    const g = await ready();
    const { who, link } = await joined(g);
    await link.send({ t: 'frame', frame: toHex(await who.status()) });
    const r = fakeRadio({ region: 'US', name: 'karmyq-e1', psk: CHANNEL_KEY, ...change });
    await expect(g.gateway.attachRadio(r.radio)).rejects.toThrow(/radio configuration/);
    expect(r.sent).toHaveLength(0);
  });

  it('a radio on defaults is configured from the gateway\'s own key and read back', async () => {
    const g = await ready();
    const r = fakeRadio({ region: 'UNSET', name: 'LongFast', psk: Uint8Array.of(1), acceptsConfig: true });
    await g.gateway.attachRadio(r.radio);
    expect(r.state.region).toBe('US');
  });
});

describe('real loopback socket', () => {
  it('serves the pinned link and a member hello over TCP on one local address', async () => {
    const g = await ready();
    const server = await listen({ gateway: g.gateway, gates: OPEN, purpose: LINK_PURPOSE.member, address: '127.0.0.1', port: 0 });
    try {
      const port = (server.address() as { port: number }).port;
      const m = await member(g.c);
      const reply = await new Promise<string>((resolve, reject) => {
        const socket = tcpConnect({ host: '127.0.0.1', port });
        const reader = new LinkMessageReader();
        const hs = startClientHandshake(nodeLinkCrypto, LINK_PURPOSE.member, fromHex(g.fingerprint));
        let session: ReturnType<typeof hs.finish> | null = null;
        let shown = false;
        socket.on('connect', () => socket.write(frameLinkMessage(hs.hello)));
        socket.on('data', (chunk) => {
          for (const msg of reader.push(new Uint8Array(chunk))) {
            if (!session) {
              session = hs.finish(msg);
              socket.write(frameLinkMessage(session.seal({ t: 'get_gateway_enrollment' })));
            } else if (!shown) {
              shown = session.open(msg).t === 'gateway_enrollment';
              if (!shown) { reject(new Error('no enrollment')); socket.end(); return; }
              socket.write(frameLinkMessage(session.seal(m.hello(session))));
            } else {
              resolve(session.open(msg).t);
              socket.end();
            }
          }
        });
        socket.on('error', reject);
      });
      expect(reply).toBe('welcome');
    } finally {
      server.close();
    }
  });
});

describe('command line', () => {
  it('with the shipped gates it binds nothing, opens no state and says so', async () => {
    const { main } = await import('../../src/main');
    const lines: string[] = [];
    expect(await main(['--community', '11111111-1111-4111-8111-111111111111', '--address', '127.0.0.1'], undefined, '/nonexistent', (l) => lines.push(l))).toBe(2);
    expect(lines.join('\n')).toMatch(/not available yet/);
  });

  it('refuses to run on Windows before it opens any state, because the folder cannot be closed there', async () => {
    const { main } = await import('../../src/main');
    const lines: string[] = [];
    const args = ['--community', '11111111-1111-4111-8111-111111111111', '--address', '127.0.0.1', '--release-key', '02'.padEnd(66, '1')];
    // '/nonexistent' would throw if main got as far as opening the state folder.
    expect(await main(args, OPEN, '/nonexistent', (l) => lines.push(l), 'win32')).toBe(78);
    expect(lines.join('\n')).toMatch(/Linux or macOS only/);
    await expect(main(args, OPEN, '/nonexistent', () => undefined, 'linux')).rejects.toThrow(/ENOENT/);
  });
});
