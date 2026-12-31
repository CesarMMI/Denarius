import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ConfirmDialog, ConfirmDialogData } from './confirm-dialog';

describe('ConfirmDialog', () => {
	let dialogRef: MatDialogRef<ConfirmDialog, boolean>;

	async function open(data: ConfirmDialogData) {
		dialogRef = TestBed.inject(MatDialog).open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data });
		await dialogRef.afterOpened().toPromise();
		TestBed.tick();
	}

	/** The actions from left to right, each with its kind of button. */
	function actions() {
		return Array.from(document.querySelectorAll('mat-dialog-actions button'), (action) => [
			action.textContent?.trim(),
			['primary', 'secondary', 'danger'].find((kind) => action.classList.contains(kind)),
		]);
	}

	function button(label: string) {
		return Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-actions button')).find(
			(candidate) => candidate.textContent?.trim() === label,
		)!;
	}

	// jsdom lays nothing out, and the CDK only focuses what takes up room.
	beforeEach(() => {
		vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
	});

	afterEach(() => {
		TestBed.inject(MatDialog).closeAll();
		vi.restoreAllMocks();
	});

	it('should show the title, the text and the two actions', async () => {
		await open({
			title: 'Importar 297 transações na conta Nubank?',
			message: 'Entradas: R$ 1,00. Saídas: R$ 2,00.',
			confirmLabel: 'Importar',
		});

		expect(document.querySelector('h2')?.textContent).toBe('Importar 297 transações na conta Nubank?');
		expect(document.querySelector('mat-dialog-content')?.textContent?.trim()).toBe('Entradas: R$ 1,00. Saídas: R$ 2,00.');
		expect(button('Cancelar')).toBeTruthy();
		expect(button('Importar')).toBeTruthy();
	});

	it('should have no text area without a message', async () => {
		await open({ title: 'Descartar a importação?', confirmLabel: 'Descartar' });

		expect(document.querySelector('mat-dialog-content')).toBeNull();
	});

	it('should show the warning under the message', async () => {
		await open({
			title: 'Importar 297 transações na conta Nubank?',
			message: 'Entradas: R$ 1,00. Saídas: R$ 2,00.',
			warning: 'A definição de leitura não está salva como layout.',
			confirmLabel: 'Importar',
		});

		const content = document.querySelector('mat-dialog-content')!;
		const warning = content.querySelector('.warning')!;
		expect(warning.textContent?.trim()).toBe('A definição de leitura não está salva como layout.');
		expect(content.textContent?.trim().startsWith('Entradas: R$ 1,00. Saídas: R$ 2,00.')).toBe(true);
		expect(content.textContent?.indexOf('Saídas')).toBeLessThan(content.textContent!.indexOf('A definição'));
	});

	it('should show the warning even without a message', async () => {
		await open({ title: 'Importar?', warning: 'Um aviso.', confirmLabel: 'Importar' });

		expect(document.querySelector('mat-dialog-content .warning')?.textContent?.trim()).toBe('Um aviso.');
	});

	it('should have no warning when none is given', async () => {
		await open({ title: 'Importar?', message: 'Um texto.', confirmLabel: 'Importar' });

		expect(document.querySelector('.warning')).toBeNull();
		expect(document.querySelector('mat-dialog-content')?.textContent?.trim()).toBe('Um texto.');
	});

	it('should name the action that gives up as asked', async () => {
		await open({ title: 'Sair da importação?', stayLabel: 'Ficar', confirmLabel: 'Sair' });
		const closed = dialogRef.afterClosed().toPromise();

		expect(button('Cancelar')).toBeUndefined();
		button('Ficar').click();

		expect(await closed).toBe(false);
	});

	it('should put the answer that stays last, as the main one, with the focus on it', async () => {
		await open({ title: 'Sair da importação?', stayLabel: 'Ficar', confirmLabel: 'Sair' });

		expect(actions()).toEqual([
			['Sair', 'secondary'],
			['Ficar', 'primary'],
		]);
		expect(document.activeElement).toBe(button('Ficar'));
	});

	it('should put the confirmation last, as the main one, with the focus on "Cancelar"', async () => {
		await open({ title: 'Importar?', confirmLabel: 'Importar' });

		expect(actions()).toEqual([
			['Cancelar', 'secondary'],
			['Importar', 'primary'],
		]);
		expect(document.activeElement).toBe(button('Cancelar'));
	});

	it('should close with true when the answer that leaves is chosen', async () => {
		await open({ title: 'Sair da importação?', stayLabel: 'Ficar', confirmLabel: 'Sair' });
		const closed = dialogRef.afterClosed().toPromise();

		button('Sair').click();

		expect(await closed).toBe(true);
	});

	it('should close with true when confirmed', async () => {
		await open({ title: 'Descartar a importação?', confirmLabel: 'Descartar' });
		const closed = dialogRef.afterClosed().toPromise();

		button('Descartar').click();

		expect(await closed).toBe(true);
	});

	it('should close with false when cancelled', async () => {
		await open({ title: 'Descartar a importação?', confirmLabel: 'Descartar' });
		const closed = dialogRef.afterClosed().toPromise();

		button('Cancelar').click();

		expect(await closed).toBe(false);
	});
});
