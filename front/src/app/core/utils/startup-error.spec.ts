import { showStartupError } from './startup-error';

describe('showStartupError', () => {
	afterEach(() => document.body.replaceChildren());

	it('should replace the app with a message saying it could not start', () => {
		document.body.innerHTML = '<app-root></app-root>';

		showStartupError(document);

		expect(document.querySelector('app-root')).toBeNull();
		expect(document.body.querySelector('[role="alert"]')?.textContent).toBe(
			'Não foi possível iniciar o Denarius. Tente recarregar a página.',
		);
	});

	it('should show the message even without the app element', () => {
		showStartupError(document);

		expect(document.body.querySelectorAll('[role="alert"]')).toHaveLength(1);
	});

	it('should leave the font of the message to the app', () => {
		showStartupError(document);

		expect(document.querySelector<HTMLElement>('[role="alert"]')?.style.fontFamily).toBe('');
	});
});
