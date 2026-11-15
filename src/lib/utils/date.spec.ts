import { describe, expect, it } from 'vitest';
import { formatDate } from './date';

describe('formatDate', () => {
	it('writes the date the way a reader expects', () => {
		expect(formatDate(new Date(2026, 0, 15))).toBe('15 January 2026');
	});

	it('is not affected by the time of day', () => {
		expect(formatDate(new Date(2026, 11, 31, 23, 59))).toBe('31 December 2026');
	});
});
