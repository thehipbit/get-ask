import { test as base, expect } from '@playwright/test';
import { resetWaitlist } from './database.js';

/**
 * The test object every spec in this folder imports.
 *
 * The only difference from Playwright's own `test` is the fixture that clears
 * the database before each test. It is an automatic fixture, so a test never
 * has to remember to call it — and the tests stay independent of each other,
 * which is what makes them safe to run in any order.
 */
export const test = base.extend<{ emptyDatabase: void }>({
	emptyDatabase: [
		// eslint-disable-next-line no-empty-pattern -- this fixture depends on no other fixture
		async ({}, use) => {
			await resetWaitlist();
			await use();
		},
		{ auto: true }
	]
});

export { expect };
