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

	function button(label: string) {
		return Array.from(document.querySelectorAll<HTMLButtonElement>('mat-dialog-actions button')).find(
			(candidate) => candidate.textContent?.trim() === label,
		)!;
	}

	afterEach(() => TestBed.inject(MatDialog).closeAll());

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
		await open({ title: 'Sair da importação?', cancelLabel: 'Ficar', confirmLabel: 'Sair' });
		const closed = dialogRef.afterClosed().toPromise();

		expect(button('Cancelar')).toBeUndefined();
		button('Ficar').click();

		expect(await closed).toBe(false);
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
