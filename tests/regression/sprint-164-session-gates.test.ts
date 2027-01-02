/**
 * Sprint 164: signing out everywhere holds only while nobody reads or makes a token in a way of their own. Two complete
 * lists: who verifies a token, and who makes one. Anything new fails here until someone writes down why it is right.
 */
import { Call, callsIn, read, sourceFiles, where } from './sourceCalls';

const files = sourceFiles();
const calls = files.flatMap((file) => callsIn(file));
const callsOf = (name: RegExp): string[] => calls.filter(({ callee }) => name.test(callee)).map(where).sort();

describe('reading a token', () => {
  it('only the shared file verifies a signature, and only the live check uses it', () => {
    expect(callsOf(/^(?:jwt|jsonwebtoken)\.verify$|^verify$|^jose\./)).toEqual([
      'packages/shared/middleware/tokens.ts verifyTokenWithRotation',
      'packages/shared/middleware/tokens.ts verifyTokenWithRotation',
    ]);
    expect(callsOf(/verifyTokenWithRotation$/)).toEqual(['packages/shared/middleware/liveAccount.ts verifyLiveToken']);
  });

  it('every other reader goes through the live check', () => {
    expect(callsOf(/verifyLiveToken$|verifyRequestToken$/)).toEqual([
      'packages/shared/middleware/auth.ts authMiddleware',
      'packages/shared/middleware/auth.ts optionalAuthMiddleware',
      'packages/shared/middleware/liveAccount.ts verifyRequestToken',
      'services/auth-service/src/routes/auth.ts router.get /verify',
      'services/cleanup-service/src/index.ts adminAuthMiddleware',
      'services/messaging-service/src/index.ts the module',
      'services/notification-service/src/middleware/sseAuth.ts sseAuthMiddleware',
      'services/request-service/src/middleware/adminAuth.ts verifyToken',
    ]);
  });

  it('nobody trusts what a token says without verifying it', () => {
    expect(callsOf(/(?:^|\.)decode$/).filter((place) => !/emergency/.test(place))).toEqual([]);
  });

  it('a connection that stays open is asked again: the notice stream and the chat socket', () => {
    expect(callsOf(/^watchLiveAccount$/)).toEqual([
      'services/messaging-service/src/socket/messageHandler.ts io.on connection',
      'services/notification-service/src/routes/notifications.ts sseHandler',
    ]);
  });

  // In production a service that forgets refuses everyone, so this finds it before a deploy does.
  it('every service that reads tokens installs the check, before it starts to listen', () => {
    const readers = [...new Set(files.filter((file) => file.startsWith('services/')
      && /\b(?:authMiddleware|optionalAuthMiddleware|verifyLiveToken)\b/.test(read(file))).map((file) => file.split('/')[1]))];
    expect(readers).toEqual([
      'auth-service', 'cleanup-service', 'community-service', 'messaging-service', 'notification-service',
      'reputation-service', 'request-service', 'social-graph-service',
    ]);
    for (const service of readers) {
      const own = callsIn(`services/${service}/src/index.ts`);
      const at = (name: RegExp) => own.filter(({ callee }) => name.test(callee)).map(({ node }) => node.getStart());
      const [installed, ...more] = at(/^installLiveAccountCheck$/);
      expect({ service, installed: installed !== undefined, more }).toEqual({ service, installed: true, more: [] });
      for (const listening of at(/^(?:app|server|httpServer)\.listen$/)) expect(installed).toBeLessThan(listening);
    }
  });
});

describe('making a token', () => {
  it('four places sign one, and each is known', () => {
    expect(callsOf(/^(?:jwt|jsonwebtoken)\.sign$|^sign$/)).toEqual([
      'services/auth-service/src/services/demoSessionService.ts createDemoSession', // a persona that can't be reset or leave
      'services/auth-service/src/utils/session.ts issueSession',
      'services/community-service/src/services/membershipToken.ts withCurrentCommunities', // copies its times, below
      'services/simulation-service/src/db-user-loader.ts generateToken', // simulated people, by the simulator itself
    ]);
  });

  it('a new issue time is given only where someone has just proved who they are, or made the account', () => {
    expect(callsOf(/^issueSession$/)).toEqual([
      'services/auth-service/src/routes/auth.ts router.post /login',
      'services/auth-service/src/routes/auth.ts router.post /refresh',
      'services/auth-service/src/routes/auth.ts router.post /register',
    ]);
  });

  it('a token that is made from a token copies both of its times', () => {
    const body = read('services/community-service/src/services/membershipToken.ts');
    const [{ node }] = callsIn('membershipToken.ts', body).filter(({ callee }) => callee === 'jwt.sign');
    const [claims, , options] = node.arguments;
    expect(claims.getText()).toMatch(/\biat: \w+\.iat\b/);
    expect(claims.getText()).toMatch(/\bexp: \w+\.exp\b/);
    expect(options?.getText() ?? '').not.toMatch(/expiresIn/);
  });
});

it('the lists see through comments and strings, and name the place', () => {
  const body = "// jwt.verify(x)\nconst a = 'jwt.verify(x)';\nrouter.get('/x', async () => { jwt.verify(t, s); });";
  expect(callsIn('a.ts', body).filter(({ callee }: Call) => callee === 'jwt.verify').map(where)).toEqual(['a.ts router.get /x']);
});
