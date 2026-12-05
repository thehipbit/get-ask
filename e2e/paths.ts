/**
 * Where the end-to-end suite keeps its state, and which database it talks to.
 *
 * `playwright.config.ts` reads these to build the server command, and
 * `e2e/database.ts` reads them to query the same database. Wrangler only ever
 * receives the values on the command line, so nothing stops the two from
 * sharing one definition — and if they ever drift, the tests read a different
 * database from the one the server writes to, which is a very confusing
 * failure to look at.
 */

/**
 * The port the test server runs on.
 *
 * Not 4173: `npm run preview` uses that one, and a developer who has the
 * preview open should not have their own server taken away by a test run.
 * `E2E_PORT` overrides it for a machine where 4174 is taken.
 */
export const PORT = Number(process.env.E2E_PORT ?? 4174);

/**
 * The local state directory the test server uses.
 *
 * Wrangler keeps the local database under `.wrangler/state`. A second
 * directory gives the tests a database of their own, so a test run never
 * touches the signups in the developer's own database.
 */
export const PERSIST = process.env.E2E_PERSIST ?? '.wrangler/e2e';

/** The database, as it is called in `wrangler.jsonc`. */
export const DATABASE = 'get-ask';
