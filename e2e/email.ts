/**
 * The confirmation link, read out of an email.
 *
 * The link is the only thing that can confirm an address, and it exists in
 * exactly one place: the email. The database keeps a hash of the token, not
 * the token, so the link has to come from the email — the same way it reaches
 * a reader.
 */
export function linkFrom(body: string): string {
	const link = body.match(/https?:\/\/\S+/)?.[0];

	if (!link) {
		throw new Error('The email has no link in it.');
	}

	return link;
}
