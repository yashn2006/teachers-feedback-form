import { randomBytes } from 'node:crypto';
import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

const GEMINI_PLACEHOLDER = 'MY_GEMINI_API_KEY';

function pickAiProvider(): 'deepseek' | 'gemini' | 'mock' {
  const forced = (process.env.AI_PROVIDER ?? '').toLowerCase();
  if (forced === 'deepseek' || forced === 'gemini' || forced === 'mock') return forced;
  if (process.env.DEEPSEEK_API_KEY) return 'deepseek';
  const gemini = process.env.GEMINI_API_KEY;
  if (gemini && gemini !== GEMINI_PLACEHOLDER) return 'gemini';
  return 'mock';
}

function parseBoundedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

const devFallbackSecret = randomBytes(32).toString('base64url');

export const config = {
  isProd,
  port: parseBoundedInt(process.env.PORT, 3000, 1, 65535),

  /** Supabase: Project Settings > Database > Connection string (URI). */
  databaseUrl: process.env.DATABASE_URL ?? '',
  /** auto = TLS for remote hosts, off for localhost. Or force with require / disable. */
  databaseSsl: (process.env.DATABASE_SSL ?? 'auto').toLowerCase(),
  dbPoolMax: parseBoundedInt(process.env.DB_POOL_MAX, 10, 1, 100),

  /** Signs login cookies. Must be a long random string in production. */
  jwtSecret: process.env.JWT_SECRET || (isProd ? '' : devFallbackSecret),
  studentSessionHours: 8,
  adminSessionHours: 12,

  /** Number of reverse proxies in front of the app (Cloud Run, Render, etc. = 1). */
  trustProxy: parseBoundedInt(process.env.TRUST_PROXY, 0, 0, 10),
  /** Shared with the Cloudflare Pages Function in API-only deployments. */
  apiProxySecret: process.env.API_PROXY_SECRET ?? '',

  ai: {
    provider: pickAiProvider(),
    deepseekKey: process.env.DEEPSEEK_API_KEY ?? '',
    deepseekModel: process.env.DEEPSEEK_MODEL ?? 'deepseek-chat',
    geminiKey: process.env.GEMINI_API_KEY ?? '',
    geminiModel: process.env.GEMINI_MODEL ?? 'gemini-4-hydrogen',
    geminiQuestionModel: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
  },
};

/** Call once at startup. Throws a readable error if something required is missing. */
export function assertConfig(options: { allowMissingDatabase?: boolean } = {}) {
  const problems: string[] = [];
  if (!config.databaseUrl && !options.allowMissingDatabase) {
    problems.push('DATABASE_URL is not set (copy it from Supabase: Project Settings > Database).');
  }
  if (config.jwtSecret.length < 32) {
    problems.push('JWT_SECRET must be set to a random string of at least 32 characters.');
  }
  if (problems.length > 0) {
    throw new Error(`Configuration problem:\n- ${problems.join('\n- ')}`);
  }
}
