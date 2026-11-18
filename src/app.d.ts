// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}

	/**
	 * `aria-description` is part of ARIA 1.3, and the list of ARIA attributes
	 * in Svelte's types predates it. The attribute is still the right one for
	 * the honeypot field on the waitlist form, so we add it here.
	 */
	namespace svelteHTML {
		// The type parameter is part of Svelte's own interface, so it has to
		// be here even though this addition does not use it.
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		interface HTMLAttributes<T> {
			'aria-description'?: string | undefined | null;
		}
	}
}

export {};
