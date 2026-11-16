<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
</script>

<Seo title="About" description="What ASK is, who it is for, and how it is built." path="/about" />

<article class="mx-auto max-w-3xl">
	<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">About</h1>

	<p class="mt-4 text-lg text-muted-foreground">
		ASK is a survey kit: the pieces you need to ask people questions, and get answers back, without
		building an inaccessible form in the process.
	</p>

	<section aria-labelledby="why-heading" class="mt-10">
		<h2 id="why-heading" class="text-2xl font-semibold tracking-tight">Why it exists</h2>

		<p class="mt-4">
			Most survey tools are built for sighted mouse users, and the accessibility is added later if
			there is time. ASK goes the other way: WCAG 2.2 AA is the starting point, not the finishing
			touch. Every question type is tested with a keyboard and a screen reader before it ships.
		</p>
	</section>

	<section aria-labelledby="how-heading" class="mt-10">
		<h2 id="how-heading" class="text-2xl font-semibold tracking-tight">How it is built</h2>

		<p class="mt-4">
			ASK is a set of web components and a design system. You bring your own questions and your own
			branding; the kit brings the semantics, the keyboard behaviour, the focus management and the
			error messages.
		</p>

		<p class="mt-4">
			The site you are reading is built with the same kit, and it is open source. If you find
			something that is hard to use, that is a bug in the kit, not in you.
		</p>
	</section>

	<section aria-labelledby="contact-heading" class="mt-10">
		<h2 id="contact-heading" class="text-2xl font-semibold tracking-tight">Get in touch</h2>

		<p class="mt-4">
			Placeholder contact details. The real address goes here, along with a link to the source code
			and a way to report a problem.
		</p>
	</section>
</article>
