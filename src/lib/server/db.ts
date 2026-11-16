import { env } from 'cloudflare:workers';

/**
 * The D1 database.
 *
 * `cloudflare:workers` is a module the Cloudflare adapter provides. In
 * development it points at a local copy of the database; in production it
 * points at the real one. The code that uses it is the same either way.
 *
 * This file lives in `src/lib/server/` on purpose. SvelteKit refuses to let
 * code in the browser import anything from that folder, so the database can
 * never be reached from client-side code by accident.
 */
export function db(): D1Database {
	return env.DB;
}
