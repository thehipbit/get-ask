/** @type {import("prettier").Config} */
const config = {
	useTabs: true,
	singleQuote: true,
	trailingComma: 'none',
	printWidth: 100,
	plugins: ['prettier-plugin-svelte', 'prettier-plugin-tailwindcss'],
	overrides: [
		{ files: '*.svelte', options: { parser: 'svelte' } },
		// Leave code samples in Markdown exactly as written: they are teaching material,
		// and reformatting them would change the code a reader is supposed to type.
		{ files: '*.md', options: { embeddedLanguageFormatting: 'off' } }
	],
	tailwindStylesheet: './src/routes/layout.css'
};

export default config;
