<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
</script>

<section class="mx-auto max-w-3xl py-8 text-center sm:py-16">
	<p class="mb-4 text-sm font-semibold tracking-wide text-primary uppercase">
		Under development — join the waitlist
	</p>

	<h1 class="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
		Surveys that work for everyone
	</h1>

	<p class="mx-auto mt-6 max-w-2xl text-lg text-pretty text-muted-foreground">
		ASK is a survey kit that treats accessibility as a feature rather than a retrofit. Build a
		questionnaire once, and let everyone answer it — with a keyboard, with a screen reader, with
		joystick, with whatever they happen to be using.
	</p>

	<div class="mt-10 flex flex-wrap items-center justify-center gap-3">
		<Button size="lg" href={resolve('/up-to-date')}>Join the waitlist</Button>
		<Button size="lg" variant="outline" href={resolve('/blog')}>Read the blog</Button>
	</div>
</section>
