/**
 * Command line for the gateway computer (Sprint 158). With the shipped gates (both false) it only
 * says that setup and forwarding are not available. A controlled test build passes open gates.
 *
 *   node dist/main.js --community <uuid> --address <local IP> --release-key <hex> [--setup-port 7358] [--member-port 7357] [--radio /dev/ttyACM0]
 *
 * State lives in the fixed folder GATEWAY_STATE_DIR (create it 0700 for the gateway user first).
 * The setup and pairing codes are printed as JSON; show them as a QR code with any QR tool.
 */
import { LINK_PURPOSE, fromHex } from '@karmyq/shared/emergency';
import { EmergencyGateway, GatewayRefused } from './gateway';
import { GATEWAY_ADMIN_SETUP_RELEASE_GATE, GATEWAY_FORWARDING_RELEASE_GATE } from './gates';
import { MeshtasticCodec } from './meshtasticCodec';
import { openSerialRadio } from './radioSerial';
import { listen } from './server';
import { GATEWAY_STATE_DIR, GatewayStateFolder, hasPosixModes } from './state';

function arg(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

export async function main(args: string[], gates = { forwarding: GATEWAY_FORWARDING_RELEASE_GATE, adminSetup: GATEWAY_ADMIN_SETUP_RELEASE_GATE },
  stateDir = GATEWAY_STATE_DIR, log: (line: string) => void = (l) => process.stdout.write(`${l}\n`), platform: NodeJS.Platform = process.platform,
  serve: typeof listen = listen): Promise<number> {
  if (!gates.forwarding && !gates.adminSetup) {
    log('Emergency radio gateway is not available yet: setup and forwarding are switched off in this build.');
    return 2;
  }
  // The state folder's keys are protected by POSIX modes, which Windows does not have (Sprint 159 Task 1a).
  if (!hasPosixModes(platform)) {
    log('The emergency radio gateway runs on Linux or macOS only, so its state folder can be closed to other users.');
    return 78;
  }
  const communityId = arg(args, 'community');
  const address = arg(args, 'address');
  const releaseKeyHex = arg(args, 'release-key');
  if (!communityId || !address || !releaseKeyHex || !/^[0-9a-f]{66}$/i.test(releaseKeyHex)) {
    log('Usage: --community <uuid> --address <local IP> --release-key <the published backend release public key, 66 hex digits>');
    return 64;
  }
  const gateway = EmergencyGateway.open({ state: new GatewayStateFolder(stateDir), communityId, releaseKey: fromHex(releaseKeyHex), gates });
  try {
    if (gates.adminSetup) {
      await serve({ gateway, gates, purpose: LINK_PURPOSE.setup, address, port: Number(arg(args, 'setup-port') ?? 7358) });
      log(`Setup code: ${JSON.stringify(gateway.setupCode())}`);
    }
    // A gateway set up before Sprint 159 has no saved backend enrollment: it serves no member and no radio,
    // but its setup listener above stays up so an admin can set it up again.
    if (gates.forwarding && gateway.isProvisioned && !gateway.servesMembers) {
      log('This gateway must be set up again before it serves members: it has no saved backend approval.');
      if (!gates.adminSetup) return 1;
    } else if (gates.forwarding && gateway.isProvisioned) {
      const port = Number(arg(args, 'member-port') ?? 7357);
      await serve({ gateway, gates, purpose: LINK_PURPOSE.member, address, port });
      const radioPath = arg(args, 'radio');
      if (radioPath) await gateway.attachRadio(await openSerialRadio(radioPath, new MeshtasticCodec()));
      log(`Member pairing code: ${JSON.stringify(gateway.memberPairingCode(address, port))}`);
    }
  } catch (error) {
    if (error instanceof GatewayRefused) { log(error.message); return 1; }
    throw error;
  }
  return 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => { if (code !== 0) process.exit(code); }).catch((e) => { process.stderr.write(`${String(e)}\n`); process.exit(1); });
}
