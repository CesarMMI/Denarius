import { TestBed } from '@angular/core/testing';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MAT_TOOLTIP_DEFAULT_OPTIONS } from '@angular/material/tooltip';
import { provideMaterial } from './material.providers';

describe('provideMaterial', () => {
	beforeEach(() => TestBed.configureTestingModule({ providers: [provideMaterial()] }));

	it('should outline the form fields and size their hints to the content', () => {
		expect(TestBed.inject(MAT_FORM_FIELD_DEFAULT_OPTIONS)).toEqual({ appearance: 'outline', subscriptSizing: 'dynamic' });
	});

	it('should show the tooltips after 500 ms and hide them after 200 ms', () => {
		expect(TestBed.inject(MAT_TOOLTIP_DEFAULT_OPTIONS)).toEqual({ showDelay: 500, hideDelay: 200 });
	});

	describe('a click on a message', () => {
		/** The browser moves the focus to what is pressed, or to the page, unless the event is prevented. */
		function keepsFocus(target: Element) {
			return !target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		}

		it('should leave the focus where it was, on the button as on the text', () => {
			TestBed.inject(MatSnackBar).open('Não foi possível salvar a conta.', 'Fechar');
			TestBed.tick();
			const message = document.querySelector('mat-snack-bar-container')!;

			expect(keepsFocus(message.querySelector('button')!)).toBe(true);
			expect(keepsFocus(message.querySelector('button .mdc-button__label')!)).toBe(true);
			expect(keepsFocus(message.querySelector('.mat-mdc-snack-bar-label')!)).toBe(true);
		});

		it('should change nothing outside the messages', () => {
			const button = document.body.appendChild(document.createElement('button'));

			expect(keepsFocus(button)).toBe(false);
			button.remove();
		});
	});
});
