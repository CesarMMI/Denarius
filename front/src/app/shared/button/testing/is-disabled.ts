/** Whether a button of the app is disabled: it is so by aria, and not by `disabled`, to keep the focus. */
export function isDisabled(button: Element | null | undefined): boolean {
	return button!.getAttribute('aria-disabled') === 'true';
}
