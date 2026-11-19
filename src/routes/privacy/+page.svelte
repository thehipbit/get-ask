<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
</script>

<Seo
	title="Privacy"
	description="What ASK collects, why, and how long it keeps it."
	path="/privacy"
/>

<article class="mx-auto max-w-3xl">
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Privacy</h1>

	<p class="mt-4 text-lg text-muted-foreground">
		Placeholder policy. The words below are an outline, not legal advice, and they get replaced
		before the site goes live.
	</p>

	<section aria-labelledby="collect-heading" class="mt-10">
		<h2 id="collect-heading" class="text-2xl font-semibold tracking-tight">What we collect</h2>

		<p class="mt-4">
			If you join the waitlist, we store the email address you give us, the dates you joined, agreed
			and confirmed, and two hashes: one of the IP address the request came from, used to rate limit
			signups, and one of the confirmation link, so we can check it later. That is all. We do not
			set tracking cookies, and we do not run analytics.
		</p>
	</section>

	<section aria-labelledby="why-heading" class="mt-10">
		<h2 id="why-heading" class="text-2xl font-semibold tracking-tight">Why we collect it</h2>

		<p class="mt-4">
			So we can tell you when ASK is ready. We send one email to confirm the address, one when the
			kit is available, and nothing else. Every email after the confirmation has a link to
			unsubscribe.
		</p>

		<p class="mt-4">
			The confirmation email is the only email we send before you confirm. If you never press the
			button on that page, we keep the address until the waitlist closes or you ask us to delete it,
			and we never use it — we do not send anything else, and we do not pass it on.
		</p>
	</section>

	<section aria-labelledby="keep-heading" class="mt-10">
		<h2 id="keep-heading" class="text-2xl font-semibold tracking-tight">How long we keep it</h2>

		<p class="mt-4">
			Until you ask us to delete it, or until the waitlist closes and the list is destroyed. Write
			to us and we will remove your address and confirm when it is done.
		</p>
	</section>

	<section aria-labelledby="contact-heading" class="mt-10">
		<h2 id="contact-heading" class="text-2xl font-semibold tracking-tight">Questions</h2>

		<p class="mt-4">Placeholder contact details. The real address goes here.</p>
	</section>
</article>
