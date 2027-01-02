'use strict';
/**
 * Child-process driver for tests/regression/sprint-131-expo-push-real-sdk.test.ts.
 *
 * Runs under plain Node, not Jest, because production reaches expo-server-sdk through Node's own
 * require() — see the comment in src/lib/expoPush.ts. It loads that file through ts-node with this
 * service's tsconfig (the same emit as `npm run build`), from its real location so every require()
 * resolves as the built file's would, and substitutes only the database. EXPO_BASE_URL, when set,
 * comes from the environment the test spawns this with. Only data arrives on stdin, never code.
 *
 * stdin:  JSON { tokens, title, body, data? } — the database's rows, then the call
 * stdout: one JSON line { sdkVersion, sdkLoadedByRequire, openConnections, outcome, error?, consoleErrors }
 */
const Module = require('node:module');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const util = require('node:util');

const SERVICE_ROOT = path.resolve(__dirname, '..', '..');
const SOURCE = path.join(SERVICE_ROOT, 'src', 'lib', 'expoPush.ts');
const DATABASE = path.join(SERVICE_ROOT, 'src', 'database', 'db.ts');

// Nothing but loopback may be dialed from this process, so no run can ever reach exp.host.
const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);
const sockets = [];
const realConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function connectLoopbackOnly(...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = first !== null && typeof first === 'object' ? first.host : args[1];
  if (host !== undefined && !LOOPBACK.has(host)) {
    throw new Error(`egress blocked: ${host}`);
  }
  sockets.push(this);
  return realConnect.apply(this, args);
};

// Node 24 could strip the types itself, but that would keep import() native; the build does not.
require('ts-node').register({ project: path.join(SERVICE_ROOT, 'tsconfig.json'), transpileOnly: true });

const sdkEntry = require.resolve('expo-server-sdk', { paths: [path.dirname(SOURCE)] });
const sdkManifest = path.join(path.dirname(path.dirname(sdkEntry)), 'package.json');
const sdkVersion = JSON.parse(fs.readFileSync(sdkManifest, 'utf8')).version;

// The one substitution: the database answers with the rows the test supplies.
let rows = [];
require.cache[DATABASE] = Object.assign(new Module(DATABASE, module), {
  loaded: true,
  exports: {
    __esModule: true,
    default: {
      connect: async () => ({
        query: async (sql, params) => (
          /FROM auth\.users/.test(sql) ? { rows: params[0].map((id) => ({ id })) } // the delivery gate finds every account
            : /device_push_tokens/.test(sql) ? { rows } : { rows: [] }
        ),
        release: () => undefined,
      }),
    },
  },
});

let sdkLoadedByRequire = false;
const realRequire = Module.prototype.require;
Module.prototype.require = function recordSdkRequire(id) {
  if (id === 'expo-server-sdk') sdkLoadedByRequire = true;
  return realRequire.apply(this, arguments);
};

const consoleErrors = [];
const realConsoleError = console.error;
console.error = (...args) => {
  consoleErrors.push(args);
  realConsoleError(...args);
};

function finish(report) {
  // Asked as the call settles, since leaving this process closes every connection anyway.
  const openConnections = sockets.filter((socket) => !socket.destroyed).length;
  const line = JSON.stringify({ sdkVersion, openConnections, ...report, sdkLoadedByRequire, consoleErrors });
  process.stdout.write(`${line}\n`, () => process.exit(0));
}

let stdin = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  stdin += chunk;
});
process.stdin.on('end', () => {
  const call = JSON.parse(stdin);
  rows = call.tokens.map((token) => ({ expo_push_token: token }));
  const { sendPush } = require(SOURCE);
  sendPush({ recipient: 'user-1', actor: null, title: call.title, body: call.body, data: call.data }).then(
    () => finish({ outcome: 'resolved' }),
    (err) => finish({ outcome: 'rejected', error: util.inspect(err, { depth: 4 }) }),
  );
});
