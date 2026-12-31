import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, Subject } from 'rxjs';
import { buildAccount } from '../accounts/account-fixture';
import { buildCategory } from '../categories/category-fixture';
import { NameColor, NameColorForm } from './name-color-form';
import { isDisabled } from '../button/testing/is-disabled';

const PALETTE = [
	'#F4511E',
	'#F6BF26',
	'#43A047',
	'#8E24AA',
	'#1E88E5',
	'#D81B60',
	'#00897B',
	'#FB8C00',
	'#C0CA33',
	'#78909C',
	'#E53935',
];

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

	function open(edited?: NameColor) {
		close = vi.fn();
		saveRequest = vi.fn(() => of({}));
		dialogRef = { close, disableClose: false };
		TestBed.configureTestingModule({
			providers: [
				{ provide: MatDialogRef, useValue: dialogRef },
				{ provide: MAT_DIALOG_DATA, useValue: { noun, item: edited, save: saveRequest } },
			],
		});
		fixture = TestBed.createComponent(NameColorForm);
		element = fixture.nativeElement;
	}

	async function render(edited?: NameColor) {
		open(edited);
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

	describe('what would be lost by closing it', () => {
		const lost = () => fixture.componentInstance.unsaved.exist();

		it('should have nothing to lose when it opens, new or edited', async () => {
			await render();
			expect(lost()).toBe(false);

			TestBed.resetTestingModule();
			await render(item);
			expect(lost()).toBe(false);
		});

		it('should have the name typed, until it is undone', async () => {
			await render(item);

			await typeName(renamed);
			expect(lost()).toBe(true);

			await typeName(item.name);
			expect(lost()).toBe(false);
		});

		it('should have the color chosen', async () => {
			await render(item);

			swatches()[0].click();

			expect(lost()).toBe(true);
		});
	});

	describe('creating', () => {
		beforeEach(() => render());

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

		it('should ask for the name only after the person leaves the field', async () => {
			expect(element.querySelector('mat-error')).toBeNull();

			nameInput().dispatchEvent(new Event('blur'));
			await fixture.whenStable();

			expect(element.querySelector('mat-error')?.textContent).toContain('Informe um nome');
		});

		it('should not save without a name', async () => {
			await save();

			expect(close).not.toHaveBeenCalled();
			expect(element.querySelector('mat-error')?.textContent).toBe('Informe um nome');
		});

		it.each(['   ', '\u00a0'])('should not save a name of spaces only: "%s"', async (name) => {
			await typeName(name);
			await save();

			expect(saveRequest).not.toHaveBeenCalled();
			expect(element.querySelector('mat-error')?.textContent).toBe('Informe um nome');

			await typeName(typed);
			expect(element.querySelector('mat-error')).toBeNull();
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

		it('should press the swatch of a custom color that is in the palette', async () => {
			colorInput().value = PALETTE[3].toLowerCase();
			colorInput().dispatchEvent(new Event('input'));
			await fixture.whenStable();

			expect(pressed()).toEqual([PALETTE[3]]);
		});
	});

	it('should have the palette as soon as it opens, with nothing to wait for', () => {
		open();
		fixture.detectChanges();

		expect(swatches()).toHaveLength(PALETTE.length);
		expect(pressed()).toEqual([PALETTE[0]]);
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
			await render();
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
			expect(actionButton('Salvar').getAttribute('aria-disabled')).toBe('true');
			expect(actionButton('Salvar').querySelector('mat-progress-spinner')).not.toBeNull();
			expect(isDisabled(actionButton('Cancelar'))).toBe(true);
			expect(dialogRef.disableClose).toBe(true);
		});

		it('should lock the name and the colors while waiting', () => {
			expect(nameInput().disabled).toBe(true);
			expect(colorInput().disabled).toBe(true);
			expect(swatches().every((swatch) => swatch.disabled)).toBe(true);
			expect(pressed()).toEqual([PALETTE[0]]);
			expect(counter()).toBe(typedCounter);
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
			expect(actionButton('Salvar').getAttribute('aria-disabled')).toBeNull();
			expect(actionButton('Salvar').querySelector('mat-progress-spinner')).toBeNull();
			expect(isDisabled(actionButton('Cancelar'))).toBe(false);
			expect(dialogRef.disableClose).toBe(false);
			expect(nameInput().disabled).toBe(false);
			expect(swatches().some((swatch) => swatch.disabled)).toBe(false);

			saveRequest.mockReturnValue(of({}));
			await save();

			expect(close).toHaveBeenCalledWith({ name: typed, color: PALETTE[0] });
		});
	});
});
