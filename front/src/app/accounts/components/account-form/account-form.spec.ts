import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { buildAccount } from '../../testing/account-fixture';
import { Account } from '../../types/account';
import { AccountForm } from './account-form';

const PALETTE = ['#F4511E', '#8E24AA', '#1E88E5'];

describe('AccountForm', () => {
	let fixture: ComponentFixture<AccountForm>;
	let element: HTMLElement;
	let close: ReturnType<typeof vi.fn>;

	async function render(account: Account | undefined, palette: string[] | 'error' = PALETTE) {
		close = vi.fn();
		TestBed.configureTestingModule({
			providers: [
				provideHttpClient(),
				provideHttpClientTesting(),
				{ provide: MatDialogRef, useValue: { close } },
				{ provide: MAT_DIALOG_DATA, useValue: account },
			],
		});
		fixture = TestBed.createComponent(AccountForm);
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
			expect(element.querySelector('[mat-dialog-title]')?.textContent?.trim()).toBe('Nova conta');
			expect(swatches().map((s) => s.getAttribute('aria-label'))).toEqual(PALETTE);
			expect(pressed()).toEqual([PALETTE[0]]);
			expect(colorInput().value).toBe(PALETTE[0].toLowerCase());
		});

		it('should limit the name to 100 characters and count them', async () => {
			expect(nameInput().getAttribute('maxlength')).toBe('100');
			expect(counter()).toBe('0/100');

			await typeName('Carteira');
			expect(counter()).toBe('8/100');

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
			await typeName('Carteira');
			swatches()[2].click();
			await fixture.whenStable();
			expect(pressed()).toEqual([PALETTE[2]]);

			await save();
			expect(close).toHaveBeenCalledWith({ name: 'Carteira', color: PALETTE[2] });
		});

		it('should save a custom color', async () => {
			await typeName('Carteira');
			colorInput().value = '#123456';
			colorInput().dispatchEvent(new Event('input'));
			await fixture.whenStable();
			expect(pressed()).toEqual([]);

			await save();
			expect(close).toHaveBeenCalledWith({ name: 'Carteira', color: '#123456' });
		});
	});

	it('should still offer a custom color when the palette fails to load', async () => {
		await render(undefined, 'error');
		await typeName('Carteira');

		expect(swatches()).toEqual([]);
		await save();
		expect(close).toHaveBeenCalledWith({ name: 'Carteira', color: '#000000' });
	});

	describe('editing', () => {
		const account = buildAccount({ id: 'acc-1', name: 'Poupança', color: '#8E24AA' });

		beforeEach(() => render(account));

		it('should prefill the name and the color', () => {
			expect(element.querySelector('[mat-dialog-title]')?.textContent?.trim()).toBe('Editar conta');
			expect(nameInput().value).toBe('Poupança');
			expect(pressed()).toEqual(['#8E24AA']);
		});

		it('should save the changes', async () => {
			await typeName('Poupança da casa');
			await save();

			expect(close).toHaveBeenCalledWith({ name: 'Poupança da casa', color: '#8E24AA' });
		});
	});

	describe('editing an account with a color outside the palette', () => {
		beforeEach(() => render(buildAccount({ id: 'acc-2', name: 'Investimentos', color: '#123456' })));

		it('should press no swatch and show the color in the custom color picker', () => {
			expect(swatches()).toHaveLength(PALETTE.length);
			expect(pressed()).toEqual([]);
			expect(colorInput().value).toBe('#123456');
		});
	});
});
