/**
 * Format a date the way a reader expects to see it.
 *
 * `en-GB` gives "15 January 2026" — day first, month as a word. A fixed
 * locale keeps the output the same on every machine, which matters because
 * the build output is compared against the committed files.
 */
const formatter = new Intl.DateTimeFormat('en-GB', {
	year: 'numeric',
	month: 'long',
	day: 'numeric'
});

export function formatDate(date: Date): string {
	return formatter.format(date);
}
