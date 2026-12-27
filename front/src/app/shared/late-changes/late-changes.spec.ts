import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LateChanges, reloadOnLateChange } from './late-changes';

const reload = vi.fn();

@Component({ template: '' })
class OpenPage {
	constructor() {
		reloadOnLateChange(reload);
	}
}

describe('reloadOnLateChange', () => {
	let lateChanges: LateChanges;

	beforeEach(() => {
		reload.mockClear();
		lateChanges = TestBed.inject(LateChanges);
	});

	it('should reload the page once on every late change', () => {
		TestBed.createComponent(OpenPage);
		expect(reload).not.toHaveBeenCalled();

		lateChanges.notify();
		expect(reload).toHaveBeenCalledOnce();

		lateChanges.notify();
		expect(reload).toHaveBeenCalledTimes(2);
	});

	it('should not tell a page about a change from before it was open', () => {
		lateChanges.notify();

		TestBed.createComponent(OpenPage);

		expect(reload).not.toHaveBeenCalled();
	});

	it('should stop reloading a page that was left', () => {
		const fixture = TestBed.createComponent(OpenPage);
		fixture.destroy();

		lateChanges.notify();

		expect(reload).not.toHaveBeenCalled();
	});
});
