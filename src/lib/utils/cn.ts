import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merge class names.
 *
 * `clsx` handles conditional class lists, `tailwind-merge` resolves conflicts
 * between Tailwind utilities — so the last `px-*` wins instead of both ending
 * up in the class attribute.
 */
export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}

/**
 * Add a bindable `ref` to a set of element attributes.
 *
 * The shadcn components use it so `bind:this` works with a typed element.
 */
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };
