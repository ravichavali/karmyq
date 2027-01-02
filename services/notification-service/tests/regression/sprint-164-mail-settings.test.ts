/**
 * Sprint 164: email is off until every setting is there and well formed, and an operator finds each one in the example
 * files and in the compose files. Only this service gets them, so no other can disagree about whether email works.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { readFailure } from '../../src/email/connection';
import { readMailSettings } from '../../src/email/settings';

const root = path.resolve(__dirname, '../../../..');
const file = (name: string) => readFileSync(path.join(root, name), 'utf8');
const FULL = {
  MAIL_ENABLED: 'true', SMTP_HOST: 'smtp.provider.net', SMTP_PORT: '587', SMTP_USER: 'u', SMTP_PASSWORD: 'p',
  MAIL_FROM: 'Karmyq <hello@karmyq.com>', FRONTEND_URL: 'https://karmyq.com/',
};
const given = (changes: Record<string, string | undefined> = {}) => readMailSettings({ ...FULL, ...changes } as NodeJS.ProcessEnv);

it('reads a full set', () => {
  expect(given()).toEqual({
    state: 'set',
    settings: { host: 'smtp.provider.net', port: 587, user: 'u', password: 'p', from: FULL.MAIL_FROM, fromAddress: 'hello@karmyq.com', dailyLimit: 200, site: 'https://karmyq.com' },
  });
  expect(given({ MAIL_FROM: 'hello@karmyq.com', MAIL_DAILY_LIMIT: '50' })).toMatchObject({ settings: { fromAddress: 'hello@karmyq.com', dailyLimit: 50 } });
});

it.each([undefined, '', 'false', 'TRUE', '1', 'yes'])('is off when MAIL_ENABLED is %p', (value) => {
  expect(given({ MAIL_ENABLED: value })).toEqual({ state: 'off' });
});

it.each([
  ['SMTP_HOST', ''], ['SMTP_USER', ' '], ['SMTP_PASSWORD', undefined], ['SMTP_PORT', ''], ['SMTP_PORT', '70000'], ['SMTP_PORT', 'smtp'],
  ['MAIL_FROM', 'Karmyq'], ['MAIL_FROM', 'a@b.c\r\nBcc: d@e.f'], ['MAIL_FROM', 'X <a@b.c> <d@e.f>'], ['MAIL_DAILY_LIMIT', '0'], ['MAIL_DAILY_LIMIT', 'many'],
  ['FRONTEND_URL', ''], ['FRONTEND_URL', 'karmyq.com'], ['FRONTEND_URL', 'https://karmyq.com/app'],
])('names %s when it is %p, and never shows what it is', (name, value) => {
  expect(given({ [name]: value })).toEqual({ state: 'incomplete', problems: [name] });
});

it('every setting that the code reads is in the three example files, in both compose files, and with this service only', () => {
  const settings = [...new Set([...file('services/notification-service/src/email/settings.ts').matchAll(/'((?:MAIL|SMTP)_[A-Z_]+|FRONTEND_URL)'|env\.(MAIL_ENABLED)/g)].map(([, a, b]) => a ?? b))].sort();
  expect(settings).toEqual(['FRONTEND_URL', 'MAIL_DAILY_LIMIT', 'MAIL_ENABLED', 'MAIL_FROM', 'SMTP_HOST', 'SMTP_PASSWORD', 'SMTP_PORT', 'SMTP_USER']);
  for (const example of ['.env.example', '.env.demo.example', '.env.qa.example']) {
    for (const name of settings) expect({ example, name, lines: file(example).match(new RegExp(`^${name}=`, 'gm'))?.length }).toEqual({ example, name, lines: 1 });
    expect(file(example)).toMatch(/^SMTP_PASSWORD=$/m);
    expect(file(example)).toMatch(/^MAIL_ENABLED=false$/m);
  }
  for (const compose of ['prod', 'qa'].map((name) => `infrastructure/docker/docker-compose.${name}.yml`)) {
    const services = file(compose).split(/\n(?=  [a-z-]+:\n)/);
    for (const name of settings.filter((each) => each !== 'FRONTEND_URL')) {
      const with_ = services.filter((text) => new RegExp(`^ {6}${name}: `, 'm').test(text)).map((text) => text.trim().split(':')[0]);
      expect({ compose, name, with_ }).toEqual({ compose, name, with_: ['notification-service'] });
    }
    expect(services.find((text) => text.startsWith('  notification-service:'))).toMatch(/^ {6}FRONTEND_URL: /m);
  }
  const readers = execFileSync('git', ['grep', '-lE', '(MAIL_(ENABLED|FROM|DAILY_LIMIT)|SMTP_[A-Z]+)', '--', ':(glob)services/*/src/**', 'packages/shared'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
  expect(readers).toEqual(['services/notification-service/src/email/settings.ts']);
});

describe('what a refusal is about', () => {
  it.each([
    [{ code: 'EAUTH', responseCode: 535 }, 'service', 'sign_in_refused', false],
    [{ code: 'EENVELOPE', command: 'RCPT TO', responseCode: 550, response: '550 5.1.1 unknown' }, 'recipient', 'address_refused', true],
    [{ code: 'EENVELOPE', command: 'RCPT TO', responseCode: 452, response: '452 4.2.2 full' }, 'recipient', 'address_deferred', false],
    [{ code: 'EENVELOPE', command: 'RCPT TO', responseCode: 550, response: '550 5.7.1 you may not send' }, 'recipient', 'address_forbidden', true],
    [{ code: 'EENVELOPE', command: 'RCPT TO', responseCode: 530, response: '530 5.7.0 sign in first' }, 'service', 'service_refused', false],
    [{ code: 'EENVELOPE', command: 'API' }, 'recipient', 'address_refused', true],
    [{ code: 'EENVELOPE', command: 'MAIL FROM', responseCode: 550, response: '550 no' }, 'service', 'service_refused', false],
    [{ code: 'EMESSAGE', command: 'DATA', responseCode: 554, response: '554 no' }, 'message', 'message_refused', true],
    [{ code: 'EMESSAGE', command: 'DATA', responseCode: 451, response: '451 later' }, 'message', 'message_refused', false],
    [{ code: 'ECONNECTION', command: 'CONN' }, 'connection', 'connection_lost', false],
    [{ responseCode: 421, command: 'MAIL FROM', response: '421 busy' }, 'connection', 'connection_lost', false],
  ])('%j', (error, about, code, permanent) => {
    const failure = readFailure(error);
    expect([failure.about, failure.code, failure.permanent]).toEqual([about, code, permanent]);
    expect(failure.message).toBe(code); // never the server's words: they can hold an address
  });
});
