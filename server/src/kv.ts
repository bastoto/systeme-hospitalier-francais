/**
 * Minimal Redis access for replication. Two transports, picked from the environment variables
 * Vercel's Redis integrations create:
 *   - REDIS_URL (redis:// or rediss://): TCP, via the official client
 *   - KV_REST_API_URL + KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN: HTTPS REST
 * Without either, replication is off and the platform runs on its local database only.
 */
type Reply = string | number | null | Reply[];
export type KV = { cmd: (args: (string | number)[]) => Promise<Reply>; kind: string };

const restUrl = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const restToken = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const redisUrl = process.env.REDIS_URL ?? process.env.KV_URL;

function restClient(url: string, token: string): KV {
  return {
    kind: 'rest',
    async cmd(args) {
      const r = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(args.map(String)),
        signal: AbortSignal.timeout(10_000),
      });
      const j = (await r.json()) as { result?: Reply; error?: string };
      if (!r.ok || j.error) throw new Error(`Redis : ${j.error ?? r.status}`);
      return j.result ?? null;
    },
  };
}

function tcpClient(url: string): KV {
  let client: Promise<{ sendCommand: (a: string[]) => Promise<unknown> }> | null = null;
  const connect = () =>
    (client ??= import('redis').then(async ({ createClient }) => {
      const c = createClient({ url, socket: { connectTimeout: 5000 } });
      c.on('error', (e: Error) => console.error('Redis', e.message));
      await c.connect();
      return c as unknown as { sendCommand: (a: string[]) => Promise<unknown> };
    }).catch((e) => { client = null; throw e; }));
  return {
    kind: 'tcp',
    async cmd(args) {
      const c = await connect();
      return (await c.sendCommand(args.map(String))) as Reply;
    },
  };
}

export const kv: KV | null = redisUrl ? tcpClient(redisUrl) : restUrl && restToken ? restClient(restUrl, restToken) : null;
