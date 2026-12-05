/**
 * What runs on the files you are about to commit.
 *
 * The keys are glob patterns and the values are the commands to run. Every
 * command gets the list of matching staged files as its arguments.
 *
 * The order matters. Prettier and ESLint both edit the same files, and
 * lint-staged runs the patterns below at the same time — two tools writing one
 * file is a race. An array runs its commands one after another, so ESLint sees
 * the code Prettier has just formatted, in the same order `npm run lint` uses.
 *
 * `package-lock.json` is not a problem: Prettier honours `.prettierignore`,
 * even for a file it is handed by name.
 */
export default {
	'*.{js,mjs,ts,svelte}': ['prettier --write', 'eslint --fix'],
	'*.{css,json,yml,yaml}': 'prettier --write',
	'*.md': ['prettier --write', 'markdownlint']
};
