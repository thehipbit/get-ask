/** @type {import("prettier").Config} */
const config = {
	useTabs: true,
	singleQuote: true,
	trailingComma: 'none',
	printWidth: 100,
	plugins: ['prettier-plugin-svelte', 'prettier-plugin-tailwindcss'],
	overrides: [
		{ files: '*.svelte', options: { parser: 'svelte' } },
		// Format the code samples in Markdown the way the repository is formatted,
		// so a sample cannot drift from the file it teaches. A sample whose exact
		// shape is the lesson — a snippet indented to show where it goes, a
		// trailing comma that says there is more below — is marked with
		// `<!-- prettier-ignore -->` and left exactly as it was written.
		{ files: '*.md', options: { embeddedLanguageFormatting: 'auto' } }
	],
	tailwindStylesheet: './src/routes/layout.css'
};

export default config;
