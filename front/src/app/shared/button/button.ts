import { booleanAttribute, Component, ElementRef, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

/** A button of the app, over the native `button`, or a link that looks like one. */
@Component({
	selector: 'button[appButton], a[appButton]',
	templateUrl: './button.html',
	styleUrl: './button.scss',
	imports: [MatIconModule, MatProgressSpinnerModule],
	host: {
		'[class]': 'kind()',
		'[class.compact]': 'compact()',
		'[attr.aria-disabled]': 'disabled() || busy() || null',
	},
})
export class Button {
	readonly kind = input.required<'primary' | 'secondary' | 'danger' | 'icon'>({ alias: 'appButton' });
	/** The name of an icon in `src/_icons.scss`. */
	readonly icon = input<string>();
	/** An `icon` button inside a table row or a field. */
	readonly compact = input(false, { transform: booleanAttribute });
	/** Disabled by `aria-disabled` alone, so it keeps the focus and the tooltip. */
	readonly disabled = input(false, { transform: booleanAttribute });
	/** Waiting for the API: disabled, with a spinner in the place of the icon. */
	readonly busy = input(false, { transform: booleanAttribute });

	constructor() {
		// The capture phase comes before every other listener, so a disabled button neither submits its form nor
		// reaches the `(click)` of the template or a directive on it, as `matStepperNext`. A host listener would not
		// do: Angular calls all the listeners of an element together.
		inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.addEventListener(
			'click',
			(event) => {
				if (!this.disabled() && !this.busy()) return;
				event.preventDefault();
				event.stopImmediatePropagation();
			},
			{ capture: true },
		);
	}
}
