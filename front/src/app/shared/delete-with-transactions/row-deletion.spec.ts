import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { Mock } from 'vitest';
import { provideLocale } from '../../core/providers/locale.providers';
import { LateChanges } from '../late-changes/late-changes';
import { rowDeletion } from './row-deletion';
import { TransactionsChoice } from './transactions-choice';

registerLocaleData(localePt);

const lazer = { id: 'lazer', name: 'Lazer', canDelete: false };
const mercado = { id: 'mercado', name: 'Mercado', canDelete: false };
const vazia = { id: 'vazia', name: 'Vazia', canDelete: true };

/** The requests of the page, each answered by the test. */
const requests = {
	delete: vi.fn<(id: string, choice?: TransactionsChoice) => Subject<unknown>>(),
	count: vi.fn<(id: string) => Subject<number>>(),
	listAll: vi.fn<() => Subject<{ id: string; name: string }[]>>(),
};
const list = { query: signal<unknown>('a'), reload: vi.fn(), reloading: signal(false) };
const forget = vi.fn();
const restore = vi.fn();

@Component({ template: `<button #reload>Recarregar</button><button #row>Excluir</button>` })
class HostPage {
	private readonly reload = viewChild.required('reload', { read: ElementRef });
	readonly row = viewChild.required<ElementRef<HTMLElement>>('row');
	readonly deletion = rowDeletion({
		list,
		selection: { forget },
		reloadButton: this.reload,
		delete: requests.delete,
		countTransactions: requests.count,
		listAll: requests.listAll,
		restore,
		noun: 'categoria',
		moveWarning: 'Os gastos mudam.',
		deleteWarning: 'Os saldos mudam.',
	});
}

@Component({ template: '' })
class OtherPage {}

