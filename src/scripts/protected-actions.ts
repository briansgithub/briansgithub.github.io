import { decodeProtectedPayload } from '../utils/obfuscate';

function isSafeExternalUrl(value: string): boolean {
	try {
		const parsed = new URL(value);
		return parsed.protocol === 'https:' || parsed.protocol === 'http:';
	} catch {
		return false;
	}
}

function openExternalFromElement(trigger: HTMLElement): void {
	const encoded = trigger.dataset.extPayload;
	if (!encoded) return;
	const url = decodeProtectedPayload(encoded).trim();
	if (!isSafeExternalUrl(url)) return;
	window.open(url, '_blank', 'noopener,noreferrer');
}

function setupContactDialog(): void {
	const dialog = document.getElementById('protected-contact-dialog') as HTMLDialogElement | null;
	if (!dialog) return;

	const addressEl = dialog.querySelector<HTMLElement>('[data-contact-address]');
	const labelEl = dialog.querySelector<HTMLElement>('[data-contact-heading]');
	const copyButton = dialog.querySelector<HTMLButtonElement>('[data-contact-copy]');
	const mailButton = dialog.querySelector<HTMLButtonElement>('[data-contact-mail]');
	const closeButton = dialog.querySelector<HTMLButtonElement>('[data-contact-close]');
	const statusEl = dialog.querySelector<HTMLElement>('[data-contact-status]');

	let activeEmail = '';

	const clearState = () => {
		activeEmail = '';
		if (addressEl) addressEl.textContent = '';
		if (statusEl) statusEl.textContent = '';
	};

	const openContact = (trigger: HTMLElement) => {
		const encoded = trigger.dataset.contactPayload;
		if (!encoded) return;
		const email = decodeProtectedPayload(encoded).trim();
		if (!email || !email.includes('@')) return;

		activeEmail = email;
		if (labelEl) {
			labelEl.textContent = trigger.dataset.contactTitle || 'Contact email';
		}
		if (addressEl) {
			addressEl.textContent = email;
		}
		if (statusEl) {
			statusEl.textContent = '';
		}
		if (typeof dialog.showModal === 'function') {
			dialog.showModal();
		} else {
			dialog.setAttribute('open', '');
		}
	};

	document.addEventListener('click', (event) => {
		const target = event.target instanceof Element ? event.target : null;
		const contactTrigger = target?.closest<HTMLElement>('[data-contact-payload]');
		if (contactTrigger) {
			event.preventDefault();
			openContact(contactTrigger);
			return;
		}

		const externalTrigger = target?.closest<HTMLElement>('[data-ext-payload]');
		if (externalTrigger) {
			event.preventDefault();
			openExternalFromElement(externalTrigger);
		}
	});

	document.addEventListener('auxclick', (event) => {
		if (event.button !== 1) return;
		const target = event.target instanceof Element ? event.target : null;
		const externalTrigger = target?.closest<HTMLElement>('[data-ext-payload]');
		if (externalTrigger) {
			event.preventDefault();
			openExternalFromElement(externalTrigger);
		}
	});

	copyButton?.addEventListener('click', async () => {
		if (!activeEmail) return;
		try {
			await navigator.clipboard.writeText(activeEmail);
			if (statusEl) statusEl.textContent = 'Copied to clipboard.';
		} catch {
			if (statusEl) statusEl.textContent = 'Select and copy the address above.';
		}
	});

	mailButton?.addEventListener('click', () => {
		if (!activeEmail) return;
		const scheme = ['mai', 'lto:'].join('');
		window.location.assign(`${scheme}${activeEmail}`);
	});

	closeButton?.addEventListener('click', () => {
		dialog.close();
	});

	dialog.addEventListener('click', (event) => {
		if (event.target === dialog) {
			dialog.close();
		}
	});

	dialog.addEventListener('close', clearState);
}

setupContactDialog();
