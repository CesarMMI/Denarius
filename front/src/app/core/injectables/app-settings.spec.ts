import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { appSettingsInterceptor } from '../interceptors/app-settings.interceptor';
import { AppSettings } from './app-settings';

describe('AppSettings', () => {
	let settings: AppSettings;
	let httpTesting: HttpTestingController;

	beforeEach(() => {
		TestBed.configureTestingModule({
			providers: [provideHttpClient(withInterceptors([appSettingsInterceptor])), provideHttpClientTesting()],
		});
		settings = TestBed.inject(AppSettings);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	it('should start without an API URL', () => {
		expect(settings.settings).toEqual({ apiUrl: '' });
	});

	it('should load the settings from app-settings.json, bypassing the interceptors', async () => {
		const loaded = firstValueFrom(settings.initialize());

		httpTesting.expectOne('app-settings.json').flush({ apiUrl: 'http://localhost:5276/api/', apiDelay: 0 });
		await loaded;

		expect(settings.settings).toEqual({ apiUrl: 'http://localhost:5276/api/', apiDelay: 0 });
	});

	it('should send the requests of the app to the API URL once loaded', async () => {
		const loaded = firstValueFrom(settings.initialize());
		httpTesting.expectOne('app-settings.json').flush({ apiUrl: 'http://localhost:5276/api/' });
		await loaded;

		TestBed.inject(HttpClient).get('accounts').subscribe();

		httpTesting.expectOne('http://localhost:5276/api/accounts').flush([]);
	});

	it.each([
		['without an apiUrl', { apiDelay: 0 }],
		['with an empty apiUrl', { apiUrl: '' }],
		['with an apiUrl that is not text', { apiUrl: 42 }],
		['with an apiUrl not ending with /', { apiUrl: 'http://localhost:5276/api' }],
	])('should fail, keeping no API URL, when app-settings.json comes %s', async (_, body) => {
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const loaded = firstValueFrom(settings.initialize());

		httpTesting.expectOne('app-settings.json').flush(body);

		await expect(loaded).rejects.toThrow('Failed to load app settings');
		expect(settings.settings).toEqual({ apiUrl: '' });
	});

	it('should fail, keeping no API URL, when app-settings.json does not load', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const loaded = firstValueFrom(settings.initialize());

		httpTesting.expectOne('app-settings.json').flush(null, { status: 404, statusText: 'Not Found' });

		await expect(loaded).rejects.toThrow('Failed to load app settings');
		expect(settings.settings).toEqual({ apiUrl: '' });
	});
});
