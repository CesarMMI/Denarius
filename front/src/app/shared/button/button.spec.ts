import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatStepperModule } from '@angular/material/stepper';
import { Button } from './button';
import { isDisabled } from './testing/is-disabled';

const dialogRef = { close: vi.fn() };

@Component({
	template: `
		<form id="account" (submit)="$event.preventDefault(); sent = sent + 1"></form>
		<button
			appButton="primary"
			icon="add"
			type="submit"
			form="account"
			id="save"
			[disabled]="disabled()"
			[busy]="busy()"
			(click)="clicks = clicks + 1"
		>
			Salvar
		</button>
		<button appButton="secondary" id="close" mat-dialog-close [disabled]="disabled()" [busy]="busy()">Cancelar</button>
		<button appButton="danger" id="delete" [busy]="busy()">Excluir</button>
		<button appButton="icon" icon="close" id="clear" aria-label="Limpar" compact></button>
		<a appButton="secondary" id="link" href="#layouts" [disabled]="disabled()" [busy]="busy()">Layouts</a>
		<mat-stepper>
			<mat-step label="Arquivo">
				<button appButton="primary" id="next" matStepperNext [disabled]="disabled()" [busy]="busy()">Avançar</button>
			</mat-step>
			<mat-step label="Revisão" />
		</mat-stepper>
	`,
	imports: [Button, MatDialogModule, MatStepperModule],
	providers: [{ provide: MatDialogRef, useValue: dialogRef }],
})
class Host {
	readonly disabled = signal(false);
	readonly busy = signal(false);
	clicks = 0;
	sent = 0;
}

describe('Button', () => {
	let fixture: ComponentFixture<Host>;
	let host: Host;

	beforeEach(async () => {
		dialogRef.close.mockReset();
		fixture = TestBed.createComponent(Host);
		host = fixture.componentInstance;
		await fixture.whenStable();
	});

	function button(id: string) {
		return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`#${id}`)!;
	}

	function openStep() {
		return (fixture.nativeElement as HTMLElement).querySelector('[role="tab"][aria-selected="true"]')!.textContent;
	}

	/** Whether the click was kept from doing what the browser does with it, as following a link. */
	function clickPrevented(element: Element) {
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		element.dispatchEvent(click);
		return click.defaultPrevented;
	}

	it.each([
		['save', 'primary'],
		['close', 'secondary'],
		['delete', 'danger'],
		['clear', 'icon'],
	])('should give the button "%s" the class of its kind, %s', (id, kind) => {
		expect(button(id).classList).toContain(kind);
	});

	it('should be compact only when asked to', () => {
		expect(button('clear').classList).toContain('compact');
		expect(button('save').classList).not.toContain('compact');
	});

	it('should draw the icon before the text', () => {
		// The comments are the anchors of the control flow.
		const [first, ...rest] = [...button('save').childNodes].filter((node) => node.nodeType !== Node.COMMENT_NODE);

		expect((first as Element).getAttribute?.('data-mat-icon-name')).toBe('add');
		expect(
			rest
				.map((node) => node.textContent)
				.join('')
				.trim(),
		).toBe('Salvar');
	});

	it('should draw a spinner in the place of the icon while busy, with the same text', async () => {
		host.busy.set(true);
		await fixture.whenStable();

		expect(button('save').firstElementChild?.tagName).toBe('MAT-PROGRESS-SPINNER');
		expect(button('save').querySelector('mat-icon')).toBeNull();
		expect(button('save').textContent!.trim()).toBe('Salvar');
	});

	it('should draw the spinner before the text of a busy button with no icon', async () => {
		host.busy.set(true);
		await fixture.whenStable();

		expect(button('delete').firstChild?.nodeName).toBe('MAT-PROGRESS-SPINNER');
		expect(button('delete').textContent!.trim()).toBe('Excluir');
	});

	it('should keep the icon, with no spinner, while disabled', async () => {
		host.disabled.set(true);
		await fixture.whenStable();

		expect(button('save').querySelector('mat-icon')).not.toBeNull();
		expect(button('save').querySelector('mat-progress-spinner')).toBeNull();
	});

	describe('enabled', () => {
		it('should be announced as available', () => {
			expect(button('save').hasAttribute('aria-disabled')).toBe(false);
			expect(isDisabled(button('save'))).toBe(false);
		});

		it('should click and submit its form', () => {
			button('save').click();

			expect([host.clicks, host.sent]).toEqual([1, 1]);
		});

		it('should move the stepper on', async () => {
			button('next').click();
			await fixture.whenStable();

			expect(openStep()).toContain('Revisão');
		});

		it('should close the dialog', () => {
			button('close').click();

			expect(dialogRef.close).toHaveBeenCalledOnce();
		});

		it('should follow its link', () => {
			expect(clickPrevented(button('link'))).toBe(false);
		});
	});

	describe.each(['disabled', 'busy'] as const)('while %s', (state) => {
		async function block() {
			host[state].set(true);
			await fixture.whenStable();
		}

		it('should be announced as unavailable and keep the focus', async () => {
			button('save').focus();

			await block();

			expect(button('save').getAttribute('aria-disabled')).toBe('true');
			expect(isDisabled(button('save'))).toBe(true);
			expect(button('save').hasAttribute('disabled')).toBe(false);
			expect(document.activeElement).toBe(button('save'));
		});

		it('should ignore a click and leave its form unsent', async () => {
			await block();

			button('save').click();

			expect([host.clicks, host.sent]).toEqual([0, 0]);
		});

		it('should ignore a click on what it draws', async () => {
			await block();

			button('save').firstElementChild!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

			expect([host.clicks, host.sent]).toEqual([0, 0]);
		});

		it('should keep the stepper on its step', async () => {
			await block();

			button('next').click();
			await fixture.whenStable();

			expect(openStep()).toContain('Arquivo');
		});

		it('should leave the dialog open', async () => {
			await block();

			button('close').click();

			expect(dialogRef.close).not.toHaveBeenCalled();
		});

		it('should not follow its link', async () => {
			await block();

			expect(clickPrevented(button('link'))).toBe(true);
		});
	});
});
