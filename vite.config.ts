import { mdsvex } from 'mdsvex';
import rehypeSlug from 'rehype-slug';
import { enhancedImages } from '@sveltejs/enhanced-img';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	/*
	 * The Cloudflare adapter resolves the server environment the way workerd
	 * does, and Vite then finds the shared helpers when the first request
	 * needs them. That request fails while the helpers are being bundled,
	 * and the dev server reloads the page to recover.
	 *
	 * Naming the two packages here has Vite bundle them when the dev server
	 * starts, so the first request is an ordinary one.
	 */
	environments: {
		ssr: {
			optimizeDeps: {
				include: ['clsx', 'tailwind-merge']
			}
		}
	},
	plugins: [
		enhancedImages(),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
				// `await` at the top level of a component, and inside `$derived`.
				// The blog post page uses it to load the compiled Markdown of the
				// post it is showing, which is a chunk of its own.
				experimental: {
					async: true
				}
			},
			// mdsvex still generates `context="module"`, which Svelte 5 deprecates in
			// favour of `module`. The warning comes from the Markdown files, not from
			// code we wrote, and there is nothing we can fix in this project.
			onwarn(warning, handler) {
				if (warning.code === 'script_context_deprecated') return;
				handler(warning);
			},
			adapter: adapter(),
			preprocess: [
				mdsvex({
					extensions: ['.svx', '.md'],
					// Give every heading an `id`, so a reader can link to a section.
					rehypePlugins: [rehypeSlug]
				})
			],
			extensions: ['.svelte', '.svx', '.md']
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'client',
					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: 'chromium', headless: true }]
					},
					include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					exclude: ['src/lib/server/**']
				}
			},

			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
