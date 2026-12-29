// Postgres access for the Vercel functions: one small pool per function instance, a transaction
// helper, and a schema that is created (idempotently) the first time any route runs.
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { SCHEMA_SQL } from './schema';
import { seedBase } from './seed';

/** Anything that can run a query: the pool or a client inside a transaction. */
export type Db = { query: PoolClient['query'] };

/** Thrown when Postgres can't be reached, so routes answer 503 and the app goes offline-friendly. */
export class DatabaseUnavailable extends Error {}

let pool: Pool | null = null;
let ready: Promise<void> | null = null;

/** Whether DATABASE_URL is set. Without it every route answers 503. */
export const dbConfigured = () => !!process.env.DATABASE_URL;

function isLocal(url: string) {
  return /@(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(url);
}

function getPool() {
  if (!pool) {
    const url = process.env.DATABASE_URL || '';
    pool = new Pool({
      connectionString: url,
      max: 2,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      ssl: isLocal(url) ? false : { rejectUnauthorized: true },
    });
    // An idle client can drop when the database sleeps; that must not crash the function.
    pool.on('error', () => {});
  }
  return pool;
}

const CONNECTION_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', '57P01', '57P03']);

function unavailable(e: unknown) {
  const err = e as { code?: string; message?: string };
  return (err?.code && CONNECTION_CODES.has(err.code)) || /timeout|terminated|connect/i.test(err?.message || '');
}

async function connect() {
  try {
    return await getPool().connect();
  } catch (e) {
    if (unavailable(e)) throw new DatabaseUnavailable('database unreachable');
    throw e;
  }
}

/** Creates the tables and the sample people the first time; later calls reuse the same promise. */
export function ensureReady(): Promise<void> {
  ready ||= (async () => {
    const client = await connect();
    try {
      await client.query('select pg_advisory_lock(7310)');
      await client.query(SCHEMA_SQL);
      await seedBase(client);
    } finally {
      await client.query('select pg_advisory_unlock(7310)').catch(() => {});
      client.release();
    }
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

/** Runs one parameterised query on the pool. */
export async function query<T extends QueryResultRow>(text: string, values: unknown[] = []) {
  await ensureReady();
  try {
    return await getPool().query<T>(text, values);
  } catch (e) {
    if (unavailable(e)) throw new DatabaseUnavailable('database unreachable');
    throw e;
  }
}

/** The pool itself, as a Db, for reads that don't need a transaction. */
export const db: Db = { query: ((text: string, values?: unknown[]) => query(text, values)) as Db['query'] };

/** Runs `fn` in one READ COMMITTED transaction; money moves lock their account rows inside it. */
export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureReady();
  const client = await connect();
  try {
    await client.query('begin');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    if (unavailable(e)) throw new DatabaseUnavailable('database unreachable');
    throw e;
  } finally {
    client.release();
  }
}

/** Closes the pool (tests). */
export async function closeDb() {
  const p = pool;
  pool = null;
  ready = null;
  await p?.end();
}
