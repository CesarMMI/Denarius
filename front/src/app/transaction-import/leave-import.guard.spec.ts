import { Location } from '@angular/common';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom, isObservable, NEVER, Observable, of, Subject } from 'rxjs';
import { provideNavigation } from '../core/providers/navigation.providers';
import { FORM_DIALOG, FormDialog, unsavedChanges } from '../shared/unsaved-changes/unsaved-changes';
import { ConfirmDialog } from '../shared/confirm-dialog/confirm-dialog';
import { leaveImportGuard } from './leave-import.guard';
import { ImportPage } from './pages/import-page/import-page';

describe('leaveImportGuard', () => {
	let dialog: { open: ReturnType<typeof vi.fn>; openDialogs: [] };

	function run(hasPendingImport: boolean) {
		const page = {
			hasPendingImport: () => hasPendingImport,
			importing: () => false,
			importEnded: NEVER,
		} as unknown as ImportPage;
		return TestBed.runInInjectionContext(() => leaveImportGuard(page, ...(Array(3).fill(null) as [never, never, never])));
	}

	beforeEach(() => {
		dialog = { open: vi.fn().mockReturnValue({ afterClosed: () => of(true) }), openDialogs: [] };
		TestBed.configureTestingModule({ providers: [{ provide: MatDialog, useValue: dialog }] });
	});

	it('should let the person leave without asking when no file is chosen, or the import is registered', () => {
		expect(run(false)).toBe(true);
		expect(dialog.open).not.toHaveBeenCalled();
	});

	it('should ask to discard the import when a file is chosen, with or without a preview', async () => {
		const result = run(true);

		const [component, config] = dialog.open.mock.calls[0];
		expect(component).toBe(ConfirmDialog);
		expect(config.data).toEqual({
			title: 'Descartar a importação?',
			stayLabel: 'Continuar importando',
			confirmLabel: 'Descartar',
		});
		expect(isObservable(result)).toBe(true);
		expect(await firstValueFrom(result as Observable<boolean>)).toBe(true);
	});

	it.each([false, undefined])('should stay on the page when the dialog closes with %s', async (answer) => {
		dialog.open.mockReturnValue({ afterClosed: () => of(answer) });

		expect(await firstValueFrom(run(true) as Observable<boolean>)).toBe(false);
	});
});

