import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/**
 * The statement a caller gets from `db().prepare(...)`.
 *
 * It is the slice of the real D1 `Statement` that this app uses, wrapped around
 * `node:sqlite`, which speaks the same SQL dialect — the migrations use
 * `strftime`, `CHECK` constraints and `ON CONFLICT`, and SQLite has all three.
 *
 * `bind` sets the parameters for the statement; until it is called the
 * statement runs with none, exactly like the real thing.
 */
export type TestStatement = {
	bind: (...args: SQLInputValue[]) => TestStatement;
	run: () => Promise<{ success: true; meta: { changes: number; last_row_id: number } }>;
	first: <T = Record<string, unknown>>() => Promise<T | null>;
	all: <T = Record<string, unknown>>() => Promise<{ results: T[] }>;
};

/**
 * The database the tests see. The shape the app's `db()` returns, minus the
 * Cloudflare binding it reaches through.
 */
export type TestDatabase = {
	prepare: (sql: string) => TestStatement;
};

/**
 * Open a fresh in-memory SQLite database and apply every migration.
 *
 * The migrations are read through Vite's `import.meta.glob`, with `?raw`, so
 * the test applies exactly the SQL that shipped in `migrations/` — a migration
 * that is missing, or one that does not parse, fails here instead of silently
 * producing a database with the wrong shape.
 */
export function createTestDatabase(): TestDatabase {
	const sqlite = new DatabaseSync(':memory:');

	const migrations = import.meta.glob('/migrations/*.sql', {
		eager: true,
		query: '?raw',
		import: 'default'
	}) as Record<string, string>;

	for (const path of Object.keys(migrations).sort()) {
		sqlite.exec(migrations[path]);
	}

	return {
		prepare(sql: string) {
			const statement = sqlite.prepare(sql);
			let bound: SQLInputValue[] = [];

			const run = async (): Promise<{
				success: true;
				meta: { changes: number; last_row_id: number };
			}> => {
				const result = statement.run(...bound);
				return {
					success: true,
					meta: {
						changes: Number(result.changes),
						last_row_id: Number(result.lastInsertRowid)
					}
				};
			};
			const first = async <T = Record<string, unknown>>() => {
				const row = statement.get(...bound) as T | undefined;
				return row ?? null;
			};
			const all = async <T = Record<string, unknown>>() => ({
				results: statement.all(...bound) as T[]
			});

			const handle: TestStatement = {
				bind: (...args: SQLInputValue[]) => {
					bound = args;
					return handle;
				},
				run,
				first,
				all
			};

			return handle;
		}
	};
}

let instance: TestDatabase | null = null;

/** The one database every test in the suite shares, reset between tests. */
export function testDatabase(): TestDatabase {
	instance ??= createTestDatabase();
	return instance;
}

/** Open a fresh database. Used between tests, so each test starts clean. */
export function resetTestDatabase(): void {
	instance = createTestDatabase();
}