describe('rowDeletion', () => {
	let fixture: ComponentFixture<HostPage>;
	let host: HostPage;
	let snackBar: { open: ReturnType<typeof vi.fn> };
	let undo: Subject<void>;

	beforeEach(() => {
		// jsdom lays nothing out, and the CDK only focuses what takes up room.
		vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
		vi.clearAllMocks();
		requests.delete.mockImplementation(() => new Subject());
		requests.count.mockImplementation(() => new Subject());
		requests.listAll.mockImplementation(() => new Subject());
		list.query.set('a');
		undo = new Subject<void>();
		snackBar = { open: vi.fn().mockReturnValue({ onAction: () => undo }) };
		TestBed.configureTestingModule({
			providers: [
				provideLocale(),
				provideRouter([{ path: 'other', component: OtherPage }]),
				{ provide: MatSnackBar, useValue: snackBar },
			],
		});
		fixture = TestBed.createComponent(HostPage);
		host = fixture.componentInstance;
		document.body.appendChild(fixture.nativeElement);
		TestBed.tick();
	});

	afterEach(() => {
		TestBed.inject(MatDialog).closeAll();
		vi.restoreAllMocks();
	});

	/** Lets the dialog render, move the focus and finish closing. */
	async function settle() {
		TestBed.tick();
		await new Promise((resolve) => setTimeout(resolve, 200));
		TestBed.tick();
	}

	function last<T>(mock: { mock: { results: { value: unknown }[] } }) {
		return mock.mock.results.at(-1)!.value as Subject<T>;
	}

	function answer<T>(subject: Subject<T>, value: T) {
		subject.next(value);
		subject.complete();
	}

	function refusal(status: number, detail?: string) {
		return new HttpErrorResponse({ status, error: detail ? { detail } : null });
	}

	function deleting() {
		return [...host.deletion.deleting()];
	}

	function dialog() {
		return document.querySelector<HTMLElement>('mat-dialog-container');
	}

	function dialogButton(label: string) {
		return Array.from(dialog()!.querySelectorAll('button')).find((b) => b.textContent!.trim() === label)!;
	}

	function answerPreparation(count = 3, rows = [lazer, mercado, vazia]) {
		answer(last<number>(requests.count), count);
		answer(last<{ id: string; name: string }[]>(requests.listAll), rows);
	}

	/** "Excluir" on a row with transactions, until the dialog is open. */
	async function openDialog(rows = [lazer, mercado, vazia]) {
		host.row().nativeElement.focus();
		host.deletion.delete(lazer);
		answerPreparation(3, rows);
		await settle();
		expect(dialog()).not.toBeNull();
	}

	async function confirmDeletingAll() {
		dialog()!.querySelectorAll<HTMLInputElement>('mat-radio-button input')[1]?.click();
		TestBed.tick();
		dialogButton('Excluir tudo').click();
		await settle();
	}

	function lastMessage() {
		return snackBar.open.mock.lastCall;
	}

	describe('a row without transactions (FR-027)', () => {
		it('should delete it at once, without a choice, reload and offer to undo', () => {
			host.deletion.delete(vazia);

			expect(requests.delete).toHaveBeenCalledExactlyOnceWith('vazia');
			expect(requests.count).not.toHaveBeenCalled();
			expect(deleting()).toEqual(['vazia']);

			answer(last(requests.delete), null);

			expect(forget).toHaveBeenCalledExactlyOnceWith('vazia');
			expect(list.reload).toHaveBeenCalledOnce();
			expect(lastMessage()).toEqual(['Categoria "Vazia" excluída.', 'Desfazer', { duration: 10000 }]);
			// It stays blocked until it leaves the list.
			expect(deleting()).toEqual(['vazia']);

			undo.next();
			expect(restore).toHaveBeenCalledExactlyOnceWith(vazia);
		});

		it('should not ask twice for the same row', () => {
			host.deletion.delete(vazia);
			host.deletion.delete(vazia);

			expect(requests.delete).toHaveBeenCalledOnce();
		});

		it.each([
			[500, undefined, 'Não foi possível excluir a categoria.'],
			[500, 'Ocorreu um erro interno.', 'Ocorreu um erro interno.'],
		])('should show the error and free the row on a %i (%s)', (status, detail, message) => {
			host.deletion.delete(vazia);
			last(requests.delete).error(refusal(status, detail));

			expect(lastMessage()).toEqual([message, 'Fechar', { duration: 5000 }]);
			expect(deleting()).toEqual([]);
			expect(list.reload).not.toHaveBeenCalled();
		});

		it('should also reload when the row no longer exists (FR-032)', () => {
			host.deletion.delete(vazia);
			last(requests.delete).error(refusal(404, 'Categoria não encontrada.'));

			expect(lastMessage()).toEqual(['Categoria não encontrada.', 'Fechar', { duration: 5000 }]);
			expect(list.reload).toHaveBeenCalledOnce();
		});
	});

	describe('a row with transactions', () => {
		it('should count the transactions and read the destinations before opening the dialog (FR-028, SC-013)', async () => {
			host.deletion.delete(lazer);

			expect(requests.count).toHaveBeenCalledExactlyOnceWith('lazer');
			expect(requests.listAll).toHaveBeenCalledOnce();
			expect(deleting()).toEqual(['lazer']);
			await settle();
			expect(dialog()).toBeNull();

			answerPreparation(1234);
			await settle();

			expect(dialog()!.textContent).toContain('Excluir a categoria Lazer?');
			expect(dialog()!.textContent).toContain('1.234 transações');
			expect(dialog()!.textContent).toContain('Os gastos mudam.');
			expect(document.getElementById(dialog()!.getAttribute('aria-describedby')!)!.textContent).toContain('1.234');
			expect(deleting()).toEqual([]);
			expect(requests.delete).not.toHaveBeenCalled();
		});

		it('should offer every destination but the row itself (FR-029)', async () => {
			await openDialog();

			dialog()!.querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
			await settle();

			expect(Array.from(document.querySelectorAll('mat-option'), (o) => o.textContent!.trim())).toEqual([
				'Mercado',
				'Vazia',
			]);
		});

		it('should offer no destination when it is the only one (scenario 14)', async () => {
			await openDialog([lazer]);

			expect(dialog()!.textContent).toContain('Não há outra categoria para onde mover as transações.');
		});

		it.each([
			['the count', () => last(requests.count).error(refusal(0))],
			['the destinations', () => last(requests.listAll).error(refusal(500, 'Detalhe.'))],
		])('should say it when %s can not be read, without a dialog (scenario 16)', async (_, fail) => {
			host.deletion.delete(lazer);
			fail();
			await settle();

			expect(lastMessage()).toEqual([
				'Não foi possível buscar as transações da categoria. Tente novamente.',
				'Fechar',
				{ duration: 5000 },
			]);
			expect(dialog()).toBeNull();
			expect(deleting()).toEqual([]);
			expect(requests.delete).not.toHaveBeenCalled();
		});
	});

	describe('confirming in the dialog', () => {
		it('should move the transactions, reload and say where they went, without undo (FR-031)', async () => {
			await openDialog();
			dialog()!.querySelector<HTMLElement>('.mat-mdc-select-trigger')!.click();
			await settle();
			document.querySelector<HTMLElement>('mat-option')!.click();
			await settle();

			dialogButton('Mover e excluir').click();
			expect(requests.delete).toHaveBeenCalledExactlyOnceWith('lazer', { moveTransactionsTo: 'mercado' });
			answer(last(requests.delete), null);
			await settle();

			expect(dialog()).toBeNull();
			expect(lastMessage()).toEqual([
				'Categoria excluída. Transações movidas para Mercado.',
				undefined,
				{ duration: 3000 },
			]);
			expect(forget).toHaveBeenCalledExactlyOnceWith('lazer');
			expect(list.reload).toHaveBeenCalledOnce();
			expect(deleting()).toEqual(['lazer']);
			expect(document.activeElement!.textContent).toBe('Recarregar');
		});

		it('should delete the transactions along (scenario 13)', async () => {
			await openDialog();

			await confirmDeletingAll();
			expect(requests.delete).toHaveBeenCalledExactlyOnceWith('lazer', { deleteTransactions: true });
			answer(last(requests.delete), null);
			await settle();

			expect(lastMessage()).toEqual(['Categoria e transações excluídas.', undefined, { duration: 3000 }]);
		});

		it.each([
			[0, undefined, 'Não foi possível excluir a categoria.'],
			[500, 'Ocorreu um erro interno.', 'Ocorreu um erro interno.'],
		])(
			'should stay open after a failure (%i) and reload once it is closed (scenario 17)',
			async (status, detail, message) => {
				await openDialog();
				await confirmDeletingAll();
				last(requests.delete).error(refusal(status, detail));
				await settle();

				expect(lastMessage()).toEqual([message, 'Fechar', { duration: 5000 }]);
				expect(dialog()).not.toBeNull();
				expect(list.reload).not.toHaveBeenCalled();

				dialogButton('Cancelar').click();
				await settle();

				expect(list.reload).toHaveBeenCalledOnce();
				expect(document.activeElement!.textContent).toBe('Recarregar');
				expect(deleting()).toEqual([]);
			},
		);

		it('should not reload twice when it works after a failure', async () => {
			await openDialog();
			await confirmDeletingAll();
			last(requests.delete).error(refusal(500));
			await settle();
			dialogButton('Excluir tudo').click();
			answer(last(requests.delete), null);
			await settle();

			expect(list.reload).toHaveBeenCalledOnce();
			expect(dialog()).toBeNull();
		});

		it.each([
			[400, 'Categoria de destino não encontrada.', 'Categoria de destino não encontrada. Nada foi excluído nem movido.'],
			[400, undefined, 'Não foi possível excluir a categoria.'],
			[404, 'Categoria não encontrada.', 'A categoria já tinha sido excluída. Confira as transações.'],
		])(
			'should close, reload and explain when the screen is out of date (%i, scenario 18)',
			async (status, detail, message) => {
				await openDialog();
				await confirmDeletingAll();
				last(requests.delete).error(refusal(status, detail));
				await settle();

				expect(dialog()).toBeNull();
				expect(lastMessage()).toEqual([message, 'Fechar', { duration: 5000 }]);
				expect(list.reload).toHaveBeenCalledOnce();
				expect(document.activeElement!.textContent).toBe('Recarregar');
				expect(deleting()).toEqual([]);
				expect(forget).not.toHaveBeenCalled();
			},
		);
	});

	describe('giving up (scenario 15)', () => {
		it('should send nothing, keep the list and go back to the row', async () => {
			await openDialog();

			dialogButton('Cancelar').click();
			await settle();

			expect(requests.delete).not.toHaveBeenCalled();
			expect(list.reload).not.toHaveBeenCalled();
			expect(snackBar.open).not.toHaveBeenCalled();
			expect(document.activeElement).toBe(host.row().nativeElement);
		});
	});

	describe('a list out of date (FR-033, scenario 19)', () => {
		it('should open the dialog when the API refuses because of transactions the list did not show', async () => {
			host.deletion.delete(vazia);
			last(requests.delete).error(refusal(400, 'Não é possível excluir.'));

			expect(snackBar.open).not.toHaveBeenCalled();
			expect(requests.count).toHaveBeenCalledExactlyOnceWith('vazia');
			expect(deleting()).toEqual(['vazia']);

			answerPreparation(1);
			await settle();
			expect(dialog()!.textContent).toContain('Excluir a categoria Vazia?');
			expect(dialog()!.textContent).toContain('1 transação,');
		});

		it('should delete at once, offering to undo, when there are no transactions left', async () => {
			host.deletion.delete(lazer);
			answerPreparation(0);

			expect(requests.delete).toHaveBeenCalledExactlyOnceWith('lazer');
			expect(deleting()).toEqual(['lazer']);
			answer(last(requests.delete), null);
			await settle();

			expect(dialog()).toBeNull();
			expect(lastMessage()).toEqual(['Categoria "Lazer" excluída.', 'Desfazer', { duration: 10000 }]);
		});

		it('should show the error, without going round again, when the API refuses even so', () => {
			host.deletion.delete(vazia);
			last(requests.delete).error(refusal(400, 'Não é possível excluir.'));
			answerPreparation(0);
			expect(requests.delete).toHaveBeenCalledTimes(2);
			last(requests.delete).error(refusal(400, 'Não é possível excluir.'));

			expect(lastMessage()).toEqual(['Não é possível excluir.', 'Fechar', { duration: 5000 }]);
			expect(requests.count).toHaveBeenCalledOnce();
			expect(deleting()).toEqual([]);
		});

		it('should show the error, not the dialog, when something else was done meanwhile', () => {
			host.deletion.delete(vazia);
			host.deletion.cancel();
			last(requests.delete).error(refusal(400, 'Não é possível excluir.'));

			expect(requests.count).not.toHaveBeenCalled();
			expect(lastMessage()).toEqual(['Não é possível excluir.', 'Fechar', { duration: 5000 }]);
			expect(deleting()).toEqual([]);
		});
	});

	describe('cancelling the preparation (FR-028)', () => {
		async function expectCancelled(count: Subject<number>, listAll: Subject<unknown>) {
			expect(count.observed).toBe(false);
			expect(listAll.observed).toBe(false);
			await settle();
			expect(dialog()).toBeNull();
			expect(snackBar.open).not.toHaveBeenCalled();
		}

		it.each<[string, () => unknown]>([
			['another action of the page', () => host.deletion.cancel()],
			['a new filter or sort', () => (list.query.set('b'), TestBed.tick())],
			['another page asked for', () => TestBed.inject(Router).navigateByUrl('/other')],
			['the page left', () => fixture.destroy()],
		])('should not open the dialog after %s', async (_, act) => {
			host.deletion.delete(lazer);
			const [count, listAll] = [last<number>(requests.count), last(requests.listAll)];

			await act();

			await expectCancelled(count, listAll);
			expect(deleting()).toEqual([]);
		});

		it('should give up the first row when another one is deleted', async () => {
			host.deletion.delete(lazer);
			const [count, listAll] = [last<number>(requests.count), last(requests.listAll)];

			host.deletion.delete(mercado);

			await expectCancelled(count, listAll);
			expect(deleting()).toEqual(['mercado']);
			answerPreparation();
			await settle();
			expect(dialog()!.textContent).toContain('Excluir a categoria Mercado?');
		});

		it('should give it up when another deletion reloads the list', async () => {
			host.deletion.delete(vazia);
			const deletion = last(requests.delete);
			host.deletion.delete(lazer);
			const [count, listAll] = [last<number>(requests.count), last(requests.listAll)];

			answer(deletion, null);

			expect(count.observed).toBe(false);
			expect(listAll.observed).toBe(false);
			expect(deleting()).toEqual(['vazia']);
		});

		it('should give it up when an earlier deletion is undone, before the row is restored', async () => {
			host.deletion.delete(vazia);
			answer(last(requests.delete), null);
			host.deletion.delete(lazer);
			const [count, listAll] = [last<number>(requests.count), last(requests.listAll)];

			undo.next();

			expect(restore).toHaveBeenCalledExactlyOnceWith(vazia);
			expect(count.observed).toBe(false);
			expect(listAll.observed).toBe(false);
			expect(deleting()).toEqual(['vazia']);
			await settle();
			expect(dialog()).toBeNull();
		});

		it('should go on when a reload that was already loading at the click lands', async () => {
			list.reloading.set(true);
			host.deletion.delete(lazer);

			list.reloading.set(false);
			TestBed.tick();
			answerPreparation();
			await settle();

			expect(dialog()).not.toBeNull();
		});
	});

	describe('leaving the page with "Voltar"', () => {
		it('should send nothing when the dialog was only open', async () => {
			await openDialog();

			TestBed.inject(MatDialog).closeAll();
			fixture.destroy();
			await settle();

			expect(requests.delete).not.toHaveBeenCalled();
			expect(list.reload).not.toHaveBeenCalled();
		});

		it.each<[string, (request: Subject<unknown>) => void, string]>([
			['the outcome', (request) => answer(request, null), 'Categoria e transações excluídas.'],
			['the error', (request) => request.error(refusal(500)), 'Não foi possível excluir a categoria.'],
			[
				'that it was gone',
				(request) => request.error(refusal(404)),
				'A categoria já tinha sido excluída. Confira as transações.',
			],
		])('should only show %s of a deletion already sent', async (_, finish, message) => {
			await openDialog();
			await confirmDeletingAll();
			TestBed.inject(MatDialog).closeAll();
			fixture.destroy();
			await settle();

			finish(last(requests.delete));

			expect(lastMessage()![0]).toBe(message);
			expect(list.reload).not.toHaveBeenCalled();
		});

		describe('what the open page is told (002 FR-048)', () => {
			let landed: Mock<() => void>;

			beforeEach(() => {
				landed = vi.fn<() => void>();
				TestBed.inject(LateChanges).landed.subscribe(landed);
			});

			it('should tell it, once, of a deletion at once accepted after leaving', () => {
				host.deletion.delete(vazia);
				fixture.destroy();
				expect(landed).not.toHaveBeenCalled();

				answer(last(requests.delete), null);

				expect(landed).toHaveBeenCalledOnce();
				expect(list.reload).not.toHaveBeenCalled();
			});

			it('should tell it, once, of a deletion of the dialog accepted after leaving', async () => {
				await openDialog();
				await confirmDeletingAll();
				TestBed.inject(MatDialog).closeAll();
				fixture.destroy();
				await settle();

				answer(last(requests.delete), null);

				expect(landed).toHaveBeenCalledOnce();
			});

			it.each([400, 404, 500, 0])('should not tell it of a deletion that failed (%i)', (status) => {
				host.deletion.delete(vazia);
				fixture.destroy();

				last(requests.delete).error(refusal(status));

				expect(landed).not.toHaveBeenCalled();
			});

			it('should not tell anyone while its page is open', () => {
				host.deletion.delete(vazia);

				answer(last(requests.delete), null);

				expect(list.reload).toHaveBeenCalledOnce();
				expect(landed).not.toHaveBeenCalled();
			});
		});

		it('should reload when the request fails after the dialog closed on this same page', async () => {
			await openDialog();
			await confirmDeletingAll();
			TestBed.inject(MatDialog).closeAll();
			await settle();
			expect(list.reload).not.toHaveBeenCalled();

			last(requests.delete).error(refusal(500));

			expect(list.reload).toHaveBeenCalledOnce();
		});
	});
});
