/**
 * Facts about the site that more than one file needs.
 *
 * The name, the description and the address are used by the head tags, the
 * sitemap and the feed. Keeping them here means the three cannot drift apart.
 *
 * The copy is placeholder. Replace it with the real words when they are
 * written — nothing else has to change.
 */
export const site = {
	/** The short name, used in the wordmark and at the end of a page title. */
	name: 'ASK',

	/** The full name, used as the title of the home page. */
	title: 'ASK — the Accessible Survey Kit',

	/** The one-sentence description, used when a page does not provide its own. */
	description:
		'ASK is a survey kit that is accessible by default. WCAG 2.2 AA, keyboard first, and readable out loud.',

	/**
	 * The address the site lives at.
	 *
	 * Every canonical URL, the sitemap and the feed are built from this, so it
	 * has to be the real address — with the scheme, and without a trailing
	 * slash on a path.
	 *
	 * Chapter 17 puts the site on Cloudflare Workers, and the address is the
	 * one the deploy prints. The address here is a placeholder: the address
	 * belongs to the account that deployed it.
	 */
	url: 'https://get-ask.example.workers.dev',

	/** The language of the site, in the format Open Graph expects. */
	locale: 'en_GB'
} as const;

/** The same language, in the format a feed expects: `en-gb`. */
export const siteLanguage = site.locale.replace('_', '-').toLowerCase();
