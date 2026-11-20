import { fail } from '@sveltejs/kit';
import { getPosts } from '#lib/content/posts.js';
import { getAnnouncements } from '#lib/server/announcements.js';
import { signUp } from '#lib/server/waitlist.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * The page's data.
 *
 * The announcements come from the database and the blog teasers come from
 * the content layer, but both are loaded on the server: the page is a form
 * page, and the server is already there.
 *
 * The announcements are read on every request, so publishing one does not
 * need a rebuild of the site.
 */
export const load: PageServerLoad = async () => {
	return {
		// Newest first. The page shows the first one in full.
		announcements: await getAnnouncements(),
		// Only the newest few posts — the blog has its own page.
		posts: getPosts().slice(0, 3)
	};
};

/**
 * The waitlist form.
 *
 * A SvelteKit action is a function that runs on the server when a form posts.
 * The form on this page posts back to this route, and `default` is the action
 * that runs when the form does not name one.
 */
export const actions: Actions = {
	default: async ({ request, getClientAddress, url }) => {
		const data = await request.formData();

		/*
		 * The honeypot.
		 *
		 * The form has a second field that people cannot see. Bots fill in
		 * every field they find, so a filled-in honeypot means a bot filled
		 * it in. We store nothing and answer as if it worked: telling a bot
		 * it was caught only teaches it to try something else next time.
		 */
		if (String(data.get('botdetect') ?? '') !== '') {
			return { success: true };
		}

		const email = String(data.get('email') ?? '');

		// A checkbox is only posted when it is ticked, so this is the answer.
		const consent = data.get('consent') === 'yes';

		// The IP address the request came from. The module hashes it.
		const clientAddress = getClientAddress();

		const result = await signUp({
			email,
			clientAddress,
			consent,
			// The confirmation link points at the origin the request came in on.
			origin: url.origin
		});

		if (!result.ok) {
			if (result.reason === 'invalid') {
				return fail(400, {
					emailError: 'That does not look like an email address.',
					email
				});
			}

			if (result.reason === 'no_consent') {
				return fail(400, {
					consentError: 'Please agree to the terms and the privacy policy.',
					email
				});
			}

			return fail(429, {
				error: 'Too many signups from your network. Try again later.',
				email
			});
		}

		if (result.status === 'confirmed') {
			return { success: true, alreadyConfirmed: true };
		}

		return { success: true };
	}
};
