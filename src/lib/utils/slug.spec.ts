import { describe, expect, it } from 'vitest';
import { slugify } from './slug';

describe('slugify', () => {
	it('lowercases and dashes words', () => {
		expect(slugify('Accessible Survey Kit')).toBe('accessible-survey-kit');
	});

	it('collapses punctuation and separators into single dashes', () => {
		expect(slugify('Hello,  World! -- again')).toBe('hello-world-again');
	});

	it('strips leading and trailing dashes', () => {
		expect(slugify('  Spaced Out  ')).toBe('spaced-out');
	});

	it('keeps digits', () => {
		expect(slugify('Ask 2.0 release notes')).toBe('ask-2-0-release-notes');
	});
});
