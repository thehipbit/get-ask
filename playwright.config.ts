import { defineConfig, devices } from '@playwright/test';
import { BASE_URL, DATABASE, PERSIST, PORT } from './e2e/paths.js';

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

	/*
	 * `list` for the terminal, and `html` so that `npm run test:e2e:report`
	 * has something to open — a local run used to write no report at all.
	 * `github` adds the annotations to the pull request on CI.
	 */
	reporter: process.env.CI
		? [['github'], ['list'], ['html', { open: 'never' }]]
		: [['list'], ['html', { open: 'never' }]],

	use: {
		baseURL: BASE_URL,
		/*
		 * Record every test, and keep the recording only when the test fails.
		 * `on-first-retry` recorded nothing on a local run, because a local
		 * run has no retries — and a failed local run is exactly when the
		 * recording is worth having.
		 */
		trace: 'retain-on-failure'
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
	 *
	 * The port and the state directory come from `e2e/paths.ts`, the same
	 * place the tests read the database from.
	 *
	 * The `--env-file` is `.env.test`: the salt the Worker reads is a secret,
	 * and the suite needs one. The value in that file is not a secret — the
	 * database it protects is a file the suite throws away.
	 */
	webServer: {
		command: [
			'npm run build',
			`npm exec -- wrangler d1 migrations apply ${DATABASE} --local --persist-to ${PERSIST}`,
			`npm exec -- wrangler d1 execute ${DATABASE} --local --persist-to ${PERSIST} --file=scripts/seed.sql`,
			`npm exec -- wrangler dev .svelte-kit/cloudflare/_worker.js --port ${PORT} --persist-to ${PERSIST} --env-file .env.test`
		].join(' && '),
		url: BASE_URL,
		/*
		 * Show what the four commands print. Playwright ignores a server's
		 * stdout by default, so a build that failed looked like a server that
		 * never came up.
		 */
		stdout: 'pipe',
		/*
		 * The budget covers the build, the migrations, the seed and the
		 * server starting up. A cold machine needs all of it.
		 */
		timeout: 240_000,
		/*
		 * Never reuse a server that happens to be on the port. The suite has
		 * to run against the build it just made and the database it just
		 * migrated; a server somebody left running may be an older build
		 * writing to a different state directory, and the tests would read
		 * one database while the app writes to another. With this off,
		 * Playwright stops at once and says the port is taken, which is a
		 * far better failure than a confusing one an hour later.
		 */
		reuseExistingServer: false
	}
});
