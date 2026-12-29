import { inject } from '@angular/core';
import { MatDialog, MatDialogConfig, MatDialogRef } from '@angular/material/dialog';
import { NavigationCancel, Router } from '@angular/router';
import { filter, takeUntil } from 'rxjs';
import { ConfirmDialog, ConfirmDialogData } from './confirm-dialog';

/** The question a guard asks before the person leaves the page. To be called where `inject` works. */
export function askToLeave(config: MatDialogConfig<ConfirmDialogData>): MatDialogRef<ConfirmDialog, boolean> {
	const dialogRef = inject(MatDialog).open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
		...config,
		// A change of the address would close it as a refusal, and undo the "Voltar" that changed it.
		closeOnNavigation: false,
	});
	// Another navigation took the place of this one, such as a second "Voltar", which brings its own question.
	inject(Router)
		.events.pipe(
			filter((event) => event instanceof NavigationCancel),
			takeUntil(dialogRef.afterClosed()),
		)
		.subscribe(() => dialogRef.close());
	return dialogRef;
}
