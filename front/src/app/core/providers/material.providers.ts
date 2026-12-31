import { DOCUMENT } from '@angular/common';
import { inject, makeEnvironmentProviders, provideEnvironmentInitializer } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS, MatFormFieldDefaultOptions } from '@angular/material/form-field';
import { MAT_ICON_DEFAULT_OPTIONS } from '@angular/material/icon';
import { MAT_TOOLTIP_DEFAULT_OPTIONS, MatTooltipDefaultOptions } from '@angular/material/tooltip';
import { filter, fromEvent } from 'rxjs';

/**
 * A click on a message (snackbar) leaves the focus where it was: it would fall on the page, behind the dialog that may be
 * open, because the text can't take it and the button goes away with the message.
 */
function keepFocusOnMessageClick() {
	fromEvent<MouseEvent>(inject(DOCUMENT), 'mousedown')
		.pipe(
			filter(({ target }) => !!(target as Element).closest('mat-snack-bar-container')),
			takeUntilDestroyed(),
		)
		.subscribe((event) => event.preventDefault());
}

export const provideMaterial = () =>
	makeEnvironmentProviders([
		{
			provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
			useValue: {
				appearance: 'outline',
				subscriptSizing: 'dynamic',
			} as MatFormFieldDefaultOptions,
		},
		{
			provide: MAT_TOOLTIP_DEFAULT_OPTIONS,
			useValue: {
				showDelay: 500,
				hideDelay: 200,
			} as MatTooltipDefaultOptions,
		},
		{ provide: MAT_ICON_DEFAULT_OPTIONS, useValue: { fontSet: 'app-icon' } },
		provideEnvironmentInitializer(keepFocusOnMessageClick),
	]);