/** With the real router and dialog, since the answer of the API ends a question that is still open. */
describe('leaveImportGuard while the batch is being sent (FR-068)', () => {
	@Component({ template: '' })
	class SendingPage {
		readonly hasPendingImport = signal(true);
		readonly importing = signal(true);
		readonly importEnded = new Subject<boolean>();
	}

	@Component({ template: '' })
	class OtherPage {}

	let page: SendingPage;
	let router: Router;
	let leaving: Promise<boolean>;

	const question = () => document.querySelector('mat-dialog-container');
	const texts = (selector: string) =>
		Array.from(question()?.querySelectorAll(selector) ?? []).map((item) => item.textContent?.trim());

	function answer(label: string) {
		Array.from(question()!.querySelectorAll('button'))
			.find((button) => button.textContent?.trim() === label)!
			.click();
	}

	beforeEach(async () => {
		TestBed.configureTestingModule({
			providers: [
				provideRouter([
					{ path: 'import', component: SendingPage, canDeactivate: [leaveImportGuard] },
					{ path: 'accounts', component: OtherPage },
				]),
				{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
			],
		});
		router = TestBed.inject(Router);
		const harness = await RouterTestingHarness.create();
		page = await harness.navigateByUrl('/import', SendingPage);
		leaving = router.navigateByUrl('/accounts');
		await vi.waitFor(() => expect(question()).not.toBeNull());
		TestBed.tick();
	});

	afterEach(() => TestBed.inject(MatDialog).closeAll());

	it('should say that leaving does not cancel what was sent, instead of asking to discard it', () => {
		expect(texts('h2')).toEqual(['Sair da importação?']);
		expect(texts('mat-dialog-content')).toEqual([
			'As transações já foram enviadas, e sair não cancela o registro. O resultado aparece numa mensagem.',
		]);
		expect(texts('button')).toEqual(['Sair', 'Ficar']);
	});

	it.each([
		['Sair', true, '/accounts'],
		['Ficar', false, '/import'],
	])('should follow the answer "%s"', async (label, left, url) => {
		answer(label);

		expect(await leaving).toBe(left);
		expect(router.url).toBe(url);
	});

	it.each([
		['go where the person chose when the batch is registered', true, '/accounts'],
		['stay when it is refused', false, '/import'],
	])('should close the open question and %s', async (_, registered, url) => {
		page.importEnded.next(registered);

		expect(await leaving).toBe(registered);
		expect(router.url).toBe(url);
		await vi.waitFor(() => expect(question()).toBeNull());
	});

	it('should not hold the person on the finished import when it is registered while the dialog closes after "Ficar"', async () => {
		answer('Ficar');
		page.importEnded.next(true);

		expect(await leaving).toBe(true);
		expect(router.url).toBe('/accounts');
	});
});

/** With the app's navigation and the real dialog, since what is under test is where the browser's buttons lead. */
describe('leaveImportGuard with the "Voltar" of the browser', () => {
	@Component({ template: '' })
	class ChosenFilePage {
		readonly hasPendingImport = signal(true);
		readonly importing = signal(false);
		readonly importEnded = new Subject<boolean>();
	}

	@Component({ template: '' })
	class OtherPage {}

	let page: ChosenFilePage;
	let router: Router;
	let location: Location;

	const questions = () => document.querySelectorAll('mat-dialog-container');

	/**
	 * The router takes the change of the address in a timeout, and the dialog comes and goes after it. `whenStable()`
	 * does not serve here: a navigation that waits for the answer keeps the app unstable.
	 */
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
		Array.from(questions()[0].querySelectorAll('button'))
			.find((button) => button.textContent?.trim() === label)!
			.click();
		await settle();
	}

	afterEach(() => TestBed.inject(MatDialog).closeAll());

	beforeEach(async () => {
		TestBed.configureTestingModule({
			providers: [
				provideNavigation([
					{ path: 'reports', component: OtherPage },
					{ path: 'accounts', component: OtherPage },
					{ path: 'import', component: ChosenFilePage, canDeactivate: [leaveImportGuard] },
				]),
				{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
			],
		});
		router = TestBed.inject(Router);
		location = TestBed.inject(Location);
		// Without it, the router does not hear the buttons of the browser.
		router.initialNavigation();
		const harness = await RouterTestingHarness.create();
		for (const address of ['/reports', '/accounts']) await harness.navigateByUrl(address);
		page = await harness.navigateByUrl('/import', ChosenFilePage);
	});

	it('should ask only once when it is pressed again with the question open', async () => {
		await back();
		await back();

		expect(questions()).toHaveLength(1);
	});

	it('should go as many pages back as it was pressed when the import is discarded', async () => {
		await back();
		await back();

		await answer('Descartar');

		expect(router.url).toBe('/reports');
		expect(location.path()).toBe('/reports');
	});

	it('should stay on the import when the discard is refused, and go to the page before the next time', async () => {
		await back();
		await back();

		await answer('Continuar importando');

		expect(location.path()).toBe('/import');
		expect(questions()).toHaveLength(0);
		await back();
		await answer('Descartar');
		expect(location.path()).toBe('/accounts');
	});

	it('should close the question when "Avançar" brings the import back', async () => {
		await back();

		location.forward();
		await settle();

		expect(questions()).toHaveLength(0);
		expect(router.url).toBe('/import');
		expect(location.path()).toBe('/import');
	});

	it('should stay on the import when it reaches an earlier visit to it, and go on from there', async () => {
		page.hasPendingImport.set(false);
		await router.navigateByUrl('/accounts');
		await router.navigateByUrl('/import');
		await back();
		await back();

		expect(questions()).toHaveLength(0);
		expect(router.url).toBe('/import');
		await back();
		await answer('Descartar');
		expect(location.path()).toBe('/accounts');
	});

	it('should go to the page before after the API refuses the import with the question open', async () => {
		await back();
		await back();

		page.importEnded.next(false);
		await settle();

		expect(location.path()).toBe('/import');
		await back();
		await answer('Descartar');
		expect(location.path()).toBe('/accounts');
	});

	describe('with the dialog of a layout open', () => {
		@Component({ template: '<h2 mat-dialog-title>Novo layout</h2><input />', imports: [MatDialogModule] })
		class LayoutForm implements FormDialog {
			readonly name = signal('');
			readonly unsaved = unsavedChanges(() => this.name());
		}

		const titles = () => Array.from(questions()).map((dialog) => dialog.querySelector('h2')!.textContent?.trim());

		beforeEach(async () => {
			TestBed.inject(MatDialog).open(LayoutForm, FORM_DIALOG).componentInstance.name.set('Nubank');
			await settle();
			await back();
		});

		afterEach(() => TestBed.inject(MatDialog).openDialogs.forEach((dialog) => dialog.close('')));

		it('should ask once for the import and the layout, and close both dialogs on leaving', async () => {
			expect(titles()).toEqual(['Novo layout', 'Descartar a importação?']);

			TestBed.inject(MatDialog).openDialogs.at(-1)!.close(true);
			await settle();

			expect(titles()).toEqual([]);
			expect(location.path()).toBe('/accounts');
		});

		it('should take the place of the question of Esc', async () => {
			TestBed.inject(MatDialog).openDialogs.at(-1)!.close(false);
			await settle();
			document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 27, bubbles: true }));
			await settle();
			expect(titles()).toEqual(['Novo layout', 'Fechar sem salvar?']);

			await back();

			expect(titles()).toEqual(['Novo layout', 'Descartar a importação?']);
		});

		it('should keep the layout as it was when the discard is refused', async () => {
			TestBed.inject(MatDialog).openDialogs.at(-1)!.close(false);
			await settle();

			expect(titles()).toEqual(['Novo layout']);
			expect(location.path()).toBe('/import');
		});

		it('should go back to the field when the discard is refused, even with the focus already lost', async () => {
			TestBed.inject(MatDialog).openDialogs.at(-1)!.close(false);
			await settle();
			const input = document.querySelector<HTMLInputElement>('mat-dialog-container input')!;
			input.focus();
			// As a second "Voltar" does, by closing the question that had the focus.
			input.blur();
			await back();

			TestBed.inject(MatDialog).openDialogs.at(-1)!.close(false);
			await settle();

			expect(document.activeElement).toBe(input);
		});
	});

	it('should ask for "Avançar" too', async () => {
		page.hasPendingImport.set(false);
		await router.navigateByUrl('/reports');
		await back();

		location.forward();
		await settle();

		expect(questions()).toHaveLength(1);
		await answer('Descartar');
		expect(location.path()).toBe('/reports');
	});

	it('should follow it when the question came from the menu', async () => {
		router.navigateByUrl('/reports');
		await settle();
		await back();

		await answer('Descartar');

		expect(location.path()).toBe('/accounts');
	});
});
