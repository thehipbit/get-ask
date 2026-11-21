/**
 * How much JavaScript does a route cost a reader?
 *
 * A route in a built SvelteKit site is a "node" file in
 * `.svelte-kit/output/client/_app/immutable/nodes/`. It imports other chunks,
 * and those import more. This script walks that graph and adds the sizes up.
 *
 * It reports two numbers, because they answer different questions:
 *
 *   eager   what the browser downloads to render the route
 *   on demand what it downloads later, when the reader goes somewhere else
 *
 * A dynamic `import()` — the thing `import.meta.glob` without `eager: true`
 * produces — is a chunk the browser only fetches when it is needed, so it is
 * counted separately.
 *
 * Usage:
 *
 *   node scripts/bundle-size.mjs            # every route
 *   node scripts/bundle-size.mjs /blog      # one route
 */

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const CLIENT = '.svelte-kit/output/client/_app/immutable';
const ENTRY = `${CLIENT}/entry`;

/** The `app.*.js` entry file, which is where the route table lives. */
function findEntry() {
	const file = readdirSync(ENTRY).find((name) => name.startsWith('app.') && name.endsWith('.js'));

	if (!file) {
		throw new Error(`No entry file in ${ENTRY}. Run \`npm run build\` first.`);
	}

	return `${ENTRY}/${file}`;
}

/** The static imports of a file: `import ... from "..."`. */
function staticImports(file) {
	const code = readFileSync(file, 'utf8');
	const found = [];

	for (const match of code.matchAll(/from\s*["']([^"']+)["']/g)) {
		found.push(match[1]);
	}

	return found;
}

/** The dynamic imports of a file: `import("...")`. */
function dynamicImports(file) {
	const code = readFileSync(file, 'utf8');
	const found = [];

	// Vite writes these with backticks, so both spellings have to match.
	for (const match of code.matchAll(/import\(\s*["'`]([^"'`]+)["'`]\s*\)/g)) {
		found.push(match[1]);
	}

	return found;
}

/**
 * Every file a reader downloads for `file`, and every file they might later.
 *
 * The eager set is closed over static imports. The on-demand set is closed
 * over dynamic imports, minus anything already in the eager set — a chunk the
 * reader has already downloaded does not count twice.
 */
function walk(file) {
	const eager = new Set();
	const onDemand = new Set();

	const visit = (target, into) => {
		if (eager.has(target) || into.has(target)) return;

		into.add(target);

		for (const specifier of staticImports(target)) {
			const dependency = resolve(dirname(target), specifier);

			if (existsSync(dependency)) visit(dependency, into);
		}
	};

	visit(file, eager);

	// Now the chunks the browser only fetches when it needs them.
	for (const loaded of [...eager]) {
		for (const specifier of dynamicImports(loaded)) {
			const dependency = resolve(dirname(loaded), specifier);

			if (!existsSync(dependency)) continue;

			visit(dependency, onDemand);

			// Anything the eager set already had is already on the reader's disk.
			for (const shared of [...onDemand]) {
				if (eager.has(shared)) onDemand.delete(shared);
			}
		}
	}

	return { eager, onDemand };
}

/** The routes, and the node file each one loads. */
function routes() {
	const code = readFileSync(findEntry(), 'utf8');

	const nodes = [...code.matchAll(/import\(`\.\.\/nodes\/([^`]+)`\)/g)].map((match) => match[1]);

	const dictionary = code.slice(code.indexOf('i={'), code.indexOf('},a='));
	const table = Object.fromEntries(
		[...dictionary.matchAll(/"([^"]+)":\[(-?\d+)/g)].map((match) => [match[1], Number(match[2])])
	);

	return Object.entries(table).map(([route, id]) => ({
		route,
		// A negative id is the ones' complement of the node index, and it means
		// the route has a server load. See `parse.js` in the SvelteKit client.
		file: `${CLIENT}/nodes/${nodes[id < 0 ? ~id : id]}`
	}));
}

function kib(bytes) {
	return `${(bytes / 1024).toFixed(1)} KiB`;
}

const wanted = process.argv[2];
const found = routes().filter(({ route }) => !wanted || route === wanted);

if (found.length === 0) {
	console.error(`No route called "${wanted}".`);
	process.exit(1);
}

console.log('route              node       eager      on demand');
console.log('------------------ ---------- ---------- ----------');

for (const { route, file } of found) {
	const { eager, onDemand } = walk(file);

	const eagerBytes = [...eager].reduce((total, f) => total + statSync(f).size, 0);
	const onDemandBytes = [...onDemand].reduce((total, f) => total + statSync(f).size, 0);
	const nodeBytes = statSync(file).size;

	console.log(
		route.padEnd(18) +
			kib(nodeBytes).padStart(10) +
			kib(eagerBytes).padStart(11) +
			kib(onDemandBytes).padStart(11)
	);
}
