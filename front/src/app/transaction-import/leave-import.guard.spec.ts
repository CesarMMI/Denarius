import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom, isObservable, Observable, of } from 'rxjs';
import { ConfirmDialog } from './components/confirm-dialog/confirm-dialog';
import { leaveImportGuard } from './leave-import.guard';
import { ImportPage } from './pages/import-page/import-page';

describe('leaveImportGuard', () => {
	let dialog: { open: ReturnType<typeof vi.fn> };

	function run(hasPendingImport: boolean) {
		const page = { hasPendingImport: () => hasPendingImport } as ImportPage;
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
