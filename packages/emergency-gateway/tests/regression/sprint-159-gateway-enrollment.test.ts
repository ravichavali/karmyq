/**
 * Sprint 159 Task 2 (gateway side; promoted from tests/tdd/ once green): the gateway keeps the backend enrollment it checked at setup and shows
 * it to a member link before hello, through the gateway-authenticated get_gateway_enrollment exchange. The
 * reply holds only public enrollment fields, grants no member operation, and a gateway provisioned before
 * Sprint 159 (no proof saved) must be set up again instead of serving members.
 */
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { LINK_PURPOSE, adminKeyBundleMessage, fromHex, gatewayEnrollmentMessage, toHex } from '@karmyq/shared/emergency';
import { nodeLinkCrypto as crypto } from '../../src/nodeCrypto';
import { NOW, OPEN, community, connect, flush, goodRadio, member, memberLink, openGateway, provision, type Community } from '../helpers/fixtures';

/** Strip the saved proof, as a Sprint 158 gateway's provisioned.json has none. */
function makeLegacy(dir: string) {
  const file = join(dir, 'provisioned.json');
  const legacy = JSON.parse(readFileSync(file, 'utf8'));
  delete legacy.signedEnrollmentHex;
  writeFileSync(file, JSON.stringify(legacy));
}

const PUBLIC_FIELDS = ['t', 'community_id', 'gateway_device_id', 'epoch', 'region', 'signing_public_key', 'encryption_public_key', 'signed_enrollment'].sort();

async function provisioned(c: Community = community()) {
  const { gateway, dir } = openGateway(c);
  await provision(c, gateway);
  const pairing = gateway.memberPairingCode('192.168.1.20', 7357);
  return { c, gateway, dir, pairing };
}

/** The phone's check, written out here so the gateway test stands alone. */
function verifies(c: Community, pairing: Record<string, string>, reply: Record<string, unknown>): boolean {
  const adminKeys = c.admins.map((a) => a.publicKey).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
  const digest = crypto.sha256(adminKeyBundleMessage({ communityId: c.communityId, epoch: c.epoch, adminKeys }));
  const message = gatewayEnrollmentMessage({ communityId: c.communityId, gatewayDeviceId: pairing.gateway_device_id, epoch: c.epoch,
    signingPublicKey: fromHex(String(reply.signing_public_key)), encryptionPublicKey: fromHex(String(reply.encryption_public_key)),
    localLinkFingerprint: fromHex(pairing.local_link_fingerprint), adminKeyBundleDigest: digest, regionCode: 'US' });
  return crypto.verify(c.release.publicKey, message, fromHex(String(reply.signed_enrollment)));
}

