import { effect, linkedSignal, Signal, signal } from '@angular/core';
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
 * with changes nothing: it may be older than the item being edited. Returns the last choice emptied, to be named to the
 * user. Must be called in an injection context.
 */
export function dropMissingChoice<T extends { id: string }>(
	control: FormControl<string>,
	list: Signal<T[]>,
): Signal<T | undefined> {
	const dropped = signal<T | undefined>(undefined);
	let last = list();
	effect(() => {
		const previous = last;
		last = list();
		if (last === previous || !control.value || last.some(({ id }) => id === control.value)) return;
		dropped.set(previous.find(({ id }) => id === control.value));
		control.setValue('');
		control.markAsTouched();
	});
	return dropped.asReadonly();
}
