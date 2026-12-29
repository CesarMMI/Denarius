import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import { dropMissingChoice, lastLoaded } from './dialog-choices';

const MERCADO = { id: 'mercado' };
const LAZER = { id: 'lazer' };

describe('lastLoaded', () => {
	it('should follow the list, and keep the last one while it is in error', () => {
		const state = signal<{ id: string }[] | Error | undefined>(undefined);
		const list = lastLoaded({
			hasValue: () => Array.isArray(state()),
			value: (() => {
				const current = state();
				if (current instanceof Error) throw current;
				return current;
			}) as ReturnType<typeof signal<{ id: string }[] | undefined>>,
		});
		expect(list()).toEqual([]);

		state.set([MERCADO, LAZER]);
		expect(list()).toEqual([MERCADO, LAZER]);

		state.set(new Error('offline'));
		expect(list()).toEqual([MERCADO, LAZER]);

		state.set([]);
		expect(list()).toEqual([]);
	});
});

describe('dropMissingChoice', () => {
	function setup(chosen: string) {
		const control = new FormControl(chosen, { nonNullable: true, validators: [Validators.required] });
		const list = signal([MERCADO, LAZER]);
		const dropped = TestBed.runInInjectionContext(() => dropMissingChoice(control, list));
		TestBed.tick();
		return { control, list, dropped };
	}

	it('should empty the choice that a new list no longer has, showing the error of the field', () => {
		const { control, list } = setup('mercado');

		list.set([LAZER]);
		TestBed.tick();

		expect(control.value).toBe('');
		expect(control.touched).toBe(true);
		expect(control.hasError('required')).toBe(true);
	});

	it('should empty it also while the form waits for the API, showing the error once it is enabled again', () => {
		const { control, list } = setup('mercado');
		control.disable();

		list.set([LAZER]);
		TestBed.tick();
		control.enable();

		expect(control.value).toBe('');
		expect(control.touched).toBe(true);
		expect(control.hasError('required')).toBe(true);
	});

	it('should keep a choice that is still there, untouched', () => {
		const { control, list } = setup('lazer');

		list.set([LAZER]);
		TestBed.tick();

		expect(control.value).toBe('lazer');
		expect(control.touched).toBe(false);
	});

	it('should keep a choice that the list it opened with does not have, until a new one comes', () => {
		const { control, list } = setup('criada-depois');
		expect(control.value).toBe('criada-depois');

		list.set([MERCADO, LAZER, { id: 'criada-depois' }]);
		TestBed.tick();

		expect(control.value).toBe('criada-depois');
	});

	it('should tell which choice was emptied, and the last one when it happens again', () => {
		const { control, list, dropped } = setup('mercado');
		expect(dropped()).toBeUndefined();

		list.set([LAZER]);
		TestBed.tick();
		expect(dropped()).toBe(MERCADO);

		control.setValue('lazer');
		list.set([]);
		TestBed.tick();
		expect(dropped()).toBe(LAZER);
	});

	it('should tell nothing when the choice is still there', () => {
		const { list, dropped } = setup('lazer');

		list.set([LAZER]);
		TestBed.tick();

		expect(dropped()).toBeUndefined();
	});

	it('should leave an empty choice alone', () => {
		const { control, list } = setup('');

		list.set([LAZER]);
		TestBed.tick();

		expect(control.touched).toBe(false);
	});
});
