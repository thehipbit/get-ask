<script lang="ts">
	import FeatureCard from '#lib/components/FeatureCard.svelte';
	import Hero from '#lib/components/Hero.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import WaitlistCta from '#lib/components/WaitlistCta.svelte';

	const features = [
		{
			title: 'Built on the standard',
			description:
				'WCAG 2.2 AA is the baseline, not the ceiling. Every question type is tested with keyboard and screen reader users before it ships.'
		},
		{
			title: 'Keyboard first',
			description:
				'Every interaction works without a mouse. Focus order, focus rings and skip links are part of the design, not a patch applied at the end.'
		},
		{
			title: 'Reads properly out loud',
			description:
				'Real semantic markup, real labels, real error messages. If a screen reader cannot read a question, it does not ship.'
		}
	];
</script>

<!-- The home page uses the defaults: the site title, the site description and `/`. -->
<Seo />

<Hero />

<section aria-labelledby="features-heading" class="py-12">
	<h2 id="features-heading" class="text-2xl font-semibold tracking-tight sm:text-3xl">
		What you get
	</h2>

	<ul class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
		{#each features as feature (feature.title)}
			<li>
				<FeatureCard title={feature.title} description={feature.description} />
			</li>
		{/each}
	</ul>
</section>

<section aria-labelledby="accessibility-heading" class="py-12">
	<div class="grid gap-8 md:grid-cols-2 md:items-center">
		<div>
			<h2 id="accessibility-heading" class="text-2xl font-semibold tracking-tight sm:text-3xl">
				Accessibility is not something we add later
			</h2>

			<p class="mt-4 text-muted-foreground">
				Most survey tools treat accessibility as an export format. ASK is built the other way round:
				the accessible version is the only version. There is no "accessible mode" to switch on, and
				nothing is held back for later.
			</p>
		</div>

		<ul class="space-y-3 text-muted-foreground">
			<li>
				<div class="flex gap-3">
					<span aria-hidden="true" class="font-semibold text-primary">✓</span>
					<span>Questions that announce their type, their label and their options.</span>
				</div>
			</li>
			<li>
				<div class="flex gap-3">
					<span aria-hidden="true" class="font-semibold text-primary">✓</span>
					<span>Errors that say what went wrong and how to fix it.</span>
				</div>
			</li>
			<li>
				<div class="flex gap-3">
					<span aria-hidden="true" class="font-semibold text-primary">✓</span>
					<span>Progress that never relies on colour alone.</span>
				</div>
			</li>
			<li>
				<div class="flex gap-3">
					<span aria-hidden="true" class="font-semibold text-primary">✓</span>
					<span>Works on a phone, on a slow connection, on a screen reader.</span>
				</div>
			</li>
		</ul>
	</div>
</section>

<WaitlistCta />
