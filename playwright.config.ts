import { defineConfig, devices } from '@playwright/test';

/**
 * The port the test server runs on.
 *
 * Not 4173: `npm run preview` uses that one, and a developer who has the
 * preview open should not have their own server taken away by a test run.
 */
const PORT = 4174;

/**
 * The local state directory the test server uses.
 *
 * Wrangler keeps the local database under `.wrangler/state`. A second
 * directory gives the tests a database of their own, so a test run never
 * touches the signups in the developer's own database.
 */
const PERSIST = '.wrangler/e2e';

export default defineConfig({
	testDir: 'e2e',

	/*
	 * The suite shares one database, so the tests run one after another.
	 * In parallel, one test could clear the tables while another test is
	 * halfway through a signup.
	 */
	workers: 1,
	fullyParallel: false,

	// A test that only fails on CI is a test that has not been run enough.
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,

	reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',

	use: {
		baseURL: `http://localhost:${PORT}`,
		// Keep what a failed test did, so the failure can be watched step by
		// step instead of guessed at from the error message.
		trace: 'on-first-retry'
	},

	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

	/**
	 * The server the tests run against.
	 *
	 * Four commands, in this order:
	 *
	 * 1. build the app, so the tests run the same artifact that goes to
	 *    Cloudflare;
	 * 2. apply the migrations to the test database;
	 * 3. seed it, so the "Up to Date" page has an announcement on it;
	 * 4. serve the build with Wrangler, on its own port and with its own
	 *    state directory.
	 */
	webServer: {
		command: [
			'npm run build',
			`npm exec -- wrangler d1 migrations apply get-ask --local --persist-to ${PERSIST}`,
			`npm exec -- wrangler d1 execute get-ask --local --persist-to ${PERSIST} --file=scripts/seed.sql`,
			`npm exec -- wrangler dev .svelte-kit/cloudflare/_worker.js --port ${PORT} --persist-to ${PERSIST}`
		].join(' && '),
		url: `http://localhost:${PORT}`,
		timeout: 120_000,
		reuseExistingServer: !process.env.CI
	}
});
