import { Location } from '@angular/common';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideNavigation } from '../../core/providers/navigation.providers';
import { LEAVE_FORM } from './leave-form.guard';
import { FORM_DIALOG, FormDialog, unsavedChanges } from './unsaved-changes';

@Component({ template: '<h2 mat-dialog-title>Formulário</h2><input />', imports: [MatDialogModule] })
class TypedForm implements FormDialog {
	readonly text = signal('');
	readonly unsaved = unsavedChanges(() => this.text());
}

@Component({ template: '' })
class ListPage {}

@Component({ template: '' })
class OtherPage {}

/** With the app's navigation and the real dialogs, since what is under test is where the browser's buttons lead. */
describe('leaveFormGuard with the "Voltar" of the browser', () => {
	let router: Router;
	let location: Location;
	let form: MatDialogRef<TypedForm>;

	const titles = () =>
		Array.from(document.querySelectorAll('mat-dialog-container h2')).map((title) => title.textContent?.trim());

	/** The router takes the change of the address in a timeout, and the dialog comes and goes after it. */
	async function settle() {
		await new Promise((resolve) => setTimeout(resolve, 20));
		TestBed.tick();
		await new Promise((resolve) => setTimeout(resolve, 20));
	}

	async function back() {
		location.back();
		await settle();
	}

	async function answer(label: string) {
		Array.from(document.querySelectorAll<HTMLElement>('mat-dialog-container button'))
			.find((button) => button.textContent?.trim() === label)!
			.click();
		await settle();
	}

	async function type(text: string) {
		form.componentInstance.text.set(text);
		await settle();
	}

	beforeEach(async () => {
		TestBed.configureTestingModule({
			providers: [
				provideNavigation([
					{ path: 'reports', component: OtherPage },
					{ path: 'accounts', component: OtherPage },
					{ path: 'list', component: ListPage, ...LEAVE_FORM },
				]),
				{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
			],
		});
		router = TestBed.inject(Router);
		location = TestBed.inject(Location);
		// Without it, the router does not hear the buttons of the browser.
		router.initialNavigation();
		const harness = await RouterTestingHarness.create();
		for (const address of ['/reports', '/accounts', '/list']) await harness.navigateByUrl(address);
		form = TestBed.inject(MatDialog).open(TypedForm, FORM_DIALOG);
		await settle();
	});

	afterEach(async () => {
		form.close('');
		TestBed.inject(MatDialog).closeAll();
		await settle();
	});

	it('should leave without asking when no dialog is open', async () => {
		form.close('');

		await back();

		expect(router.url).toBe('/accounts');
		expect(titles()).toEqual([]);
	});

	it('should close the dialog and leave when nothing was typed', async () => {
		await back();

		expect(router.url).toBe('/accounts');
		expect(titles()).toEqual([]);
	});

	it('should close the dialog and leave while saving, because the changes were already sent', async () => {
		await type('Feira');
		form.disableClose = true;

		await back();

		expect(router.url).toBe('/accounts');
		expect(titles()).toEqual([]);
	});

	it('should ask before losing what was typed', async () => {
		await type('Feira');

		await back();

		expect(titles()).toEqual(['Formulário', 'Fechar sem salvar?']);
		expect(router.url).toBe('/list');
	});

	it('should close the dialog and leave when the changes are discarded', async () => {
		await type('Feira');
		await back();

		await answer('Descartar');

		expect(titles()).toEqual([]);
		expect(router.url).toBe('/accounts');
		expect(location.path()).toBe('/accounts');
	});

	it('should keep the dialog as it was, and the page before in its place, when the person goes on editing', async () => {
		const input = document.querySelector<HTMLInputElement>('mat-dialog-container input')!;
		input.focus();
		await type('Feira');
		await back();

		await answer('Continuar editando');

		expect(titles()).toEqual(['Formulário']);
		expect(form.componentInstance.text()).toBe('Feira');
		expect(document.activeElement).toBe(input);
		expect(location.path()).toBe('/list');
		await back();
		await answer('Descartar');
		expect(location.path()).toBe('/accounts');
	});

	it('should ask only once when it is pressed again, and then go as many pages back', async () => {
		const input = document.querySelector<HTMLInputElement>('mat-dialog-container input')!;
		input.focus();
		await type('Feira');
		await back();
		await back();

		expect(titles()).toEqual(['Formulário', 'Fechar sem salvar?']);
		await answer('Continuar editando');
		expect(document.activeElement).toBe(input);
		expect(location.path()).toBe('/list');
		await back();
		await back();
		await answer('Descartar');
		expect(location.path()).toBe('/reports');
	});

	describe('to the same page with other filters', () => {
		beforeEach(async () => {
			form.close('');
			await router.navigateByUrl('/list?categoryId=1');
			form = TestBed.inject(MatDialog).open(TypedForm, FORM_DIALOG);
			await settle();
		});

		it('should ask before losing what was typed, and change nothing when the person goes on editing', async () => {
			const input = document.querySelector<HTMLInputElement>('mat-dialog-container input')!;
			input.focus();
			await type('Feira');

			await back();
			expect(titles()).toEqual(['Formulário', 'Fechar sem salvar?']);
			await answer('Continuar editando');

			expect(titles()).toEqual(['Formulário']);
			expect(form.componentInstance.text()).toBe('Feira');
			expect(document.activeElement).toBe(input);
			expect(router.url).toBe('/list?categoryId=1');
			expect(location.path()).toBe('/list?categoryId=1');
		});

		it('should close the dialog and change the filters when the changes are discarded', async () => {
			await type('Feira');
			await back();

			await answer('Descartar');

			expect(titles()).toEqual([]);
			expect(router.url).toBe('/list');
			expect(location.path()).toBe('/list');
		});

		it('should go as far back as it was pressed, after asking only once', async () => {
			await type('Feira');
			await back();
			await back();

			expect(titles()).toEqual(['Formulário', 'Fechar sem salvar?']);
			await answer('Descartar');

			expect(titles()).toEqual([]);
			expect(location.path()).toBe('/accounts');
		});

		it('should take the question away when "Avançar" comes back to the address in use', async () => {
			await type('Feira');
			await back();

			location.forward();
			await settle();

			expect(titles()).toEqual(['Formulário']);
			expect(form.componentInstance.text()).toBe('Feira');
			expect(location.path()).toBe('/list?categoryId=1');
			await back();
			await answer('Descartar');
			expect(location.path()).toBe('/list');
		});

		it('should close the dialog without asking when nothing was typed', async () => {
			await back();

			expect(titles()).toEqual([]);
			expect(location.path()).toBe('/list');
		});

		it('should change nothing when the page before is the same one with the same filters', async () => {
			form.close('');
			await router.navigateByUrl('/list');
			await router.navigate([], { queryParams: { categoryId: 1 }, replaceUrl: true });
			form = TestBed.inject(MatDialog).open(TypedForm, FORM_DIALOG);
			await type('Feira');

			await back();

			expect(titles()).toEqual(['Formulário']);
			expect(form.componentInstance.text()).toBe('Feira');
			expect(location.path()).toBe('/list?categoryId=1');
			await back();
			expect(titles()).toEqual(['Formulário', 'Fechar sem salvar?']);
		});

		it('should keep the dialog while saving, as the answer arrives on this page', async () => {
			await type('Feira');
			form.disableClose = true;

			await back();

			expect(titles()).toEqual(['Formulário']);
			expect(location.path()).toBe('/list');
		});

		it.each(['', 'Feira'])(
			'should keep the dialog when the page itself corrects its address, with "%s" typed',
			async (text) => {
				await type(text);

				await router.navigate([], { queryParams: { page: null }, replaceUrl: true });
				await router.navigate([], { queryParams: { categoryId: 2 }, replaceUrl: true });
				await settle();

				expect(titles()).toEqual(['Formulário']);
				expect(location.path()).toBe('/list?categoryId=2');
			},
		);
	});

	it('should ask for "Avançar" too, and keep the page after in its place', async () => {
		form.close('');
		await router.navigateByUrl('/accounts');
		await back();
		form = TestBed.inject(MatDialog).open(TypedForm, FORM_DIALOG);
		await type('Feira');

		for (const label of ['Continuar editando', 'Descartar']) {
			expect(location.path()).toBe('/list');
			location.forward();
			await settle();
			await answer(label);
		}

		expect(location.path()).toBe('/accounts');
		expect(titles()).toEqual([]);
	});

	it('should ask only once when the question of Esc is already open', async () => {
		await type('Feira');
		document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 27, bubbles: true }));
		await settle();
		expect(titles()).toEqual(['Formulário', 'Fechar sem salvar?']);

		await back();

		expect(titles()).toEqual(['Formulário', 'Fechar sem salvar?']);
		await answer('Descartar');
		expect(titles()).toEqual([]);
		expect(location.path()).toBe('/accounts');
	});
});
