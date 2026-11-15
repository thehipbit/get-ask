<script lang="ts">
	import { Card, CardDescription, CardHeader, CardTitle } from '#lib/components/ui/card/index.js';

	let {
		title,
		description
	}: {
		title: string;
		description: string;
	} = $props();
</script>

<Card class="h-full">
	<CardHeader>
		<CardTitle class="text-lg">{title}</CardTitle>
		<CardDescription class="text-base">{description}</CardDescription>
	</CardHeader>
</Card>
