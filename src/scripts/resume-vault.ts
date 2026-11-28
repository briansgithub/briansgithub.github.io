import {
	unsealPdfBytes,
	unsealResumePayload,
	type ResumeData,
	type ResumeVault,
} from '../utils/resume-crypto';

function createEl<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	options: { className?: string; text?: string; id?: string } = {},
): HTMLElementTagNameMap[K] {
	const element = document.createElement(tag);
	if (options.className) element.className = options.className;
	if (options.text !== undefined) element.textContent = options.text;
	if (options.id) element.id = options.id;
	return element;
}

function isSafeInternalPath(value: string): boolean {
	return value.startsWith('/') && !value.startsWith('//');
}

function isSafeExternalUrl(value: string): boolean {
	try {
		const parsed = new URL(value);
		return parsed.protocol === 'https:' || parsed.protocol === 'http:';
	} catch {
		return false;
	}
}

function renderResume(
	container: HTMLElement,
	data: ResumeData,
	vault: ResumeVault,
	key: CryptoKey,
	onLock: () => void,
): void {
	container.replaceChildren();

	const summaryEl = createEl('p', {
		className: 'lede resume-unlocked__summary',
		text: data.summary,
	});
	container.append(summaryEl);

	const actionsWrap = createEl('div', { className: 'resume-actions' });
	const actionsNav = createEl('nav', { className: 'action-links' });
	actionsNav.setAttribute('aria-label', 'Résumé links');

	let pdfStatus: HTMLParagraphElement | null = null;

	if (vault.pdf) {
		const pdfMeta = vault.pdf;
		const downloadButton = createEl('button', {
			className: 'action-links__link action-links__link--primary',
			text: 'Download PDF',
		});
		downloadButton.type = 'button';
		downloadButton.addEventListener('click', async () => {
			downloadButton.disabled = true;
			downloadButton.textContent = 'Decrypting PDF…';
			if (pdfStatus) pdfStatus.textContent = '';
			try {
				const response = await fetch(pdfMeta.path, { cache: 'no-store' });
				if (!response.ok) {
					throw new Error(`HTTP ${response.status}`);
				}
				const encryptedBytes = new Uint8Array(await response.arrayBuffer());
				const pdfBytes = await unsealPdfBytes(encryptedBytes, pdfMeta, key);
				const blob = new Blob([pdfBytes], { type: 'application/pdf' });
				const objectUrl = URL.createObjectURL(blob);
				const link = document.createElement('a');
				link.href = objectUrl;
				link.download = pdfMeta.filename || 'brian-ellsworth-resume.pdf';
				document.body.append(link);
				link.click();
				link.remove();
				window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
				if (pdfStatus) pdfStatus.textContent = 'PDF decrypted locally and downloaded.';
			} catch {
				if (pdfStatus) {
					pdfStatus.textContent = 'Could not decrypt the PDF. Try Print / Save PDF instead.';
				}
			} finally {
				downloadButton.disabled = false;
				downloadButton.textContent = 'Download PDF';
			}
		});
		actionsNav.append(downloadButton);
	}

	const printButton = createEl('button', {
		className: 'action-links__link action-links__link--secondary',
		text: 'Print / Save PDF',
	});
	printButton.type = 'button';
	printButton.addEventListener('click', () => window.print());
	actionsNav.append(printButton);

	if (data.contact?.email) {
		const email = data.contact.email;
		const emailButton = createEl('button', {
			className: 'action-links__link action-links__link--secondary',
			text: 'Email',
		});
		emailButton.type = 'button';
		emailButton.addEventListener('click', () => {
			window.location.href = `mailto:${email}`;
		});
		actionsNav.append(emailButton);
	}

	if (data.contact?.github && isSafeExternalUrl(data.contact.github)) {
		const githubUrl = data.contact.github;
		const githubButton = createEl('button', {
			className: 'action-links__link action-links__link--secondary',
			text: 'GitHub',
		});
		githubButton.type = 'button';
		githubButton.addEventListener('click', () => {
			window.open(githubUrl, '_blank', 'noopener,noreferrer');
		});
		actionsNav.append(githubButton);
	}

	if (data.contact?.linkedin && isSafeExternalUrl(data.contact.linkedin)) {
		const linkedinUrl = data.contact.linkedin;
		const linkedinButton = createEl('button', {
			className: 'action-links__link action-links__link--secondary',
			text: 'LinkedIn',
		});
		linkedinButton.type = 'button';
		linkedinButton.addEventListener('click', () => {
			window.open(linkedinUrl, '_blank', 'noopener,noreferrer');
		});
		actionsNav.append(linkedinButton);
	}

	const lockButton = createEl('button', {
		className: 'action-links__link action-links__link--secondary',
		text: 'Lock',
	});
	lockButton.type = 'button';
	lockButton.addEventListener('click', onLock);
	actionsNav.append(lockButton);

	actionsWrap.append(actionsNav);
	pdfStatus = createEl('p', { className: 'resume-actions__status' });
	pdfStatus.setAttribute('role', 'status');
	pdfStatus.setAttribute('aria-live', 'polite');
	actionsWrap.append(pdfStatus);
	container.append(actionsWrap);

	if (data.contact?.email) {
		const printMeta = createEl('p', {
			className: 'resume-print-contact',
			text: [data.contact.email, data.contact.linkedin, data.contact.github]
				.filter(Boolean)
				.join(' · '),
		});
		container.append(printMeta);
	}

	// Experience
	const experienceSection = createEl('section', { className: 'resume-section' });
	experienceSection.setAttribute('aria-labelledby', 'experience-heading');
	experienceSection.append(createEl('h2', { id: 'experience-heading', text: 'Experience' }));
	const experienceList = createEl('div');
	for (const item of data.experience) {
		const article = createEl('article', { className: 'resume-item' });
		const header = createEl('header');
		header.append(createEl('h3', { text: item.role }));
		header.append(createEl('p', { text: item.organization }));
		header.append(createEl('span', { text: `${item.period} · ${item.location}` }));
		article.append(header);

		const ul = createEl('ul');
		for (const highlight of item.highlights) {
			ul.append(createEl('li', { text: highlight }));
		}
		article.append(ul);
		experienceList.append(article);
	}
	experienceSection.append(experienceList);
	container.append(experienceSection);

	// Selected projects
	const projectsSection = createEl('section', { className: 'resume-section' });
	projectsSection.setAttribute('aria-labelledby', 'projects-heading');
	projectsSection.append(createEl('h2', { id: 'projects-heading', text: 'Selected projects' }));
	const projectsList = createEl('div');
	for (const item of data.projects) {
		const article = createEl('article', { className: 'resume-item' });
		const header = createEl('header');
		const heading = createEl('h3');
		if (item.href && isSafeInternalPath(item.href)) {
			const link = createEl('a', { text: item.name });
			link.href = item.href;
			heading.append(link);
		} else {
			heading.textContent = item.name;
		}
		header.append(heading);
		header.append(createEl('p', { text: item.summary }));
		header.append(createEl('span', { text: item.period }));
		article.append(header);

		const ul = createEl('ul');
		for (const highlight of item.highlights) {
			ul.append(createEl('li', { text: highlight }));
		}
		article.append(ul);
		projectsList.append(article);
	}
	projectsSection.append(projectsList);
	container.append(projectsSection);

	// Education
	const educationSection = createEl('section', { className: 'resume-section' });
	educationSection.setAttribute('aria-labelledby', 'education-heading');
	educationSection.append(createEl('h2', { id: 'education-heading', text: 'Education' }));
	const educationList = createEl('div');
	for (const item of data.education) {
		const article = createEl('article', { className: 'resume-item' });
		const header = createEl('header');
		header.append(createEl('h3', { text: item.credential }));
		header.append(createEl('p', { text: item.institution }));
		header.append(createEl('span', { text: item.period }));
		article.append(header);
		if (item.details) {
			article.append(createEl('p', { text: item.details }));
		}
		educationList.append(article);
	}
	educationSection.append(educationList);
	container.append(educationSection);

	// Technical practice
	const skillsSection = createEl('section', { className: 'resume-section' });
	skillsSection.setAttribute('aria-labelledby', 'skills-heading');
	skillsSection.append(createEl('h2', { id: 'skills-heading', text: 'Technical practice' }));
	const skillGrid = createEl('div', { className: 'skill-grid' });
	for (const group of data.skills) {
		const article = createEl('article');
		article.append(createEl('h3', { text: group.category }));
		article.append(createEl('p', { text: group.items.join(' · ') }));
		skillGrid.append(article);
	}
	skillsSection.append(skillGrid);
	container.append(skillsSection);
}

