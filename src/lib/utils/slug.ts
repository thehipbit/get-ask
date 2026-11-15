/**
 * Turn a human title into a URL-safe slug.
 *
 * Used for blog post URLs, so the rules are deliberately boring:
 * lowercase, ASCII letters and digits only, single dashes between words.
 */
export function slugify(input: string): string {
	return input
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}
