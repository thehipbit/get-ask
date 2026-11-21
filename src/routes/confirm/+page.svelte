<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<!--
	A confirmation page has nothing to offer a search engine, and the token in
	the address should not be indexed either.
-->
<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<Seo
	title="Confirm your address"
	description="Confirm the email address you used to join the ASK waitlist."
	path="/confirm"
/>

<article class="mx-auto max-w-3xl">
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Confirm your address</h1>

	{#if form?.confirmed}
		<p role="status" class="mt-4 text-lg text-muted-foreground">
			{#if form.alreadyConfirmed}
				That address was already confirmed — nothing else to do. We will email you once when ASK is
				ready to try.
			{:else}
				Your address is confirmed. You are on the ASK waitlist, and we will email you once when ASK
				is ready to try.
			{/if}
		</p>
	{:else if form?.error}
		<p role="alert" class="mt-4 text-lg text-destructive">
			{form.error}
		</p>

		<p class="mt-4 text-muted-foreground">
			<a href={resolve('/up-to-date')} class="text-primary underline">Join the waitlist</a> to get a new
			link.
		</p>
	{:else if data.token === ''}
		<p role="alert" class="mt-4 text-lg text-destructive">
			This link is missing its token. Open the link from the email again.
		</p>
	{:else}
		<p class="mt-4 text-lg text-muted-foreground">
			You asked to join the ASK waitlist with this address. Press the button to confirm it.
		</p>

		<form method="POST" use:enhance class="mt-8">
			<input type="hidden" name="token" value={data.token} />

			<Button type="submit" size="lg">Confirm my address</Button>
		</form>

		<p class="mt-4 text-sm text-muted-foreground">
			If you did not ask to join the waitlist, close this page. Nothing happens until you press the
			button.
		</p>
	{/if}
</article>
