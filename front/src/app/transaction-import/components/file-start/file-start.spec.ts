import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { fileStart, FileStartLine } from '../../reading/file-start';
import { FileStart } from './file-start';

@Component({ imports: [FileStart], template: `<app-file-start [lines]="lines()" />` })
class Host {
	readonly lines = signal<FileStartLine[]>([]);
}

function linesOf(text: string) {
	return fileStart(new TextEncoder().encode(text))!;
}

describe('FileStart', () => {
	let fixture: ComponentFixture<Host>;
	let host: Host;
	let element: HTMLElement;

	async function render(lines: FileStartLine[]) {
		fixture = TestBed.createComponent(Host);
		host = fixture.componentInstance;
		element = fixture.nativeElement;
		host.lines.set(lines);
		await fixture.whenStable();
	}

	function items() {
		return Array.from(element.querySelectorAll('li'));
	}

	function numbers() {
		return items().map((item) => item.querySelector('.number')?.textContent?.trim());
	}

	function texts() {
		return items().map((item) => item.querySelector('.text')?.textContent);
	}

	it('should have the accessible name "Início do arquivo"', async () => {
		await render(linesOf('a;b'));

		const named = element.querySelector('[aria-label="Início do arquivo"]')!;
		expect(named).not.toBeNull();
		expect(named.querySelectorAll('li')).toHaveLength(1);
	});

	it('should use the fixed-width font of the app, on the striped surface (FR-010)', async () => {
		await render(linesOf('a;b'));

		const style = getComputedStyle(element.querySelector('ol')!);
		expect(style.fontFamily).toBe('var(--font-mono)');
		expect(style.background).toContain('var(--color-surface-stripe)');
	});

	it('should show each line with its number', async () => {
		await render(linesOf('05/11/2026;PADARIA SÃO JOÃO;-42,90\r\n04/11/2026;SALDO ANTERIOR;1.500,00\n\nfim'));

		expect(numbers()).toEqual(['1', '2', '3', '4']);
		expect(texts()).toEqual(['05/11/2026;PADARIA SÃO JOÃO;-42,90', '04/11/2026;SALDO ANTERIOR;1.500,00', '', 'fim']);
	});

	it('should show the number the API gives the line, not its position', async () => {
		await render([{ line: 7, text: 'x', segments: [{ text: 'x', tab: false }] }]);

		expect(numbers()).toEqual(['7']);
	});

	it('should show a tab as "→" in a weaker color, apart from the text', async () => {
		await render(linesOf('Data\tHistórico\tValor'));

		const marks = Array.from(element.querySelectorAll('.tab'));
		expect(marks.map((mark) => mark.textContent)).toEqual(['→', '→']);
		expect(texts()).toEqual(['Data→Histórico→Valor']);
	});

	it('should show a line cut at 300 characters with "…"', async () => {
		await render(linesOf('a'.repeat(400)));

		expect(texts()[0]).toBe('a'.repeat(300) + '…');
	});

	it('should show the text as it is, never as markup', async () => {
		await render(linesOf('<b>negrito</b>;<img src=x onerror=alert(1)>'));

		expect(element.querySelector('b')).toBeNull();
		expect(element.querySelector('img')).toBeNull();
		expect(texts()[0]).toBe('<b>negrito</b>;<img src=x onerror=alert(1)>');
	});

	it('should keep the spaces of a line', async () => {
		await render(linesOf('a  b'));

		expect(texts()[0]).toBe('a  b');
		expect(getComputedStyle(element.querySelector('.text')!).whiteSpace).toBe('pre');
	});

	it('should follow the lines it receives', async () => {
		await render(linesOf('um\ndois'));
		host.lines.set(linesOf('três'));
		await fixture.whenStable();

		expect(texts()).toEqual(['três']);
	});
});
