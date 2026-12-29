import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { routes } from './app.routes';
import { AppSettings } from './core/injectables/app-settings';
import { appSettingsInterceptor } from './core/interceptors/app-settings.interceptor';
import { provideLocale } from './core/providers/locale.providers';
import { provideMaterial } from './core/providers/material.providers';
import { provideNavigation } from './core/providers/navigation.providers';

export const appConfig: ApplicationConfig = {
	providers: [
		provideBrowserGlobalErrorListeners(),
		provideHttpClient(withInterceptors([appSettingsInterceptor])),
		provideAppInitializer(() => inject(AppSettings).initialize()),
		provideNavigation(routes),
		provideLocale(),
		provideMaterial(),
	],
};
