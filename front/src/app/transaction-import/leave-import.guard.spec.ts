import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom, isObservable, NEVER, Observable, of, Subject } from 'rxjs';
import { ConfirmDialog } from './components/confirm-dialog/confirm-dialog';
import { leaveImportGuard } from './leave-import.guard';
import { ImportPage } from './pages/import-page/import-page';

describe('leaveImportGuard', () => {
	let dialog: { open: ReturnType<typeof vi.fn> };

	function run(hasPendingImport: boolean) {
		const page = {
			hasPendingImport: () => hasPendingImport,
			importing: () => false,
			importEnded: NEVER,
		} as unknown as ImportPage;
		return TestBed.runInInjectionContext(() => leaveImportGuard(page, ...(Array(3).fill(null) as [never, never, never])));
	}

	beforeEach(() => {
		dialog = { open: vi.fn().mockReturnValue({ afterClosed: () => of(true) }) };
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
		expect(config.data).toEqual({ title: 'Descartar a importação?', confirmLabel: 'Descartar' });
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
		expect(texts('button')).toEqual(['Ficar', 'Sair']);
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
