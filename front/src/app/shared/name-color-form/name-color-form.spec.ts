import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, Subject } from 'rxjs';
import { buildAccount } from '../accounts/account-fixture';
import { buildCategory } from '../categories/category-fixture';
import { NameColor, NameColorForm } from './name-color-form';

const PALETTE = ['#F4511E', '#8E24AA', '#1E88E5'];

describe.each([
	{
		noun: 'conta',
		newTitle: 'Nova conta',
		editTitle: 'Editar conta',
		typed: 'Carteira',
		typedCounter: '8/100',
		item: buildAccount({ id: 'acc-1', name: 'Poupança', color: '#8E24AA' }),
		renamed: 'Poupança da casa',
		customItem: buildAccount({ id: 'acc-2', name: 'Investimentos', color: '#123456' }),
	},
	{
		noun: 'categoria',
		newTitle: 'Nova categoria',
		editTitle: 'Editar categoria',
		typed: 'Mercado',
		typedCounter: '7/100',
		item: buildCategory({ id: 'cat-1', name: 'Lazer', color: '#8E24AA' }),
		renamed: 'Lazer e cultura',
		customItem: buildCategory({ id: 'cat-2', name: 'Pets', color: '#123456' }),
	},
])('NameColorForm of a $noun', ({ noun, newTitle, editTitle, typed, typedCounter, item, renamed, customItem }) => {
	let fixture: ComponentFixture<NameColorForm>;
	let element: HTMLElement;
	let close: ReturnType<typeof vi.fn>;
	let saveRequest: ReturnType<typeof vi.fn>;
	let dialogRef: { close: typeof close; disableClose: boolean };

	async function render(edited: NameColor | undefined, palette: string[] | 'error' = PALETTE) {
		close = vi.fn();
		saveRequest = vi.fn(() => of({}));
		dialogRef = { close, disableClose: false };
		TestBed.configureTestingModule({
			providers: [
				provideHttpClient(),
				provideHttpClientTesting(),
				{ provide: MatDialogRef, useValue: dialogRef },
				{ provide: MAT_DIALOG_DATA, useValue: { noun, item: edited, save: saveRequest } },
			],
		});
		fixture = TestBed.createComponent(NameColorForm);
		element = fixture.nativeElement;
		TestBed.tick();
		const req = TestBed.inject(HttpTestingController).expectOne('data/default-colors.json');
		if (palette === 'error') req.flush('', { status: 404, statusText: 'Not Found' });
		else req.flush(palette);
		await fixture.whenStable();
	}

	function nameInput() {
		return element.querySelector<HTMLInputElement>('input[formControlName="name"]')!;
	}

	function colorInput() {
		return element.querySelector<HTMLInputElement>('input[type="color"]')!;
	}

	function swatches() {
		return Array.from(element.querySelectorAll<HTMLButtonElement>('.colors button'));
	}

	function pressed() {
		return swatches()
			.filter((s) => s.getAttribute('aria-pressed') === 'true')
			.map((s) => s.getAttribute('aria-label'));
	}

	function counter() {
		return element.querySelector('mat-hint')?.textContent?.trim();
	}

	async function typeName(value: string) {
		nameInput().value = value;
		nameInput().dispatchEvent(new Event('input'));
		await fixture.whenStable();
	}

	async function save() {
		element.querySelector('form')!.dispatchEvent(new Event('submit'));
		await fixture.whenStable();
	}

	describe('creating', () => {
		beforeEach(() => render(undefined));

		it('should show one swatch per color of the palette and start with the first one', () => {
			expect(element.querySelector('[mat-dialog-title]')?.textContent?.trim()).toBe(newTitle);
			expect(swatches().map((s) => s.getAttribute('aria-label'))).toEqual(PALETTE);
			expect(pressed()).toEqual([PALETTE[0]]);
			expect(colorInput().value).toBe(PALETTE[0].toLowerCase());
		});

		it('should limit the name to 100 characters and count them', async () => {
			expect(nameInput().getAttribute('maxlength')).toBe('100');
			expect(counter()).toBe('0/100');

			await typeName(typed);
			expect(counter()).toBe(typedCounter);

			await typeName('a'.repeat(100));
			expect(counter()).toBe('100/100');
		});

		it('should group the swatches as "Cor" and name the custom color picker', () => {
			const group = element.querySelector('[role="group"]')!;

			expect(group.getAttribute('aria-label')).toBe('Cor');
			expect(group.querySelectorAll('button')).toHaveLength(PALETTE.length);
			expect(group.contains(colorInput())).toBe(true);
			expect(colorInput().getAttribute('aria-label')).toBe('Cor personalizada');
		});

		it('should have only the name and the color, and no balance', () => {
			expect(Array.from(element.querySelectorAll('mat-label')).map((label) => label.textContent?.trim())).toEqual([
				'Nome',
			]);
			expect(element.querySelectorAll('input')).toHaveLength(2);
		});

		it('should not save without a name', async () => {
			await save();

			expect(close).not.toHaveBeenCalled();
			expect(element.querySelector('mat-error')?.textContent).toBe('Informe um nome');
		});

		it('should save the name with the picked swatch', async () => {
			await typeName(typed);
			swatches()[2].click();
			await fixture.whenStable();
			expect(pressed()).toEqual([PALETTE[2]]);

			await save();
			expect(close).toHaveBeenCalledWith({ name: typed, color: PALETTE[2] });
		});

		it('should save a custom color', async () => {
			await typeName(typed);
			colorInput().value = '#123456';
			colorInput().dispatchEvent(new Event('input'));
			await fixture.whenStable();
			expect(pressed()).toEqual([]);

			await save();
			expect(close).toHaveBeenCalledWith({ name: typed, color: '#123456' });
		});
	});

	it('should still offer a custom color when the palette fails to load', async () => {
		await render(undefined, 'error');
		await typeName(typed);

		expect(swatches()).toEqual([]);
		await save();
		expect(close).toHaveBeenCalledWith({ name: typed, color: '#000000' });
	});

	describe('editing', () => {
		beforeEach(() => render(item));

		it('should prefill the name and the color', () => {
			expect(element.querySelector('[mat-dialog-title]')?.textContent?.trim()).toBe(editTitle);
			expect(nameInput().value).toBe(item.name);
			expect(pressed()).toEqual(['#8E24AA']);
		});

		it('should save the changes', async () => {
			await typeName(renamed);
			await save();

			expect(close).toHaveBeenCalledWith({ name: renamed, color: '#8E24AA' });
		});
	});

	describe('editing one with a color outside the palette', () => {
		beforeEach(() => render(customItem));

		it('should press no swatch and show the color in the custom color picker', () => {
			expect(swatches()).toHaveLength(PALETTE.length);
			expect(pressed()).toEqual([]);
			expect(colorInput().value).toBe('#123456');
		});
	});

	describe('waiting for the API', () => {
		let response: Subject<unknown>;

		beforeEach(async () => {
			await render(undefined);
			response = new Subject();
			saveRequest.mockReturnValue(response);
			await typeName(typed);
			await save();
		});

		function actionButton(label: string) {
			return Array.from(element.querySelectorAll<HTMLButtonElement>('mat-dialog-actions button')).find(
				(button) => button.textContent?.trim() === label,
			)!;
		}

		it('should send what was typed and close only after the API accepts it', () => {
			expect(saveRequest).toHaveBeenCalledWith({ name: typed, color: PALETTE[0] });
			expect(close).not.toHaveBeenCalled();

			response.next({});

			expect(close).toHaveBeenCalledWith({ name: typed, color: PALETTE[0] });
		});

		it('should block "Salvar", "Cancelar", Esc and a click outside, with a spinner on "Salvar"', () => {
			expect(actionButton('Salvar').disabled).toBe(true);
			expect(actionButton('Salvar').querySelector('mat-progress-spinner')).not.toBeNull();
			expect(actionButton('Cancelar').disabled).toBe(true);
			expect(dialogRef.disableClose).toBe(true);
		});

		it('should not save again while waiting', async () => {
			await save();

			expect(saveRequest).toHaveBeenCalledOnce();
		});

		it('should stay open with what was typed when the API refuses, and save again', async () => {
			response.error(new Error('refused'));
			await fixture.whenStable();

			expect(close).not.toHaveBeenCalled();
			expect(nameInput().value).toBe(typed);
			expect(actionButton('Salvar').disabled).toBe(false);
			expect(actionButton('Salvar').querySelector('mat-progress-spinner')).toBeNull();
			expect(actionButton('Cancelar').disabled).toBe(false);
			expect(dialogRef.disableClose).toBe(false);

			saveRequest.mockReturnValue(of({}));
			await save();

			expect(close).toHaveBeenCalledWith({ name: typed, color: PALETTE[0] });
		});
	});
});
