import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, Signal, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { finalize, Observable, tap } from 'rxjs';

export interface SavedMessage {
	text: string;
	/** In milliseconds. */
	duration: number;
}

export interface RowSavingOptions {
	/** Reads the list of the page again, after a change the API accepted. */
	reload: () => void;
	/** What to say of a refusal that the API gives no reason for. */
	failed: string;
	/** Reads the page again when the API says that the row, or something it refers to, no longer exists. */
	missing?: () => void;
}

export interface RowSaving {
	/** How many undone deletions are being restored; they may overlap. */
	readonly restoring: Signal<number>;
	/**
	 * The request, showing the outcome: on success the message and a reload, on refusal the error. A message that depends
	 * on the page is asked for only when the API accepts.
	 */
	save(request: Observable<unknown>, done: string | (() => SavedMessage)): Observable<unknown>;
	/**
	 * Sends the request that creates a deleted row again. The row is nowhere else, so a failure that may pass, unlike a
	 * refusal, offers to send it again.
	 */
	restore(request: Observable<unknown>, done: string, failed: string): void;
	/** The reason the API gives for a refusal, or `failed` without one. */
	showError(error: HttpErrorResponse, failed: string): void;
}

/** How a page creates, edits and restores the rows of its list. Must be called in an injection context. */
export function rowSaving(options: RowSavingOptions): RowSaving {
	const snackBar = inject(MatSnackBar);
	const destroyRef = inject(DestroyRef);
	const restoring = signal(0);

	function showError(error: HttpErrorResponse, failed: string) {
		snackBar.open(error.error?.detail ?? failed, 'Fechar', { duration: 5000 });
	}

	function showDone({ text, duration }: SavedMessage) {
		snackBar.open(text, undefined, { duration });
		options.reload();
	}

	function save(request: Observable<unknown>, done: string | (() => SavedMessage)) {
		return request.pipe(
			tap({
				next: () => showDone(typeof done === 'string' ? { text: done, duration: 3000 } : done()),
				error: (error: HttpErrorResponse) => {
					showError(error, options.failed);
					// A refusal says nothing to the page that is open by now.
					if (error.status === 404 && !destroyRef.destroyed) options.missing?.();
				},
			}),
		);
	}

	function restore(request: Observable<unknown>, done: string, failed: string) {
		restoring.update((count) => count + 1);
		request.pipe(finalize(() => restoring.update((count) => count - 1))).subscribe({
			next: () => showDone({ text: done, duration: 3000 }),
			error: (error: HttpErrorResponse) => {
				// No answer, or an error of the server: anything else is a refusal, and would be refused again.
				const mayPass = !error.status || error.status >= 500;
				if (!mayPass) {
					const reason: string | undefined = error.error?.detail;
					// The row is no longer on screen: the reason alone would not say what is missing.
					snackBar.open(reason ? `${failed} ${reason}` : failed, 'Fechar', { duration: 5000 });
					return;
				}
				snackBar
					.open(failed, 'Tentar de novo', { duration: 10000 })
					.onAction()
					.subscribe(() => restore(request, done, failed));
			},
		});
	}

	return { restoring: restoring.asReadonly(), save, restore, showError };
}
