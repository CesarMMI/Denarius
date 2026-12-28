import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, inject, Injector, Signal, signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { Observable } from 'rxjs';

export interface DialogSaving<T> {
	/** True from the request until the API answers: the dialog can't be changed, saved again, cancelled or closed. */
	readonly saving: Signal<boolean>;
	/** Sends the request and closes the dialog with `result` once the API accepts it. */
	save(request: Observable<unknown>, result: T): void;
}

/**
 * How a dialog of creating and editing waits for the API. A refusal, which the page shows, leaves the dialog open with
 * what was typed and the focus where it was. To be called where `inject` works, like the constructor.
 */
export function dialogSaving<T>(form: FormGroup): DialogSaving<T> {
	const dialogRef = inject<MatDialogRef<unknown, T>>(MatDialogRef);
	const document = inject(DOCUMENT);
	const destroyRef = inject(DestroyRef);
	const injector = inject(Injector);
	const saving = signal(false);

	function setSaving(value: boolean) {
		saving.set(value);
		dialogRef.disableClose = value;
		if (value) form.disable({ emitEvent: false });
		else form.enable({ emitEvent: false });
	}

	return {
		saving: saving.asReadonly(),
		save(request, result) {
			const focused = document.activeElement;
			setSaving(true);
			request.subscribe({
				next: () => dialogRef.close(result),
				error: () => {
					// "Voltar" of the browser closes the dialog without waiting.
					if (destroyRef.destroyed) return;
					setSaving(false);
					// A disabled element loses the focus, and only takes it back once it is rendered enabled.
					afterNextRender(
						() => {
							if (document.activeElement?.contains(focused)) (focused as HTMLElement).focus();
						},
						{ injector },
					);
				},
			});
		},
	};
}
