import { describe, expect, it } from 'vitest';
import { toParagraphs } from './text';

describe('toParagraphs', () => {
	it('keeps a single paragraph as one paragraph', () => {
		expect(toParagraphs('One sentence.')).toEqual(['One sentence.']);
	});

	it('splits on blank lines', () => {
		expect(toParagraphs('First.\n\nSecond.')).toEqual(['First.', 'Second.']);
	});

	it('keeps a single line break inside a paragraph', () => {
		expect(toParagraphs('First line\nsecond line')).toEqual(['First line\nsecond line']);
	});

	it('drops empty paragraphs', () => {
		expect(toParagraphs('First.\n\n\n\nSecond.')).toEqual(['First.', 'Second.']);
	});

	it('returns nothing for empty text', () => {
		expect(toParagraphs('')).toEqual([]);
	});
});
