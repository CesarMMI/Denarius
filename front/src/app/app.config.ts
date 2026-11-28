import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { AppSettings } from './core/injectables/app-settings';
import { appSettingsInterceptor } from './core/interceptors/app-settings.interceptor';
import { provideLocale } from './core/providers/locale.providers';
import { provideMaterial } from './core/providers/material.providers';

export const appConfig: ApplicationConfig = {
	providers: [
		provideBrowserGlobalErrorListeners(),
		provideHttpClient(withInterceptors([appSettingsInterceptor])),
		provideAppInitializer(() => inject(AppSettings).initialize()),
		provideRouter(routes),
		provideLocale(),
		provideMaterial(),
	],
};
