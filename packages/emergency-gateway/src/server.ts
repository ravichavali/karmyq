/**
 * TCP listeners for the gateway (Sprint 158, plan Task 7). Each binds one explicitly chosen local
 * address, never every interface, and only while its gate is open: a closed gate means no bind at
 * all, so a phone cannot even reach it. Messages are bounded by the link layer.
 */
import { createServer, isIP, type Server } from 'net';
import { LINK_PURPOSE, type LinkPurpose } from '@karmyq/shared/emergency';
import { EmergencyGateway, GatewayRefused, type GatewayGates } from './gateway';

const WILDCARDS = new Set(['0.0.0.0', '::', '::0', '0:0:0:0:0:0:0:0']);
const IDLE_MS = 60_000;

/** Private or link-local addresses only: the gateway is a local service, never an internet relay. */
export function isLocalAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a === 127;
  }
  if (isIP(address) === 6) {
    const lower = address.toLowerCase();
    return lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd');
  }
  return false;
}

export function listen(p: { gateway: EmergencyGateway; gates: GatewayGates; purpose: LinkPurpose; address: string; port: number }): Promise<Server> {
  const open = p.purpose === LINK_PURPOSE.setup ? p.gates.adminSetup : p.gates.forwarding;
  if (!open) return Promise.reject(new GatewayRefused(p.purpose === LINK_PURPOSE.setup ? 'admin setup is not available' : 'member service is not available'));
  if (WILDCARDS.has(p.address) || !isLocalAddress(p.address)) return Promise.reject(new GatewayRefused('choose one local network address'));
  if (p.purpose === LINK_PURPOSE.member && !p.gateway.isProvisioned) return Promise.reject(new GatewayRefused('gateway not provisioned'));
  const server = createServer((socket) => {
    socket.setTimeout(IDLE_MS, () => socket.destroy());
    let handler: ReturnType<EmergencyGateway['connection']>;
    try {
      handler = p.gateway.connection(p.purpose, {
        write: (bytes) => { socket.write(bytes); },
        close: () => { socket.end(); },
      });
    } catch {
      socket.destroy();
      return;
    }
    socket.on('data', (chunk) => {
      handler.onData(new Uint8Array(chunk)).catch(() => socket.destroy());
    });
    socket.on('close', () => handler.onClose());
    socket.on('error', () => socket.destroy());
  });
  server.maxConnections = 16;
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ host: p.address, port: p.port, exclusive: true }, () => resolve(server));
  });
}
