<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import WaitlistForm from '#lib/components/WaitlistForm.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<Seo
	title="Up to Date"
	description="The latest news about ASK, the accessible survey kit."
	path="/up-to-date"
/>

<h1>Up to Date</h1>

<p class="mt-4 text-muted-foreground">
	Join the waitlist and we will email you to confirm your address, and once more when ASK is ready
	to try. No newsletters, no drip campaigns, and your address is never sold or shared.
</p>

<WaitlistForm {form} />
