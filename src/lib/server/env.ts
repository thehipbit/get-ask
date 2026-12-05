import { env } from 'cloudflare:workers';

/**
 * The environment the Worker runs in.
 *
 * The bindings and the secrets Cloudflare gives the Worker: the email
 * binding, the address the emails come from and the salt.
 *
 * This module is a seam, and it is the second one. Chapter 07 made a seam
 * for the database, because `cloudflare:workers` is a virtual module that the
 * Cloudflare adapter provides and Vitest cannot intercept a virtual module —
 * so nothing a test loads may import it directly. The secret and the email
 * binding need the same treatment and get the same shape: the code asks this
 * module for what it needs, and a test replaces it with a plain object.
 *
 * The database is not here. It has a module of its own, and it is the one
 * place that knows how to reach it.
 */
export function workerEnv(): Env {
	return env;
}
