/**
 * Escape the five characters that XML cares about.
 *
 * The sitemap and the feed are XML documents, and XML has no idea what an
 * ampersand is: a title with `&` in it (or a `<` in a code sample) makes the
 * whole document invalid, and every feed reader rejects it.
 *
 * `&` has to be replaced first — otherwise the ampersands we add for the
 * other characters would be escaped a second time.
 */
const entities: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&apos;'
};

export function escapeXml(value: string): string {
	return value.replace(/[&<>"']/g, (character) => entities[character]);
}
