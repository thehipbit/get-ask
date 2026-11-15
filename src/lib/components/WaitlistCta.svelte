<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
</script>

<section class="rounded-xl bg-muted px-6 py-12 text-center sm:px-12">
	<h2 class="text-2xl font-semibold tracking-tight sm:text-3xl">Get ASK when it is ready</h2>

	<p class="mx-auto mt-4 max-w-xl text-muted-foreground">
		We are building in the open and shipping in small pieces. Join the waitlist and we will tell you
		the moment early access opens — no newsletters, no drip campaigns.
	</p>

	<div class="mt-8">
		<Button size="lg" href={resolve('/up-to-date')}>Join the waitlist</Button>
	</div>
</section>
