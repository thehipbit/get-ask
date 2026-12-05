/**
 * The confirmation link, and nothing else that happens to be a URL.
 *
 * The email is going to grow more links — a footer, an unsubscribe address —
 * and a link that matches the first URL in the body would then follow the
 * wrong one. The confirmation link is the one with the token in it.
 */
const CONFIRM_LINK = /https?:\/\/\S*\/confirm\?token=\S+/;

/**
 * The confirmation link, read out of an email.
 *
 * The link is the only thing that can confirm an address, and it exists in
 * exactly one place: the email. The database keeps a hash of the token, not
 * the token, so the link has to come from the email — the same way it reaches
 * a reader.
 */
export function linkFrom(body: string): string {
	const link = body.match(CONFIRM_LINK)?.[0];

	if (!link) {
		throw new Error('The email has no confirmation link in it.');
	}

	return link;
}
