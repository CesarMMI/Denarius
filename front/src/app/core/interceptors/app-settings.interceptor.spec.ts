import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppSettings } from '../injectables/app-settings';
import { AppSettingsData } from '../types/app-settings-data';
import { appSettingsInterceptor } from './app-settings.interceptor';

describe('appSettingsInterceptor', () => {
	let httpClient: HttpClient;
	let httpTesting: HttpTestingController;

	function setup(settings: AppSettingsData) {
		TestBed.configureTestingModule({
			providers: [
				provideHttpClient(withInterceptors([appSettingsInterceptor])),
				provideHttpClientTesting(),
				{ provide: AppSettings, useValue: { settings } },
			],
		});
		httpClient = TestBed.inject(HttpClient);
		httpTesting = TestBed.inject(HttpTestingController);
	}

	afterEach(() => {
		httpTesting.verify();
		vi.useRealTimers();
	});

	it('should resolve a relative URL against the API URL', () => {
		setup({ apiUrl: 'http://localhost:5276/api/' });

		httpClient.get('categories/42').subscribe();

		httpTesting.expectOne('http://localhost:5276/api/categories/42').flush({});
	});

	it('should keep the query params of the request', () => {
		setup({ apiUrl: 'http://localhost:5276/api/' });

		httpClient.get('categories', { params: { page: 2 } }).subscribe();

		const request = httpTesting.expectOne((req) => req.url === 'http://localhost:5276/api/categories');
		expect(request.request.params.get('page')).toBe('2');
		request.flush({});
	});

	it('should leave an absolute URL as it is', () => {
		setup({ apiUrl: 'http://localhost:5276/api/' });

		httpClient.get('https://example.com/other').subscribe();

		httpTesting.expectOne('https://example.com/other').flush({});
	});

	it('should leave the request as it is while the settings have no API URL', () => {
		setup({ apiUrl: '' });

		httpClient.get('categories').subscribe();

		httpTesting.expectOne('categories').flush({});
	});

	it('should deliver the response right away without an API delay', () => {
		setup({ apiUrl: 'http://localhost:5276/api/' });
		const received = vi.fn();

		httpClient.get('categories').subscribe(received);
		httpTesting.expectOne('http://localhost:5276/api/categories').flush({ ok: true });

		expect(received).toHaveBeenCalledWith({ ok: true });
	});

	it('should hold the response for the API delay', () => {
		vi.useFakeTimers();
		setup({ apiUrl: 'http://localhost:5276/api/', apiDelay: 1000 });
		const received = vi.fn();

		httpClient.get('categories').subscribe(received);
		httpTesting.expectOne('http://localhost:5276/api/categories').flush({ ok: true });

		vi.advanceTimersByTime(999);
		expect(received).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(received).toHaveBeenCalledWith({ ok: true });
	});
});
