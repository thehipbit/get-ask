<!--
	The placeholder brand mark. Swap the letters and the styling for the real
	logo; keep it a link to the home page.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<a href={resolve('/')} class="inline-flex items-center gap-2 font-semibold tracking-tight">
	<span
		class="inline-flex size-8 items-center justify-center rounded-md bg-brand-600 text-sm font-bold text-white"
	>
		A
	</span>
	<span class="text-lg">ASK</span>
</a>
