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

/**
 * Write a date the way an RSS feed expects it.
 *
 * RSS uses RFC 822: `Mon, 15 Jan 2026 00:00:00 GMT`. The day and month names
 * are fixed words in that format, so they are written out here rather than
 * taken from the locale — a feed reader in any language expects the English
 * abbreviations.
 *
 * The date is written in UTC. A post's date is midnight UTC (that is what
 * `2026-01-15` means when it is parsed), so UTC is also what a reader sees.
 */
const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toRfc822(date: Date): string {
	const day = days[date.getUTCDay()];
	const month = months[date.getUTCMonth()];
	const year = date.getUTCFullYear();
	const dayOfMonth = String(date.getUTCDate()).padStart(2, '0');
	const hours = String(date.getUTCHours()).padStart(2, '0');
	const minutes = String(date.getUTCMinutes()).padStart(2, '0');
	const seconds = String(date.getUTCSeconds()).padStart(2, '0');

	return `${day}, ${dayOfMonth} ${month} ${year} ${hours}:${minutes}:${seconds} GMT`;
}
