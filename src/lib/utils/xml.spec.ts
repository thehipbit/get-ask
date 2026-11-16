import { describe, expect, it } from 'vitest';
import { escapeXml } from './xml';

describe('escapeXml', () => {
	it('leaves ordinary text alone', () => {
		expect(escapeXml('Building in the open')).toBe('Building in the open');
	});

	it('escapes the characters XML cares about', () => {
		expect(escapeXml('Tom & Jerry')).toBe('Tom &amp; Jerry');
		expect(escapeXml('<label>')).toBe('&lt;label&gt;');
		expect(escapeXml('say "hello"')).toBe('say &quot;hello&quot;');
	});

	it('escapes the ampersand only once', () => {
		expect(escapeXml('&lt;')).toBe('&amp;lt;');
	});
});
