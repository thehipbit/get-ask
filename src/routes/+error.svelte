<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';

	const title = $derived(page.status === 404 ? 'Page not found' : 'Something went wrong');
</script>

<!-- A 404 has no address of its own, so it does not claim a canonical URL. -->
<Seo {title} canonical={false} />

<div class="mx-auto max-w-2xl">
	<p class="text-sm font-semibold text-brand-700">{page.status}</p>

	<h1 class="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>

	{#if page.status === 404}
		<p class="mt-4 text-lg text-muted-foreground">
			That page does not exist. It may have moved, or the link that brought you here may be out of
			date.
		</p>

		<p class="mt-6">
			<a href={resolve('/')} class="font-medium text-primary hover:underline"
				>← Back to the home page</a
			>
		</p>
	{:else}
		<p class="mt-4 text-lg text-muted-foreground">
			Something went wrong on our side. The error has been logged; please try again.
		</p>

		<p class="mt-6">
			<a href={resolve('/')} class="font-medium text-primary hover:underline"
				>← Back to the home page</a
			>
		</p>
	{/if}
</div>
