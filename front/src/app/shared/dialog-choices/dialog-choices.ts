import { effect, linkedSignal, Signal } from '@angular/core';
import { FormControl } from '@angular/forms';

/** The part of a resource that `lastLoaded` uses. */
export interface LoadedResource<T> {
	readonly value: Signal<T[] | undefined>;
	hasValue(): boolean;
}

/** The list as it was last loaded: a dialog keeps what it offers when a reload fails. */
export function lastLoaded<T>(resource: LoadedResource<T>): Signal<T[]> {
	return linkedSignal<T[] | undefined, T[]>({
		// `value()` throws while the resource is in error.
		source: () => (resource.hasValue() ? resource.value() : undefined),
		computation: (loaded, previous) => loaded ?? previous?.value ?? [],
	}).asReadonly();
}

/**
 * Empties a choice that a new `list` no longer has, showing the error of a required field. The list the dialog opened
 * with changes nothing: it may be older than the item being edited. Must be called in an injection context.
 */
export function dropMissingChoice(control: FormControl<string>, list: Signal<{ id: string }[]>): void {
	const first = list();
	effect(() => {
		const current = list();
		if (current === first || !control.value || current.some(({ id }) => id === control.value)) return;
		control.setValue('');
		control.markAsTouched();
	});
}
