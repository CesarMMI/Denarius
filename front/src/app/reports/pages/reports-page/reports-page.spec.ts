import { registerLocaleData } from '@angular/common';
import { provideLocale } from '../../../core/providers/locale.providers';
import localePt from '@angular/common/locales/pt';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDatepicker } from '@angular/material/datepicker';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import { MonthField } from '../../../shared/date/components/month-field/month-field';
import { CumulativeComparisonChart } from '../../components/cumulative-comparison-chart/cumulative-comparison-chart';
import { LateChanges } from '../../../shared/late-changes/late-changes';
import { ExpensesByCategoryChart } from '../../components/expenses-by-category-chart/expenses-by-category-chart';
import { IncomeVsExpenseChart } from '../../components/income-vs-expense-chart/income-vs-expense-chart';
import { TransactionsList } from '../../components/transactions-list/transactions-list';
import { ChartColors, ChartFonts, ChartThemeService, ChartTooltipStyle } from '../../services/chart-theme.service';
import { FakeChart } from '../../testing/fake-chart';
import {
	buildCumulativeExpenseComparison,
	buildExpensesByCategory,
	buildIncomeVsExpense,
	buildMonthlySummary,
	buildMonthlyTransaction,
} from '../../testing/report-fixtures';
import { ReportsPage } from './reports-page';

registerLocaleData(localePt);

