import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { dialogSaving } from './dialog-saving';

@Component({
	selector: 'app-test-dialog',
	template: `
		<form [formGroup]="form"><input formControlName="name" /></form>
		<button type="button" [disabled]="saving()">Salvar</button>
	`,
	imports: [ReactiveFormsModule],
})
class TestDialog {
	readonly form = new FormGroup({ name: new FormControl('Mercado', { nonNullable: true }) });
	private readonly dialogSaving = dialogSaving<string>(this.form);
	readonly saving = this.dialogSaving.saving;
	readonly save = this.dialogSaving.save;
}

describe('dialogSaving', () => {
	let fixture: ComponentFixture<TestDialog>;
	let dialog: TestDialog;
	let dialogRef: { close: ReturnType<typeof vi.fn>; disableClose: boolean };
	let response: Subject<unknown>;

	beforeEach(async () => {
		dialogRef = { close: vi.fn(), disableClose: false };
		response = new Subject();
		TestBed.configureTestingModule({ providers: [{ provide: MatDialogRef, useValue: dialogRef }] });
		fixture = TestBed.createComponent(TestDialog);
		dialog = fixture.componentInstance;
		await fixture.whenStable();
	});

	function input() {
		return (fixture.nativeElement as HTMLElement).querySelector('input')!;
	}

	function button() {
		return (fixture.nativeElement as HTMLElement).querySelector('button')!;
	}

	/** Sends the request with the focus on the element. The browser takes the focus of what is disabled; jsdom doesn't. */
	async function saveFrom(element: HTMLElement) {
		element.focus();
		dialog.save(response, 'saved');
		await fixture.whenStable();
		const other = document.createElement('button');
		document.body.append(other);
		other.focus();
		other.remove();
	}

	it('should lock the fields and the dialog until the API answers', async () => {
		expect(input().disabled).toBe(false);

		await saveFrom(input());

		expect(response.observed).toBe(true);
		expect(dialog.saving()).toBe(true);
		expect(input().disabled).toBe(true);
		expect(dialogRef.disableClose).toBe(true);
		expect(dialogRef.close).not.toHaveBeenCalled();
	});

	it('should close with the result once the API accepts it', async () => {
		await saveFrom(input());
		response.next({});

		expect(dialogRef.close.mock.calls).toEqual([['saved']]);
	});

	it('should give the dialog back with what was typed when the API refuses', async () => {
		await saveFrom(input());
		response.error(new Error('refused'));
		await fixture.whenStable();

		expect(dialogRef.close).not.toHaveBeenCalled();
		expect(dialog.saving()).toBe(false);
		expect(input().disabled).toBe(false);
		expect(input().value).toBe('Mercado');
		expect(dialogRef.disableClose).toBe(false);
	});

	it.each([
		{ where: 'the field, saved with Enter', element: input },
		{ where: '"Salvar"', element: button },
	])('should give the focus back to $where, when the API refuses', async ({ element }) => {
		await saveFrom(element());
		expect(document.activeElement).toBe(document.body);

		response.error(new Error('refused'));
		await fixture.whenStable();

		expect(document.activeElement).toBe(element());
	});

	it('should leave the focus where the person took it meanwhile', async () => {
		const outside = document.createElement('button');
		document.body.append(outside);
		await saveFrom(input());
		outside.focus();

		response.error(new Error('refused'));
		await fixture.whenStable();

		expect(document.activeElement).toBe(outside);
		outside.remove();
	});

	it('should do nothing with a refusal that comes after the dialog was closed by the browser', async () => {
		await saveFrom(input());
		fixture.destroy();

		expect(() => response.error(new Error('refused'))).not.toThrow();
		expect(dialog.saving()).toBe(true);
	});
});
