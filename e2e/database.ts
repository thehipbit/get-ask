import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

/**
 * The project root.
 *
 * The tests can be run from anywhere, so the paths to the project are worked
 * out from the file rather than from the working directory.
 */
const ROOT = path.resolve(import.meta.dirname, '..');

/**
 * The state directory the test server uses.
 *
 * The same directory as in `playwright.config.ts`. The two cannot share one
 * constant — one is read by Wrangler and the other by Node — but they have to
 * be the same path, or the tests would read a different database from the one
 * the server writes to.
 */
const PERSIST = '.wrangler/e2e';

/** The database, as it is called in `wrangler.jsonc`. */
const DATABASE = 'get-ask';

/**
 * Run a SQL command against the database the test server uses.
 *
 * This runs the same Wrangler CLI the reader runs by hand, so there is no
 * second way of reaching the database that could drift from the first one.
 * `--json` makes the answer a JSON document instead of a table, which is the
 * one thing this helper needs from it.
 */
export async function query(sql: string): Promise<Record<string, unknown>[]> {
	const { stdout } = await exec(
		'npm',
		[
			'exec',
			'--',
			'wrangler',
			'd1',
			'execute',
			DATABASE,
			'--local',
			'--persist-to',
			PERSIST,
			'--json',
			'--command',
			sql
		],
		{ cwd: ROOT, maxBuffer: 10_000_000 }
	);

	// Wrangler answers with one entry per statement, each with its own rows.
	const answered = JSON.parse(stdout) as { results?: Record<string, unknown>[] }[];

	return answered.flatMap((entry) => entry.results ?? []);
}

/**
 * Clear the tables the waitlist writes to.
 *
 * The tests share one database, so each test starts with an empty one. The
 * announcements are left alone: they are seeded, and no test changes them.
 *
 * `request_log` is the table that matters most. It counts the attempts made
 * from one address, and every request in a test run comes from the same
 * address — so without this, the sixth test of a run would be turned away by
 * the rate limit because of the five before it.
 */
export async function resetWaitlist(): Promise<void> {
	await query(
		'DELETE FROM waitlist_signups; DELETE FROM request_log; DELETE FROM email_outbox; DELETE FROM audit_log;'
	);
}

/**
 * The email that was written for an address.
 *
 * There is no mail provider yet, so the confirmation email is a row in the
 * outbox table. The test reads the row the way a reader reads the email in
 * their inbox.
 */
export async function outboxFor(
	recipient: string
): Promise<{ subject: string; body: string } | null> {
	/*
	 * The address comes from the test, not from a visitor, so it is safe to
	 * put into the SQL. The CLI has no way of binding a parameter, which is
	 * the one thing a real query would want.
	 */
	const rows = await query(
		`SELECT subject, body FROM email_outbox WHERE recipient = '${recipient}' ORDER BY id DESC LIMIT 1`
	);

	const row = rows[0];

	return row ? { subject: String(row.subject), body: String(row.body) } : null;
}
