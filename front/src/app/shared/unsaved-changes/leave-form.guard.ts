import { inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CanDeactivateFn } from '@angular/router';
import { map, of, tap } from 'rxjs';
import { askToLeave } from '../confirm-dialog/ask-to-leave';
import { closeOpenForm, openChanges } from './unsaved-changes';

/** "Voltar" and "Avançar" of the browser with a form open ask before losing what was typed, and close it on leaving. */
export const leaveFormGuard: CanDeactivateFn<unknown> = () => {
	const dialog = inject(MatDialog);
	const changes = openChanges(dialog);
	const leave$ = changes
		? askToLeave(changes.question())
				.afterClosed()
				.pipe(map((leave) => leave === true))
		: of(true);
	return leave$.pipe(tap((leave) => leave && closeOpenForm(dialog)));
};
