import { describe, expect, it } from 'vitest';
import { formatDate, toRfc822 } from './date';

describe('formatDate', () => {
	it('writes the date the way a reader expects', () => {
		expect(formatDate(new Date(2026, 0, 15))).toBe('15 January 2026');
	});

	it('is not affected by the time of day', () => {
		expect(formatDate(new Date(2026, 11, 31, 23, 59))).toBe('31 December 2026');
	});
});

describe('toRfc822', () => {
	it('writes the date the way a feed expects it', () => {
		expect(toRfc822(new Date('2026-01-15T00:00:00Z'))).toBe('Thu, 15 Jan 2026 00:00:00 GMT');
	});

	it('always writes the date in UTC', () => {
		expect(toRfc822(new Date('2026-06-30T23:30:00Z'))).toBe('Tue, 30 Jun 2026 23:30:00 GMT');
	});
});
