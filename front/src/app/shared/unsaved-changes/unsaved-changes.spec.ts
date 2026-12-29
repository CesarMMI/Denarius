import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { FORM_DIALOG, FormDialog, unsavedChanges } from './unsaved-changes';

@Component({
	template: '<h2 mat-dialog-title>Formulário</h2><input /><button mat-dialog-close>Cancelar</button>',
	imports: [MatDialogModule],
})
class TypedForm implements FormDialog {
	readonly text = signal('');
	readonly unsaved = unsavedChanges(() => this.text());
}

/** With the real dialog, since what is under test is what closes it. */
describe('unsavedChanges', () => {
	let form: MatDialogRef<TypedForm>;
	let closedWith: unknown[];

	const titles = () =>
		Array.from(document.querySelectorAll('mat-dialog-container h2')).map((title) => title.textContent?.trim());

	async function settle() {
		TestBed.tick();
		await new Promise((resolve) => setTimeout(resolve));
		TestBed.tick();
	}

	async function type(text: string) {
		form.componentInstance.text.set(text);
		await settle();
	}

	async function pressEsc() {
		document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 27, bubbles: true }));
		await settle();
	}

	async function clickOutside() {
		Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-backdrop')).at(-1)!.click();
		await settle();
	}

	async function click(label: string) {
		Array.from(document.querySelectorAll<HTMLElement>('mat-dialog-container button'))
			.find((button) => button.textContent?.trim() === label)!
			.click();
		await settle();
	}

	beforeEach(async () => {
		TestBed.configureTestingModule({
			providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
		});
		form = TestBed.inject(MatDialog).open(TypedForm, FORM_DIALOG);
		closedWith = [];
		form.afterClosed().subscribe((result) => closedWith.push(result));
		await settle();
	});

	afterEach(async () => {
		form.close('');
		TestBed.inject(MatDialog).closeAll();
		await settle();
	});

	describe.each([
		['Esc', pressEsc],
		['a click outside', clickOutside],
	])('with %s', (_, leave) => {
		it('should close at once when nothing was typed', async () => {
			await leave();

			expect(titles()).toEqual([]);
			expect(closedWith).toHaveLength(1);
		});

		it('should close at once when what was typed was undone', async () => {
			await type('Feira');
			await type('');

			await leave();

			expect(titles()).toEqual([]);
		});

		it('should ask before discarding what was typed', async () => {
			await type('Feira');

			await leave();

			expect(titles()).toEqual(['Formulário', 'Fechar sem salvar?']);
			const buttons = Array.from(document.querySelectorAll('mat-dialog-container mat-dialog-actions button'));
			expect(buttons.map((button) => button.textContent?.trim())).toEqual(['Continuar editando', 'Descartar']);
			expect(closedWith).toEqual([]);
		});

		it('should do nothing while saving', async () => {
			await type('Feira');
			form.disableClose = true;

			await leave();

			expect(titles()).toEqual(['Formulário']);
		});
	});

	it.each([
		['"Continuar editando"', () => click('Continuar editando')],
		['Esc in the question', pressEsc],
		['a click outside the question', clickOutside],
	])('should go back to the field, with what was typed, with %s', async (_, stay) => {
		const input = document.querySelector<HTMLInputElement>('mat-dialog-container input')!;
		input.focus();
		await type('Feira');
		// What a click outside does in the browser before the question opens.
		input.blur();
		await clickOutside();

		await stay();

		expect(titles()).toEqual(['Formulário']);
		expect(form.componentInstance.text()).toBe('Feira');
		expect(document.activeElement).toBe(input);
		expect(closedWith).toEqual([]);
	});

	it('should close as "Cancelar" does when the changes are discarded', async () => {
		await type('Feira');
		await pressEsc();

		await click('Descartar');

		expect(titles()).toEqual([]);
		expect(closedWith).toEqual(['']);
	});

	it('should not ask with "Cancelar"', async () => {
		await type('Feira');

		await click('Cancelar');

		expect(titles()).toEqual([]);
		expect(closedWith).toEqual(['']);
	});

	describe('when the tab is closed', () => {
		/** Whether the browser asks. */
		function closeTab() {
			const event = new Event('beforeunload', { cancelable: true });
			window.dispatchEvent(event);
			return event.defaultPrevented;
		}

		it('should have the browser ask, only while there is something to lose', async () => {
			expect(closeTab()).toBe(false);
			await type('Feira');
			expect(closeTab()).toBe(true);
			await click('Cancelar');
			expect(closeTab()).toBe(false);
		});

		it('should have the browser ask while saving too, because it may cancel what was sent', async () => {
			await type('Feira');
			form.disableClose = true;

			expect(closeTab()).toBe(true);
		});
	});
});
