<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<footer class="border-t border-border bg-surface">
	<div
		class="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
	>
		<div>
			<p>ASK — the Accessible Survey Kit. Under development.</p>
			<p>Placeholder content. The real site arrives in the next chapters.</p>
		</div>

		<nav aria-label="Footer">
			<ul class="flex flex-wrap gap-4">
				<li>
					<a href={resolve('/about')} class="hover:text-foreground hover:underline">About</a>
				</li>
				<li>
					<a href={resolve('/privacy')} class="hover:text-foreground hover:underline">Privacy</a>
				</li>
				<li>
					<a href={resolve('/terms')} class="hover:text-foreground hover:underline">Terms</a>
				</li>
				<li>
					<a href={resolve('/rss.xml')} class="hover:text-foreground hover:underline">RSS</a>
				</li>
			</ul>
		</nav>
	</div>
</footer>
