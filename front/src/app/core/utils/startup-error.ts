/** Replaces the app, which failed to start (e.g. `app-settings.json` did not load), with a fixed message. */
export function showStartupError(document: Document) {
	const message = document.createElement('p');
	message.setAttribute('role', 'alert');
	message.style.cssText = 'margin: 2rem; font-family: Roboto, sans-serif;';
	message.textContent = 'Não foi possível iniciar o Denarius. Tente recarregar a página.';
	document.querySelector('app-root')?.remove();
	document.body.append(message);
}
