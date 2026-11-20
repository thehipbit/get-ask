/**
 * Split a block of plain text into paragraphs.
 *
 * Blank lines separate paragraphs; a single line break is just a line break
 * inside a paragraph. The announcement bodies come out of the database as
 * plain text, so this is the only formatting they get.
 */
export function toParagraphs(text: string): string[] {
	return text
		.split(/\n\s*\n/)
		.map((paragraph) => paragraph.trim())
		.filter((paragraph) => paragraph !== '');
}
