import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { DATABASE, PERSIST } from './paths.js';

const exec = promisify(execFile);

/**
 * The project root.
 *
 * The tests can be run from anywhere, so the paths to the project are worked
 * out from the file rather than from the working directory.
 */
const ROOT = path.resolve(import.meta.dirname, '..');

/**
 * The Wrangler CLI, as a file.
 *
 * `npm exec -- wrangler` works, but it costs an npm resolution on every call
 * and it cannot be spawned on Windows without a shell — `npm` is `npm.cmd`
 * there. The CLI is a Node script, so it is run with the Node that is
 * already running the tests.
 *
 * It is resolved by path and not with an import, because Wrangler's `exports`
 * map does not expose `./bin/wrangler.js`.
 */
const WRANGLER = path.resolve(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

/** The tables the waitlist writes to. */
export type WaitlistTable = 'waitlist_signups' | 'request_log' | 'email_outbox' | 'audit_log';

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
		process.execPath,
		[
			WRANGLER,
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
 * How many rows a table has.
 *
 * Most of the assertions in the suite are "nothing was written", and this
 * says that in one word instead of a SQL string in every test.
 */
export async function countRows(table: WaitlistTable): Promise<number> {
	const [row] = await query(`SELECT count(*) AS n FROM ${table}`);

	return Number(row?.n ?? 0);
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
 *
 * Nothing is cleared after a test, only before it. A run that failed leaves
 * the rows behind on purpose, so they can be looked at.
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
	 * The CLI has no way of binding a parameter, so the value is escaped
	 * here. It comes from the test and not from a visitor, so it is not a
	 * risk — but a helper that cannot be tricked is a helper that does not
	 * have to be trusted.
	 */
	const safe = recipient.replaceAll("'", "''");

	const rows = await query(
		`SELECT subject, body FROM email_outbox WHERE recipient = '${safe}' ORDER BY id DESC LIMIT 1`
	);

	const row = rows[0];

	return row ? { subject: String(row.subject), body: String(row.body) } : null;
}
