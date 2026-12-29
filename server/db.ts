import pg from 'pg';
import { config } from './config';

// Return dates as 'YYYY-MM-DD' strings and numbers as JS numbers, which is what the frontend expects.
pg.types.setTypeParser(1082, (v) => v); // date
pg.types.setTypeParser(1700, (v) => parseFloat(v)); // numeric
pg.types.setTypeParser(20, (v) => parseInt(v, 10)); // bigint (counts)

let pool: pg.Pool | null = null;

/**
 * Safely URL-encodes reserved characters inside the password segment of a Postgres URI
 * (such as raw '@' characters copied directly from a dashboard) without double-encoding
 * already-escaped %XX sequences or altering credentials.
 */
export function normalizeDatabaseUrl(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(postgres(?:ql)?:\/\/)([^/?#]+)(.*)$/i);
  if (!match) return trimmed;
  const [, scheme, authority, rest] = match;
  const lastAt = authority.lastIndexOf('@');
  if (lastAt === -1) return trimmed;
  const userInfo = authority.slice(0, lastAt);
  const hostPort = authority.slice(lastAt + 1);
  const firstColon = userInfo.indexOf(':');
  if (firstColon === -1) return trimmed;
  const user = userInfo.slice(0, firstColon);
  const password = userInfo.slice(firstColon + 1);
  const encodedPassword = password
    .replaceAll('@', '%40')
    .replaceAll(':', '%3A')
    .replaceAll(' ', '%20');
  return `${scheme}${user}:${encodedPassword}@${hostPort}${rest}`;
}

function sslOption(connectionString: string): pg.PoolConfig['ssl'] {
  if (config.databaseSsl === 'disable') return false;
  if (config.databaseSsl === 'require') return { rejectUnauthorized: false };
  // auto
  try {
    const host = new URL(connectionString).hostname;
    const local = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
    return local ? false : { rejectUnauthorized: false };
  } catch {
    return { rejectUnauthorized: false };
  }
}

function getPool(): pg.Pool {
  if (!pool) {
    if (!config.databaseUrl) {
      throw new Error('DATABASE_URL is not set.');
    }
    const connectionString = normalizeDatabaseUrl(config.databaseUrl);
    pool = new pg.Pool({
      connectionString,
      ssl: sslOption(connectionString),
      max: config.dbPoolMax,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on('error', (err) => console.error('Postgres pool error:', err.message));
  }
  return pool;
}

export const db = {
  query<T extends pg.QueryResultRow = any>(text: string, params?: unknown[]) {
    return getPool().query<T>(text, params as any[]);
  },

  /** Run several statements as one transaction. Rolls back if the callback throws. */
  async tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // ignore rollback failure, the original error matters more
      }
      throw err;
    } finally {
      client.release();
    }
  },

  async end() {
    if (pool) {
      await pool.end();
      pool = null;
    }
  },
};

export const TODAY_IN_INDIA_SQL = `(now() at time zone 'Asia/Kolkata')::date`;

/** Today's date in India as 'YYYY-MM-DD'. Form open/close dates are compared against this. */
export async function todayInIndia(): Promise<string> {
  const { rows } = await db.query<{ today: string }>(
    `select (${TODAY_IN_INDIA_SQL})::text as today`
  );
  return rows[0].today;
}
