import { fail } from '@sveltejs/kit';
import { confirmWithToken } from '#lib/server/waitlist.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * The confirmation page.
 *
 * The link in the email brings somebody here. The page does not confirm
 * anything on its own: it shows a button, and the button posts the token
 * back to this route.
 *
 * That is deliberate. Mail providers and security software open links to
 * check whether they are dangerous, and a page that confirmed the address on
 * a GET would confirm it for them — without the person ever clicking. Only a
 * POST, which only a person pressing a button does, confirms.
 */
export const load: PageServerLoad = async ({ url }) => {
	// The token travels in the query string, because that is what a link in an
	// email can carry.
	const token = url.searchParams.get('token') ?? '';

	return { token };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const token = String(data.get('token') ?? '');

		const result = await confirmWithToken(token);

		if (!result.ok) {
			if (result.reason === 'missing') {
				return fail(400, { error: 'This link is missing its token.', token });
			}

			if (result.reason === 'expired') {
				return fail(410, {
					error: 'This link has expired. Sign up again and we will send a new one.',
					token
				});
			}

			return fail(404, { error: 'This link is not valid any more.', token });
		}

		return { confirmed: true, alreadyConfirmed: result.alreadyConfirmed };
	}
};