describe('Sprint 159: gateway enrollment before member hello', () => {
  it('answers get_gateway_enrollment before hello with the checked backend enrollment, public fields only', async () => {
    const { c, gateway, pairing } = await provisioned();
    const link = await connect(gateway, LINK_PURPOSE.member, pairing.local_link_fingerprint);
    const reply = (await link.send({ t: 'get_gateway_enrollment' }))!;
    expect(reply.t).toBe('gateway_enrollment');
    expect(Object.keys(reply).sort()).toEqual(PUBLIC_FIELDS);
    expect(reply).toMatchObject({ community_id: c.communityId, gateway_device_id: gateway.gatewayDeviceId, epoch: 1, region: 'US' });
    expect(verifies(c, pairing, reply)).toBe(true);
    // No channel key, admin key, member or queue data travels in it.
    expect(JSON.stringify(reply)).not.toMatch(/channel|admin|member|queue|psk/i);
    // The normal hello still follows on the same link, and only then member traffic.
    const m = await member(c);
    expect((await link.send(m.hello(link.session)))?.t).toBe('welcome');
  });

  it('grants nothing before hello: a frame instead of hello is refused, and the enrollment is answered once', async () => {
    const { c, gateway, pairing } = await provisioned();
    const m = await member(c);
    const a = await connect(gateway, LINK_PURPOSE.member, pairing.local_link_fingerprint);
    expect((await a.send({ t: 'get_gateway_enrollment' }))?.t).toBe('gateway_enrollment');
    expect(await a.send({ t: 'frame', frame: toHex(await m.status()) })).toMatchObject({ t: 'refused', reason: 'expected hello' });
    expect(a.closed).toBe(true);
    const b = await connect(gateway, LINK_PURPOSE.member, pairing.local_link_fingerprint);
    expect((await b.send({ t: 'get_gateway_enrollment' }))?.t).toBe('gateway_enrollment');
    expect(await b.send({ t: 'get_gateway_enrollment' })).toMatchObject({ t: 'refused', reason: 'expected hello' });
    expect(gateway.pendingCount).toBe(0);
  });

  it('refuses a hello that was not preceded by the enrollment reply: there is no hello-first route (Codex PR round 1)', async () => {
    const { c, gateway, pairing } = await provisioned();
    const link = await connect(gateway, LINK_PURPOSE.member, pairing.local_link_fingerprint);
    const m = await member(c);
    expect(await link.send(m.hello(link.session))).toMatchObject({ t: 'refused', reason: 'expected get_gateway_enrollment before hello' });
    expect(link.closed).toBe(true);
    expect(gateway.pendingCount).toBe(0);
    // The same member with the enrollment shown first is admitted, so the refusal is about the order alone.
    const ok = await memberLink(gateway, pairing.local_link_fingerprint);
    expect((await ok.send(m.hello(ok.session)))?.t).toBe('welcome');
  });

  it('after hello the exchange is not available again (no member operation runs through it)', async () => {
    const { c, gateway, pairing } = await provisioned();
    const link = await memberLink(gateway, pairing.local_link_fingerprint);
    const m = await member(c);
    expect((await link.send(m.hello(link.session)))?.t).toBe('welcome');
    expect(await link.send({ t: 'get_gateway_enrollment' })).toMatchObject({ t: 'refused', reason: 'expected frame' });
  });

  it('a re-provisioning between the enrollment reply and hello refuses that hello', async () => {
    const { c, gateway, pairing } = await provisioned();
    const link = await connect(gateway, LINK_PURPOSE.member, pairing.local_link_fingerprint);
    expect((await link.send({ t: 'get_gateway_enrollment' }))?.t).toBe('gateway_enrollment');
    await provision(c, gateway);
    const m = await member(c);
    expect(await link.send(m.hello(link.session))).toMatchObject({ t: 'refused', reason: 'gateway was set up again; connect again' });
    expect(link.closed).toBe(true);
  });

  it('keeps the proof across a restart', async () => {
    const { c, dir, pairing } = await provisioned();
    const again = openGateway(c, OPEN, dir).gateway;
    const link = await connect(again, LINK_PURPOSE.member, pairing.local_link_fingerprint);
    const reply = (await link.send({ t: 'get_gateway_enrollment' }))!;
    expect(verifies(c, pairing, reply)).toBe(true);
  });

  it('a gateway provisioned without a saved proof (Sprint 158 state) must be set up again: no enrollment, no hello, no pairing code', async () => {
    const { c, dir, pairing } = await provisioned();
    const file = join(dir, 'provisioned.json');
    const legacy = JSON.parse(readFileSync(file, 'utf8'));
    delete legacy.signedEnrollmentHex;
    writeFileSync(file, JSON.stringify(legacy));
    const old = openGateway(c, OPEN, dir).gateway;
    expect(old.isProvisioned).toBe(true);
    expect(() => old.memberPairingCode('192.168.1.20', 7357)).toThrow(/set up again/);
    const a = await connect(old, LINK_PURPOSE.member, pairing.local_link_fingerprint);
    expect(await a.send({ t: 'get_gateway_enrollment' })).toMatchObject({ t: 'refused', reason: expect.stringMatching(/set up again/) });
    const b = await connect(old, LINK_PURPOSE.member, pairing.local_link_fingerprint);
    const m = await member(c);
    expect(await b.send(m.hello(b.session))).toMatchObject({ t: 'refused', reason: expect.stringMatching(/set up again/) });
    // Setting it up again restores member service.
    await provision(c, old);
    const d = await connect(old, LINK_PURPOSE.member, pairing.local_link_fingerprint);
    expect((await d.send({ t: 'get_gateway_enrollment' }))?.t).toBe('gateway_enrollment');
  });

  it('a gateway without a saved proof takes no radio and forwards nothing queued under the old setup', async () => {
    const { c, gateway, dir } = await provisioned();
    const link = await memberLink(gateway, gateway.memberPairingCode('192.168.1.20', 7357).local_link_fingerprint);
    const m = await member(c);
    expect((await link.send(m.hello(link.session)))?.t).toBe('welcome');
    expect((await link.send({ t: 'frame', frame: toHex(await m.status()) }))?.t).toBe('accepted');
    makeLegacy(dir);
    const old = openGateway(c, OPEN, dir).gateway;
    expect(old.pendingCount).toBe(1);
    const r = goodRadio();
    await expect(old.attachRadio(r.radio)).rejects.toThrow(/set up again/);
    await flush();
    expect(r.sent).toEqual([]);
  });

  it('the command line keeps the setup listener up for a gateway without a saved proof, and opens no member service', async () => {
    const { c, dir } = await provisioned();
    makeLegacy(dir);
    const { main } = await import('../../src/main');
    const args = ['--community', c.communityId, '--address', '127.0.0.1', '--release-key', toHex(c.release.publicKey), '--radio', '/dev/never'];
    const served: string[] = [];
    const serve = async (p: { purpose: string }) => { served.push(p.purpose); return {} as never; };
    const lines: string[] = [];
    expect(await main(args, OPEN, dir, (l) => lines.push(l), 'linux', serve as never)).toBe(0);
    expect(served).toEqual([LINK_PURPOSE.setup]);
    expect(lines.join('\n')).toMatch(/Setup code/);
    expect(lines.join('\n')).toMatch(/must be set up again/);
    expect(lines.join('\n')).not.toMatch(/Member pairing code/);
    // With setup closed there is nothing to wait for: it says why and stops.
    const only: string[] = [];
    expect(await main(args, { forwarding: true, adminSetup: false }, dir, (l) => only.push(l), 'linux', serve as never)).toBe(1);
    expect(only.join('\n')).toMatch(/must be set up again/);
  });

  it('a setup that fails to save does not refuse a hello that followed the current enrollment', async () => {
    const { c, gateway, pairing } = await provisioned();
    const link = await connect(gateway, LINK_PURPOSE.member, pairing.local_link_fingerprint);
    expect((await link.send({ t: 'get_gateway_enrollment' }))?.t).toBe('gateway_enrollment');
    const state = (gateway as unknown as { state: { write: (...a: unknown[]) => void } }).state;
    const real = state.write.bind(state);
    state.write = () => { throw new Error('disk full'); };
    await expect(provision(c, gateway)).rejects.toThrow();
    state.write = real;
    const m = await member(c);
    expect((await link.send(m.hello(link.session)))?.t).toBe('welcome');
  });

  it('setup still works on its own and saves the proof it checked', async () => {
    const { dir } = await provisioned();
    const saved = JSON.parse(readFileSync(join(dir, 'provisioned.json'), 'utf8'));
    expect(saved.signedEnrollmentHex).toMatch(/^[0-9a-f]{128}$/);
    expect(NOW).toBeGreaterThan(0);
  });
});
