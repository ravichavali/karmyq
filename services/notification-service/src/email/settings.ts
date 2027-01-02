/**
 * The mail settings (Sprint 164). Only this service has them, and only this file reads them. With MAIL_ENABLED off, or
 * with any setting missing or malformed, nothing is sent and every page that offers an email says that it can't.
 */
export interface MailSettings {
  host: string;
  port: number;
  user: string;
  password: string;
  /** As written in the From line, with the bare address beside it for the envelope. */
  from: string;
  fromAddress: string;
  dailyLimit: number;
  /** The public address of the site, with no slash at its end. Every link starts with it. */
  site: string;
}

export type MailConfig =
  | { state: 'off' }
  | { state: 'incomplete'; problems: string[] }
  | { state: 'set'; settings: MailSettings };

const DAILY_LIMIT = 200;
const FROM = /^(?:[^<>\r\n]*<([^\s<>@]+@[^\s<>@]+)>|([^\s<>@]+@[^\s<>@]+))$/;

export function readMailSettings(env: NodeJS.ProcessEnv = process.env): MailConfig {
  if (env.MAIL_ENABLED !== 'true') return { state: 'off' };

  const value = (name: string) => (env[name] ?? '').trim();
  const port = Number(value('SMTP_PORT'));
  const dailyLimit = value('MAIL_DAILY_LIMIT') ? Number(value('MAIL_DAILY_LIMIT')) : DAILY_LIMIT;
  const from = value('MAIL_FROM').match(FROM);
  const site = value('FRONTEND_URL').replace(/\/+$/, '');

  const problems = [
    ...['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD'].filter((name) => !value(name)),
    ...(Number.isInteger(port) && port > 0 && port < 65536 ? [] : ['SMTP_PORT']),
    ...(from ? [] : ['MAIL_FROM']),
    ...(Number.isInteger(dailyLimit) && dailyLimit > 0 ? [] : ['MAIL_DAILY_LIMIT']),
    ...(/^https?:\/\/[^\s/]+$/.test(site) ? [] : ['FRONTEND_URL']),
  ];
  if (!from || problems.length) return { state: 'incomplete', problems };
  return {
    state: 'set',
    settings: {
      host: value('SMTP_HOST'), port, user: value('SMTP_USER'), password: value('SMTP_PASSWORD'),
      from: value('MAIL_FROM'), fromAddress: from[1] ?? from[2], dailyLimit, site,
    },
  };
}
