import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { RowSaving, rowSaving } from './row-saving';

const FAILED = 'Não foi possível salvar a conta.';

describe('rowSaving', () => {
	let snackBar: { open: ReturnType<typeof vi.fn> };
	let reload: ReturnType<typeof vi.fn<() => void>>;
	let saving: RowSaving;
	let response: Subject<unknown>;

	beforeEach(() => {
		snackBar = { open: vi.fn() };
		reload = vi.fn<() => void>();
		response = new Subject();
		TestBed.configureTestingModule({ providers: [{ provide: MatSnackBar, useValue: snackBar }] });
		saving = TestBed.runInInjectionContext(() => rowSaving({ reload, failed: FAILED }));
	});

	function refusal(detail?: string) {
		return new HttpErrorResponse({ status: 400, error: detail ? { detail } : null });
	}

	describe('save', () => {
		it('should only send the request when it is subscribed, and say nothing until the API answers', () => {
			const save = saving.save(response, 'Conta salva.');
			expect(response.observed).toBe(false);

			save.subscribe();
			expect(response.observed).toBe(true);
			expect(snackBar.open).not.toHaveBeenCalled();
			expect(reload).not.toHaveBeenCalled();
		});

		it('should say that it was done, read the list again and hand the answer over', () => {
			const next = vi.fn();
			saving.save(response, 'Conta salva.').subscribe(next);

			response.next({ id: '1' });

			expect(snackBar.open.mock.calls).toEqual([['Conta salva.', undefined, { duration: 3000 }]]);
			expect(reload).toHaveBeenCalledOnce();
			expect(next).toHaveBeenCalledWith({ id: '1' });
		});

		it('should ask for the message only once the API accepts, before the list is read again', () => {
			const done = vi.fn(() => {
				expect(reload).not.toHaveBeenCalled();
				return { text: 'Conta salva, mas escondida.', duration: 5000 };
			});
			saving.save(response, done).subscribe();
			expect(done).not.toHaveBeenCalled();

			response.next({});

			expect(snackBar.open.mock.calls).toEqual([['Conta salva, mas escondida.', undefined, { duration: 5000 }]]);
			expect(reload).toHaveBeenCalledOnce();
		});

		it.each([
			['the reason the API gives', 'O nome não pode ser vazio.', 'O nome não pode ser vazio.'],
			['the message of the page without one', undefined, FAILED],
		])('should show %s on a refusal, without reading the list, and hand the error over', (_, detail, message) => {
			const error = vi.fn();
			saving.save(response, 'Conta salva.').subscribe({ error });

			response.error(refusal(detail));

			expect(snackBar.open.mock.calls).toEqual([[message, 'Fechar', { duration: 5000 }]]);
			expect(reload).not.toHaveBeenCalled();
			expect(error).toHaveBeenCalledOnce();
		});
	});

	describe('restore', () => {
		it('should send the request at once, and count the ones under way, which may overlap', () => {
			const other = new Subject();
			expect(saving.restoring()).toBe(0);

			saving.restore(response, 'Conta restaurada.');
			saving.restore(other, 'Conta restaurada.');
			expect(saving.restoring()).toBe(2);

			response.next({});
			response.complete();
			expect(saving.restoring()).toBe(1);
			expect(snackBar.open.mock.calls).toEqual([['Conta restaurada.', undefined, { duration: 3000 }]]);
			expect(reload).toHaveBeenCalledOnce();

			other.error(refusal());
			expect(saving.restoring()).toBe(0);
		});

		it('should show a refusal with the message of the page, or with the one given', () => {
			saving.restore(response, 'Conta restaurada.');
			response.error(refusal());
			expect(snackBar.open).toHaveBeenLastCalledWith(FAILED, 'Fechar', { duration: 5000 });

			const other = new Subject();
			saving.restore(other, 'Layout restaurado.', 'Não foi possível restaurar o layout.');
			other.error(refusal());
			expect(snackBar.open).toHaveBeenLastCalledWith('Não foi possível restaurar o layout.', 'Fechar', {
				duration: 5000,
			});
			expect(reload).not.toHaveBeenCalled();
		});
	});

	it('should show the error of another request of the page', () => {
		saving.showError(refusal('Conta não encontrada.'), 'Não foi possível excluir.');
		expect(snackBar.open).toHaveBeenLastCalledWith('Conta não encontrada.', 'Fechar', { duration: 5000 });

		saving.showError(refusal(), 'Não foi possível excluir.');
		expect(snackBar.open).toHaveBeenLastCalledWith('Não foi possível excluir.', 'Fechar', { duration: 5000 });
	});
});