function initResumeVault(): void {
	const vaultDataEl = document.getElementById('resume-vault-data');
	const gateEl = document.getElementById('resume-gate');
	const unlockedEl = document.getElementById('resume-unlocked');
	const form = document.getElementById('resume-gate-form') as HTMLFormElement | null;
	const input = document.getElementById('resume-access-code') as HTMLInputElement | null;
	const toggleButton = document.getElementById('resume-code-toggle') as HTMLButtonElement | null;
	const submitButton = document.getElementById('resume-unlock-submit') as HTMLButtonElement | null;
	const errorEl = document.getElementById('resume-gate-error');

	if (!vaultDataEl || !gateEl || !unlockedEl || !form || !input || !submitButton) {
		return;
	}

	let vault: ResumeVault;
	try {
		vault = JSON.parse(vaultDataEl.textContent || '{}') as ResumeVault;
	} catch {
		if (errorEl) errorEl.textContent = 'Encrypted résumé payload could not be loaded.';
		return;
	}

	const setBusy = (busy: boolean) => {
		input.disabled = busy;
		submitButton.disabled = busy;
		submitButton.textContent = busy ? 'Unlocking…' : 'Unlock résumé';
	};

	const showLockScreen = () => {
		unlockedEl.replaceChildren();
		unlockedEl.hidden = true;
		gateEl.hidden = false;
		input.value = '';
		if (errorEl) errorEl.textContent = '';
		input.focus();
	};

	const attemptUnlock = async (passphrase: string, fromMagicLink: boolean) => {
		const candidate = passphrase.trim();
		if (!candidate) {
			if (errorEl) errorEl.textContent = 'Enter an access code to view the résumé.';
			return;
		}
		setBusy(true);
		if (errorEl) errorEl.textContent = '';
		try {
			const { data, key } = await unsealResumePayload(vault, candidate);
			renderResume(unlockedEl, data, vault, key, showLockScreen);
			gateEl.hidden = true;
			unlockedEl.hidden = false;
			input.value = '';
		} catch {
			if (errorEl) {
				errorEl.textContent = fromMagicLink
					? 'The access code in that link did not unlock the résumé. Enter a valid code below or request a new link.'
					: 'Incorrect access code. Check the code or link provided.';
			}
		} finally {
			setBusy(false);
		}
	};

	toggleButton?.addEventListener('click', () => {
		const revealing = input.type === 'password';
		input.type = revealing ? 'text' : 'password';
		toggleButton.textContent = revealing ? 'Hide' : 'Show';
		toggleButton.setAttribute('aria-pressed', String(revealing));
	});

	form.addEventListener('submit', (event) => {
		event.preventDefault();
		void attemptUnlock(input.value, false);
	});

	// Support shareable magic links like https://bellsworth.dev/resume/#<passphrase>.
	// Clear the hash immediately so the code does not linger in the address bar or browser history.
	const tryUnlockFromHash = () => {
		const rawHash = window.location.hash;
		if (rawHash.length <= 1) return;
		let fragmentCode = '';
		try {
			fragmentCode = decodeURIComponent(rawHash.slice(1)).trim();
		} catch {
			fragmentCode = rawHash.slice(1).trim();
		}
		window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
		if (fragmentCode) {
			void attemptUnlock(fragmentCode, true);
		}
	};

	window.addEventListener('hashchange', tryUnlockFromHash);
	tryUnlockFromHash();
}

initResumeVault();
