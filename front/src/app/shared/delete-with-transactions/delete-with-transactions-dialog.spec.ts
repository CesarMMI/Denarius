import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of, Subject } from 'rxjs';
import { provideLocale } from '../../core/providers/locale.providers';
import {
	DELETE_WITH_TRANSACTIONS_DESCRIPTION,
	DeleteWithTransactionsDialog,
	DeleteWithTransactionsDialogData,
} from './delete-with-transactions-dialog';
import { isDisabled } from '../button/testing/is-disabled';

registerLocaleData(localePt);

describe('DeleteWithTransactionsDialog', () => {
	const MOVE = 'Mover para outra categoria';
	const DELETE = 'Excluir as transações também';
	const moveWarning = 'Os gastos mudam.';
	const deleteWarning = 'Os saldos e os relatórios mudam.';
	const mercado = { id: 'mercado', name: 'Mercado' };
	const saude = { id: 'saude', name: 'Saúde' };

	let ref: MatDialogRef<DeleteWithTransactionsDialog, boolean>;
	let deleteRequest: ReturnType<typeof vi.fn<DeleteWithTransactionsDialogData['delete']>>;
	let closed: ReturnType<typeof vi.fn<(result: boolean | undefined) => void>>;

	async function render(data: Partial<DeleteWithTransactionsDialogData> = {}) {
		// jsdom lays nothing out, and the CDK only focuses what takes up room.
		vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
		deleteRequest = vi.fn<DeleteWithTransactionsDialogData['delete']>(data.delete ?? (() => of(null)));
		closed = vi.fn<(result: boolean | undefined) => void>();
		TestBed.configureTestingModule({ providers: [provideLocale()] });
		ref = TestBed.inject(MatDialog).open(DeleteWithTransactionsDialog, {
			data: {
				noun: 'categoria',
				name: 'Lazer',
				count: 1234,
				destinations: [mercado, saude],
				moveWarning,
				deleteWarning,
				...data,
				delete: deleteRequest,
			},
			ariaDescribedBy: DELETE_WITH_TRANSACTIONS_DESCRIPTION,
		});
		ref.afterClosed().subscribe(closed);
		await settle();
	}

	/** Lets the dialog render, move the focus and finish closing. */
	async function settle() {
		TestBed.tick();
		await new Promise((resolve) => setTimeout(resolve, 200));
		TestBed.tick();
	}

	afterEach(() => {
		TestBed.inject(MatDialog).closeAll();
		vi.restoreAllMocks();
	});

	function dialog() {
		return document.querySelector<HTMLElement>('mat-dialog-container');
	}

	function text() {
		return dialog()!.textContent!.replace(/\s+/g, ' ');
	}

	function button(label: string) {
		return Array.from(dialog()!.querySelectorAll('button')).find((b) => b.textContent!.trim() === label);
	}

	function confirmButton() {
		return dialog()!.querySelector<HTMLButtonElement>('mat-dialog-actions button:last-child')!;
	}

	function options() {
		return Array.from(dialog()!.querySelectorAll('mat-radio-button'), (option) => ({
			label: option.textContent!.trim(),
			input: option.querySelector('input')!,
		}));
	}

	function field() {
		return dialog()!.querySelector<HTMLElement>('mat-form-field');
	}

	function select() {
		return dialog()!.querySelector<HTMLElement>('mat-select');
	}

	function warning() {
		return dialog()!.querySelector<HTMLElement>('p[aria-live="polite"]')!.textContent!.trim();
	}

	async function pick(label: string) {
		options()
			.find((option) => option.label === label)!
			.input.click();
		await settle();
	}

	async function click(target: HTMLElement) {
		target.click();
		await settle();
	}

	async function chooseDestination(name: string) {
		await click(select()!.querySelector<HTMLElement>('.mat-mdc-select-trigger')!);
		await click(
			Array.from(document.querySelectorAll<HTMLElement>('mat-option')).find((o) => o.textContent!.trim() === name)!,
		);
	}

	async function pressEscape() {
		document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
		await settle();
	}

	async function clickOutside() {
		await click(document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!);
	}

	describe('what it says', () => {
		it('should name the category, count its transactions and offer to move them (scenario 11)', async () => {
			await render();

			expect(dialog()!.querySelector('h2')!.textContent!.trim()).toBe('Excluir a categoria Lazer?');
			expect(text()).toContain('Esta categoria tem 1.234 transações, somando todos os meses.');
			expect(text()).toContain('Esta ação não pode ser desfeita.');
			expect(options().map(({ label, input }) => [label, input.checked])).toEqual([
				[MOVE, true],
				[DELETE, false],
			]);
			expect(field()!.textContent).toContain('Categoria de destino');
			expect(select()!.textContent).not.toContain('Mercado');
			expect(confirmButton().textContent!.trim()).toBe('Mover e excluir');
		});

		it('should count a single transaction in the singular', async () => {
			await render({ count: 1 });

			expect(text()).toContain('Esta categoria tem 1 transação, somando todos os meses.');
		});

		it('should speak of the account when that is what is deleted (FR-020)', async () => {
			await render({ noun: 'conta', name: 'Carteira' });

			expect(dialog()!.querySelector('h2')!.textContent!.trim()).toBe('Excluir a conta Carteira?');
			expect(text()).toContain('Esta conta tem 1.234 transações, somando todos os meses.');
			expect(options()[0].label).toBe('Mover para outra conta');
			expect(field()!.textContent).toContain('Conta de destino');

			await click(confirmButton());
			expect(field()!.textContent).toContain('Escolha uma conta de destino');
		});

		it('should show the name as text, never as markup', async () => {
			await render({ name: '<b>Lazer</b>' });

			expect(dialog()!.querySelector('h2')!.textContent!.trim()).toBe('Excluir a categoria <b>Lazer</b>?');
			expect(dialog()!.querySelector('h2 b')).toBeNull();
		});

		it('should offer every destination, in the order given', async () => {
			await render();

			await click(select()!.querySelector<HTMLElement>('.mat-mdc-select-trigger')!);

			expect(Array.from(document.querySelectorAll('mat-option'), (o) => o.textContent!.trim())).toEqual([
				'Mercado',
				'Saúde',
			]);
		});

		it('should warn about each option, in a text that screen readers announce (scenarios 12 and 13)', async () => {
			await render();
			expect(warning()).toBe(moveWarning);

			await pick(DELETE);
			expect(warning()).toBe(deleteWarning);
			expect(field()).toBeNull();
			expect(confirmButton().textContent!.trim()).toBe('Excluir tudo');

			await pick(MOVE);
			expect(warning()).toBe(moveWarning);
			expect(field()).not.toBeNull();
		});

		it('should not warn about moving when there is nothing to warn about', async () => {
			await render({ moveWarning: undefined });
			expect(warning()).toBe('');

			await pick(DELETE);
			expect(warning()).toBe(deleteWarning);
		});

		it('should only offer to delete all when there is nowhere to move to (scenario 14)', async () => {
			await render({ destinations: [] });

			expect(text()).toContain('Não há outra categoria para onde mover as transações.');
			expect(options()).toEqual([]);
			expect(field()).toBeNull();
			expect(warning()).toBe(deleteWarning);

			await click(button('Excluir tudo')!);
			expect(deleteRequest).toHaveBeenCalledExactlyOnceWith({ deleteTransactions: true });
		});

		it('should name the options and describe the dialog to screen readers (FR-030)', async () => {
			await render();

			expect(dialog()!.querySelector('mat-radio-group')!.getAttribute('aria-label')).toBe('O que fazer com as transações');
			const description = document.getElementById(dialog()!.getAttribute('aria-describedby')!)!;
			expect(Array.from(description.querySelectorAll('p'), (p) => p.textContent!.trim())).toEqual([
				'Esta categoria tem 1.234 transações, somando todos os meses.',
				'Esta ação não pode ser desfeita.',
			]);
		});

		it('should confirm with the button of danger, under both names (FR-018)', async () => {
			await render();

			expect(confirmButton().classList).toContain('danger');

			await pick(DELETE);

			expect(confirmButton().textContent!.trim()).toBe('Excluir tudo');
			expect(confirmButton().classList).toContain('danger');
		});

		it('should start with the focus on "Cancelar"', async () => {
			await render();

			expect(document.activeElement).toBe(button('Cancelar'));
		});
	});

	describe('confirming', () => {
		it('should send the destination and close with success once the API accepts (scenario 12)', async () => {
			await render();

			await chooseDestination('Saúde');
			await click(button('Mover e excluir')!);

			expect(deleteRequest).toHaveBeenCalledExactlyOnceWith({ moveTransactionsTo: 'saude' });
			expect(dialog()).toBeNull();
			expect(closed).toHaveBeenCalledExactlyOnceWith(true);
		});

		it('should send only the deletion of the transactions, even with a destination chosen before (scenario 13)', async () => {
			await render();

			await chooseDestination('Saúde');
			await pick(DELETE);
			await click(button('Excluir tudo')!);

			expect(deleteRequest).toHaveBeenCalledExactlyOnceWith({ deleteTransactions: true });
			expect(closed).toHaveBeenCalledExactlyOnceWith(true);
		});

		it('should ask for the destination, focus it and send nothing without one', async () => {
			await render();

			await click(button('Mover e excluir')!);

			expect(field()!.textContent).toContain('Escolha uma categoria de destino');
			expect(document.activeElement).toBe(select());
			expect(deleteRequest).not.toHaveBeenCalled();
			expect(dialog()).not.toBeNull();
		});

		it('should keep the destination and drop the error when going to the other option and back', async () => {
			await render();

			await click(button('Mover e excluir')!);
			await pick(DELETE);
			await pick(MOVE);
			expect(field()!.textContent).not.toContain('Escolha uma categoria de destino');

			await chooseDestination('Mercado');
			await pick(DELETE);
			await pick(MOVE);
			expect(select()!.textContent).toContain('Mercado');
		});

		it('should not confirm with Enter on an option', async () => {
			await render();
			await pick(DELETE);
			const { input } = options()[1];

			// A radio inside a <form> would send it on Enter; jsdom does the same through requestSubmit, so there must be none.
			expect(input.form).toBeNull();
			input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
			await settle();

			expect(deleteRequest).not.toHaveBeenCalled();
			expect(confirmButton().type).toBe('button');
		});
	});

	describe('waiting for the API', () => {
		it('should stay open, with nothing left to use, until the API answers', async () => {
			const response = new Subject<unknown>();
			await render({ delete: () => response });
			await chooseDestination('Mercado');

			await click(confirmButton());

			expect(confirmButton().querySelector('mat-progress-spinner')).not.toBeNull();
			expect(confirmButton().getAttribute('aria-disabled')).toBe('true');
			expect(isDisabled(button('Cancelar'))).toBe(true);
			expect(options().every(({ input }) => input.disabled)).toBe(true);
			expect(select()!.getAttribute('aria-disabled')).toBe('true');

			confirmButton().click();
			button('Cancelar')!.click();
			await pressEscape();
			await clickOutside();
			expect(deleteRequest).toHaveBeenCalledOnce();
			expect(closed).not.toHaveBeenCalled();

			response.next(null);
			response.complete();
			await settle();
			expect(closed).toHaveBeenCalledExactlyOnceWith(true);
		});

		it('should keep the focus on the confirmation, also after a failure, for Tab not to reach the page behind', async () => {
			const response = new Subject<unknown>();
			await render({ destinations: [], delete: () => response });
			await click(confirmButton());

			confirmButton().blur();
			confirmButton().focus();
			expect(document.activeElement).toBe(confirmButton());

			response.error(new Error('failed'));
			await settle();
			expect(document.activeElement).toBe(confirmButton());
		});

		it('should stay open after a failure, with the choice, ready to try again (scenario 17)', async () => {
			let response = new Subject<unknown>();
			await render({ delete: () => (response = new Subject<unknown>()) });
			await chooseDestination('Mercado');
			await click(confirmButton());

			response.error(new Error('failed'));
			await settle();

			expect(closed).not.toHaveBeenCalled();
			expect(dialog()!.querySelector('mat-progress-spinner')).toBeNull();
			expect(select()!.textContent).toContain('Mercado');
			expect(options().every(({ input }) => !input.disabled)).toBe(true);
			expect(isDisabled(button('Cancelar'))).toBe(false);

			await click(button('Mover e excluir')!);
			expect(deleteRequest).toHaveBeenCalledTimes(2);
			expect(deleteRequest).toHaveBeenLastCalledWith({ moveTransactionsTo: 'mercado' });
			response.next(null);
			await settle();
			expect(closed).toHaveBeenCalledExactlyOnceWith(true);
		});

		it('should not take another confirmation while it closes because of the failure', async () => {
			await render({
				destinations: [],
				delete: () => {
					const response = new Subject<unknown>();
					// Only the first one closes it, so that a second confirmation fails the test instead of going on forever.
					if (deleteRequest.mock.calls.length > 1) return response;
					queueMicrotask(() => {
						ref.close(true);
						response.error(new Error('gone'));
						TestBed.tick();
						confirmButton().click();
					});
					return response;
				},
			});

			await click(confirmButton());

			expect(deleteRequest).toHaveBeenCalledOnce();
			expect(closed).toHaveBeenCalledExactlyOnceWith(true);
		});
	});

	describe('giving up (scenario 15)', () => {
		const ways: [string, () => Promise<void>][] = [
			['"Cancelar"', () => click(button('Cancelar')!)],
			['Esc', pressEscape],
			['a click outside', clickOutside],
		];

		it.each(ways)('should close without sending anything on %s', async (_, leave) => {
			await render();

			await leave();

			expect(dialog()).toBeNull();
			expect(closed).toHaveBeenCalledOnce();
			expect(closed.mock.calls[0][0]).toBeFalsy();
			expect(deleteRequest).not.toHaveBeenCalled();
		});

		it.each(ways)('should close again on %s after a failure', async (_, leave) => {
			const response = new Subject<unknown>();
			await render({ destinations: [], delete: () => response });
			await click(confirmButton());
			response.error(new Error('failed'));
			await settle();

			await leave();

			expect(dialog()).toBeNull();
			expect(closed.mock.calls[0][0]).toBeFalsy();
		});
	});
});