describe('ReportsPage', () => {
	const baseUrl = 'reports';
	const colors: ChartColors = {
		expense: 'red',
		income: 'green',
		neutral: 'gray',
		muted: 'faded',
		text: 'ink',
		grid: 'line',
		surface: 'card',
	};
	const fonts: ChartFonts = { text: 'sans', figure: 'mono' };
	const tooltip: ChartTooltipStyle = {
		backgroundColor: 'ink',
		titleColor: 'card',
		bodyColor: 'card',
		titleFont: { family: 'sans' },
		bodyFont: { family: 'sans' },
	};
	const reports = {
		summary: buildMonthlySummary({ month: '2026-10' }),
		expensesByCategory: buildExpensesByCategory(),
		incomeVsExpense: [buildIncomeVsExpense({ month: '2026-09' }), buildIncomeVsExpense({ month: '2026-10' })],
		cumulativeExpenses: buildCumulativeExpenseComparison(),
		transactions: [buildMonthlyTransaction()],
	};
	type Report = keyof typeof reports;
	const names = Object.keys(reports) as Report[];

	let fixture: ComponentFixture<ReportsPage>;
	let element: HTMLElement;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		// 03/10/2026 at noon in São Paulo; only the date is fake, so the app still settles with real timers.
		vi.useFakeTimers({ now: new Date('2026-10-03T15:00:00Z'), toFake: ['Date'] });
		TestBed.configureTestingModule({
			providers: [
				provideLocale(),
				provideHttpClient(),
				provideHttpClientTesting(),
				provideRouter([]),
				{
					provide: ChartThemeService,
					useValue: { colors: signal(colors), fonts: signal(fonts), tooltip: signal(tooltip) },
				},
			],
		});
		for (const chart of [ExpensesByCategoryChart, IncomeVsExpenseChart, CumulativeComparisonChart]) {
			TestBed.overrideComponent(chart, { remove: { imports: [BaseChartDirective] }, add: { imports: [FakeChart] } });
		}

		httpTesting = TestBed.inject(HttpTestingController);
		fixture = TestBed.createComponent(ReportsPage);
		element = fixture.nativeElement;
	});

	afterEach(() => {
		httpTesting.verify();
		vi.useRealTimers();
	});

	function expectReport(report: Report): TestRequest {
		TestBed.tick();
		return httpTesting.expectOne((req) => req.method === 'GET' && req.url === `${baseUrl}/${report}`);
	}

	async function load(failing: Report[] = []) {
		for (const report of names) {
			if (failing.includes(report)) expectReport(report).flush(null, { status: 500, statusText: 'Server Error' });
			else expectReport(report).flush(reports[report]);
		}
		await fixture.whenStable();
	}

	function text(node: Element | null | undefined) {
		return node?.textContent?.replace(/\s+/g, ' ').trim();
	}

	function block(selector: string) {
		return element.querySelector(selector)!;
	}

	function retryButton(selector: string) {
		return Array.from(block(selector).querySelectorAll('button')).find((b) =>
			b.textContent?.includes('Tentar novamente'),
		);
	}

	function headerButton(label: string) {
		return element.querySelector<HTMLButtonElement>(`app-page-header button[aria-label="${label}"]`)!;
	}

	it('should request the five reports of the current month in São Paulo', () => {
		for (const report of names) expect(expectReport(report).request.params.toString()).toBe('month=2026-10');
	});

	it('should show the month in the month field', async () => {
		await load();

		expect(element.querySelector<HTMLInputElement>('app-month-field input')!.value).toBe('10/2026');
	});

	it('should show a spinner in every block while it loads', () => {
		const requests = names.map(expectReport);
		fixture.detectChanges();

		expect(element.querySelectorAll('.bento mat-progress-spinner')).toHaveLength(5);
		requests.forEach((req, i) => req.flush(reports[names[i]]));
	});

	it('should show every block once loaded', async () => {
		await load();

		expect(text(block('app-summary-cards mat-card-title'))).toBe('Saldo');
		expect(fixture.debugElement.queryAll(By.directive(FakeChart))).toHaveLength(3);
		expect(element.querySelectorAll('app-transactions-list tr[mat-row]')).toHaveLength(1);
		expect(element.querySelector('.bento mat-progress-spinner')).toBeNull();
	});

	it('should name the lines of the cumulative comparison after the month shown', async () => {
		await load();

		const lines = fixture.debugElement
			.query(By.css('app-cumulative-comparison-chart'))
			.query(By.directive(FakeChart))
			.injector.get(FakeChart);
		expect(lines.data()!.datasets.map((dataset) => dataset.label)).toEqual(['outubro de 2026', 'setembro de 2026']);
	});

	it('should keep the other blocks when one fails, and retry only that one', async () => {
		await load(['expensesByCategory']);

		expect(text(block('app-expenses-by-category-chart mat-card-content p'))).toBe(
			'Não foi possível carregar as despesas por categoria.',
		);
		expect(text(block('app-summary-cards mat-card-title'))).toBe('Saldo');
		expect(retryButton('app-summary-cards')).toBeUndefined();

		retryButton('app-expenses-by-category-chart')!.click();
		expectReport('expensesByCategory').flush(reports.expensesByCategory);
		// Before whenStable(): a reload of the other blocks would leave their requests pending and hang it.
		TestBed.tick();
		httpTesting.expectNone((req) => req.method === 'GET');
		await fixture.whenStable();

		expect(retryButton('app-expenses-by-category-chart')).toBeUndefined();
		expect(fixture.debugElement.queryAll(By.directive(FakeChart))).toHaveLength(3);
	});

	it('should reload every block from the header', async () => {
		await load();

		headerButton('Recarregar').click();

		await load();
	});

	describe('a change that ends after its page was left (002 FR-048)', () => {
		function change() {
			TestBed.inject(LateChanges).notify();
		}

		/** Lets the resources take what was answered, then the effects run. */
		async function settle() {
			await new Promise((resolve) => setTimeout(resolve));
			TestBed.tick();
		}

		it('should read every block again, once, for the month shown (scenario 39)', async () => {
			await load();
			fixture.debugElement.query(By.directive(MonthField)).componentInstance.value.set(new Date(2026, 8, 1));
			await load();

			change();

			for (const report of names) {
				const req = expectReport(report);
				expect(req.request.params.toString()).toBe('month=2026-09');
				req.flush(reports[report]);
			}
			await fixture.whenStable();
		});

		it('should read again, once, what was still loading (FR-050)', async () => {
			const stale = names.map(expectReport);

			change();
			change();
			TestBed.tick();
			httpTesting.expectNone((req) => req.method === 'GET');

			stale.forEach((req, i) => req.flush(reports[names[i]]));
			await settle();
			await load();
			httpTesting.expectNone((req) => req.method === 'GET');
		});
	});

	it('should show every block for the month picked', async () => {
		await load();

		fixture.debugElement.query(By.directive(MonthField)).componentInstance.value.set(new Date(2026, 8, 1));

		for (const report of names) {
			const req = expectReport(report);
			expect(req.request.params.toString()).toBe('month=2026-09');
			req.flush(reports[report]);
		}
		await fixture.whenStable();
		expect(element.querySelector<HTMLInputElement>('app-month-field input')!.value).toBe('09/2026');
	});

	describe('when the month shown is picked again', () => {
		function pickMonth(month: Date) {
			const datepicker: MatDatepicker<Date> = fixture.debugElement.query(By.directive(MatDatepicker)).componentInstance;
			datepicker.monthSelected.emit(month);
		}

		it('should not reload any block', async () => {
			await load();

			pickMonth(new Date(2026, 9, 1));

			TestBed.tick();
			const sent = httpTesting.match((req) => req.method === 'GET');
			sent.forEach((req) => req.flush(null));
			expect(sent.map((req) => req.request.url)).toEqual([]);
		});

		it('should keep the month given to the cumulative comparison and to the transactions', async () => {
			await load();
			const chart: CumulativeComparisonChart = fixture.debugElement.query(
				By.directive(CumulativeComparisonChart),
			).componentInstance;
			const list: TransactionsList = fixture.debugElement.query(By.directive(TransactionsList)).componentInstance;
			const shown = chart.month();
			expect(list.month()).toBe(shown);

			pickMonth(new Date(2026, 9, 1));
			TestBed.tick();
			fixture.detectChanges();
			// Answers what picking the month may have sent; the test above covers it.
			httpTesting.match((req) => req.method === 'GET').forEach((req) => req.flush(null));

			expect(chart.month()).toBe(shown);
			expect(list.month()).toBe(shown);
		});
	});

	it.each([
		['Mês anterior', 'month=2026-09', '09/2026'],
		['Próximo mês', 'month=2026-11', '11/2026'],
	])('should show every block for the month picked with "%s", once', async (label, params, value) => {
		await load();

		headerButton(label).click();

		for (const report of names) {
			const req = expectReport(report);
			expect(req.request.params.toString()).toBe(params);
			req.flush(reports[report]);
		}
		await fixture.whenStable();
		expect(element.querySelector<HTMLInputElement>('app-month-field input')!.value).toBe(value);
	});

	it('should link the transactions to the transactions page on the month shown', async () => {
		await load();

		expect(element.querySelector('app-transactions-list a')!.getAttribute('href')).toBe('/transactions?month=2026-10');
	});

	describe('the address', () => {
		/** Opens the page again at an address, as a saved link does. */
		async function openAt(address: string) {
			for (const report of names) expectReport(report);
			fixture.destroy();
			await TestBed.inject(Router).navigateByUrl(address);
			fixture = TestBed.createComponent(ReportsPage);
			element = fixture.nativeElement;
		}

		function expectMonth(month: string) {
			for (const report of names) {
				const req = expectReport(report);
				expect(req.request.params.toString()).toBe(`month=${month}`);
				req.flush(reports[report]);
			}
		}

		async function address() {
			TestBed.tick();
			await new Promise((resolve) => setTimeout(resolve));
			return TestBed.inject(Router).url;
		}

		it('should open in the month of the address, in one request per block (007, FR-003)', async () => {
			await openAt('/?month=2026-07');

			expectMonth('2026-07');
			expect(await address()).toBe('/?month=2026-07');
		});

		it('should open in the current month and correct the address when its month is invalid (007, FR-004)', async () => {
			await openAt('/?month=2026-00');

			expectMonth('2026-10');
			expect(await address()).toBe('/');
		});

		it('should keep the month in the address, but not the current one (007, FR-003)', async () => {
			await load();

			headerButton('Mês anterior').click();
			expectMonth('2026-09');
			expect(await address()).toBe('/?month=2026-09');

			headerButton('Próximo mês').click();
			expectMonth('2026-10');
			expect(await address()).toBe('/');
		});

		it('should go to the month of a new address, as the menu gives (007, FR-005)', async () => {
			await openAt('/?month=2026-07');
			expectMonth('2026-07');
			await address();

			await TestBed.inject(Router).navigateByUrl('/');

			expectMonth('2026-10');
			expect(await address()).toBe('/');
		});

		it('should go to the new current month from the menu once the month has turned (007, FR-005)', async () => {
			await openAt('/');
			expectMonth('2026-10');
			await address();
			vi.setSystemTime(new Date('2026-11-01T15:00:00Z'));

			await TestBed.inject(Router).navigateByUrl('/');

			expectMonth('2026-11');
			expect(await address()).toBe('/');
		});
	});
});
