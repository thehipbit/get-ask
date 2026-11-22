<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';

	/**
	 * What the action sent back.
	 *
	 * The page hands its `form` prop straight to this component, so this is
	 * the shape the action returns: a success flag, or an error message and
	 * the address that was typed. The two field errors are separate, so the
	 * message can be attached to the field it is about.
	 */
	let {
		form
	}: {
		form: {
			success?: boolean;
			alreadyConfirmed?: boolean;
			error?: string;
			email?: string;
			emailError?: string;
			consentError?: string;
		} | null;
	} = $props();

	let emailInput = $state<HTMLInputElement | null>(null);
	let consentInput = $state<HTMLInputElement | null>(null);

	// When the action answers with an error, move focus to the field it is about.
	// The message is announced with `role="alert"`, but a keyboard or screen-reader
	// user should land on the field, not have to find it by hand after their input
	// turned out to be wrong.
	$effect(() => {
		if (form?.emailError) {
			emailInput?.focus();
		} else if (form?.consentError) {
			consentInput?.focus();
		}
	});
</script>

<form method="POST" class="mt-8 max-w-md">
	<div class="flex flex-col gap-2">
		<label for="waitlist-email" class="text-sm font-medium">Email address</label>

		<input
			bind:this={emailInput}
			id="waitlist-email"
			name="email"
			type="email"
			required
			autocomplete="email"
			placeholder="you@example.com"
			value={form?.email ?? ''}
			aria-invalid={form?.emailError ? 'true' : undefined}
			aria-describedby={form?.emailError ? 'waitlist-email-error' : undefined}
			class="h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20"
		/>

		{#if form?.emailError}
			<p id="waitlist-email-error" role="alert" class="text-sm text-destructive">
				{form.emailError}
			</p>
		{/if}
	</div>

	<div class="mt-4 flex items-start gap-3">
		<input
			bind:this={consentInput}
			id="waitlist-consent"
			name="consent"
			type="checkbox"
			value="yes"
			required
			aria-invalid={form?.consentError ? 'true' : undefined}
			aria-describedby={form?.consentError ? 'waitlist-consent-error' : undefined}
			class="mt-1 size-4 shrink-0 accent-primary"
		/>

		<label for="waitlist-consent" class="text-sm text-muted-foreground">
			I agree to the
			<a href={resolve('/terms')} class="text-primary underline">Terms</a>
			and the
			<a href={resolve('/privacy')} class="text-primary underline">Privacy Policy</a>, and I would
			like an email from ASK to confirm my address, and one when it is ready to try.
		</label>
	</div>

	{#if form?.consentError}
		<p id="waitlist-consent-error" role="alert" class="mt-2 text-sm text-destructive">
			{form.consentError}
		</p>
	{/if}

	<!--
		The honeypot.

		There is a second field in this form that people cannot see. It is
		hidden with `display: none`, which also takes it out of the tab order
		and out of the accessibility tree — so it is invisible to a person and
		to a screen reader, but a bot that fills in every field it finds will
		set it.

		Two more things make sure it stays that way:

		- The field is called `botdetect`, and not something like `company`,
			so that a browser offering to fill the form in for a person does
			not recognise it as a field worth filling in.
		- `aria-hidden` on the wrapper says the same thing to assistive
			technology that `display: none` says to the browser.

		`aria-description` is not one of the hiding mechanisms — nothing can
		announce a field that is not in the accessibility tree. It is a
		backstop for the case where a screen reader or a browser extension
		surfaces the field anyway: if that happens, it says what the field is
		for, so nobody fills it in.
	-->
	<div class="hidden" aria-hidden="true">
		<label for="waitlist-botdetect">Leave this field blank</label>
		<!--
			Svelte's list of ARIA attributes predates ARIA 1.3, so it does not
			know that `aria-description` is allowed on a text field.
		-->
		<!-- svelte-ignore a11y_role_supports_aria_props_implicit -->
		<input
			id="waitlist-botdetect"
			name="botdetect"
			type="text"
			autocomplete="off"
			tabindex="-1"
			aria-description="leave this field blank"
		/>
	</div>

	<div class="mt-4">
		<Button type="submit" size="lg">Join the waitlist</Button>
	</div>

	{#if form?.error}
		<p role="alert" class="mt-3 text-sm text-destructive">
			{form.error}
		</p>
	{/if}

	{#if form?.success}
		<p role="status" class="mt-3 text-sm text-muted-foreground">
			{#if form.alreadyConfirmed}
				You are already on the list, and this address is confirmed. We will email you once when ASK
				is ready to try.
			{:else}
				Almost there — check your email. We sent you a link to confirm your address, and nothing
				happens until you press the button on that page. The button works for 48 hours.
			{/if}
		</p>
	{/if}
</form>
