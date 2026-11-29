/**
 * Shared Web Crypto primitives (PBKDF2-HMAC-SHA256 + AES-256-GCM) used both by
 * Node 24 (`scripts/seal-resume.mjs` and tests) and in the browser
 * (`src/scripts/resume-vault.ts`).
 */

export interface ResumeExperience {
	role: string;
	organization: string;
	period: string;
	location: string;
	highlights: string[];
}

export interface ResumeProject {
	name: string;
	summary: string;
	period: string;
	href?: string;
	highlights: string[];
}

export interface ResumeEducation {
	credential: string;
	institution: string;
	period: string;
	details?: string;
}

export interface ResumeSkillGroup {
	category: string;
	items: string[];
}

export interface ResumeContactLinks {
	email?: string;
	github?: string;
	linkedin?: string;
}

export interface ResumeData {
	summary: string;
	contact?: ResumeContactLinks;
	experience: ResumeExperience[];
	projects: ResumeProject[];
	education: ResumeEducation[];
	skills: ResumeSkillGroup[];
}

export interface ResumeVaultPdfMeta {
	path: string;
	iv: string;
	aad: string;
	filename: string;
	sizeBytes: number;
}

export interface ResumeVault {
	version: 1;
	kdf: {
		name: 'PBKDF2';
		hash: 'SHA-256';
		iterations: number;
		salt: string;
	};
	resume: {
		iv: string;
		aad: string;
		ciphertext: string;
	};
	pdf?: ResumeVaultPdfMeta;
}

export const RESUME_KDF_ITERATIONS = 600_000;
export const RESUME_JSON_AAD = 'bellsworth-resume-json-v1';
export const RESUME_PDF_AAD = 'bellsworth-resume-pdf-v1';

export function bytesToBase64(bytes: Uint8Array): string {
	let binary = '';
	const chunkSize = 0x8000;
	for (let offset = 0; offset < bytes.length; offset += chunkSize) {
		const slice = bytes.subarray(offset, offset + chunkSize);
		binary += String.fromCharCode(...slice);
	}
	return btoa(binary);
}

export function base64ToBytes(encoded: string): Uint8Array<ArrayBuffer> {
	const binary = atob(encoded);
	const buffer = new ArrayBuffer(binary.length);
	const bytes = new Uint8Array(buffer);
	for (let index = 0; index < binary.length; index += 1) {
		bytes[index] = binary.charCodeAt(index);
	}
	return bytes;
}

function getSubtle(): SubtleCrypto {
	const subtle = globalThis.crypto?.subtle;
	if (!subtle) {
		throw new Error('Web Crypto API (crypto.subtle) is unavailable in this environment.');
	}
	return subtle;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
	const copy = new Uint8Array(bytes.byteLength);
	copy.set(bytes);
	return copy.buffer;
}

export async function deriveResumeKey(
	passphrase: string,
	salt: Uint8Array,
	iterations = RESUME_KDF_ITERATIONS,
): Promise<CryptoKey> {
	const subtle = getSubtle();
	const keyMaterial = await subtle.importKey(
		'raw',
		new TextEncoder().encode(passphrase),
		'PBKDF2',
		false,
		['deriveKey'],
	);
	return subtle.deriveKey(
		{
			name: 'PBKDF2',
			salt: toArrayBuffer(salt),
			iterations,
			hash: 'SHA-256',
		},
		keyMaterial,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt'],
	);
}

export interface SealedResumeOutput {
	vault: ResumeVault;
	pdfCiphertext?: Uint8Array;
}

export async function sealResumePayload(
	resume: ResumeData,
	passphrase: string,
	options: {
		iterations?: number;
		pdfBytes?: Uint8Array;
		pdfPath?: string;
		pdfFilename?: string;
	} = {},
): Promise<SealedResumeOutput> {
	const normalized = passphrase.trim();
	if (!normalized) {
		throw new Error('Passphrase must not be empty.');
	}
	const subtle = getSubtle();
	const iterations = options.iterations ?? RESUME_KDF_ITERATIONS;
	const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
	const key = await deriveResumeKey(normalized, salt, iterations);

	const jsonIv = globalThis.crypto.getRandomValues(new Uint8Array(12));
	const jsonPlaintext = new TextEncoder().encode(JSON.stringify(resume));
	const jsonEncrypted = await subtle.encrypt(
		{
			name: 'AES-GCM',
			iv: toArrayBuffer(jsonIv),
			additionalData: toArrayBuffer(new TextEncoder().encode(RESUME_JSON_AAD)),
		},
		key,
		toArrayBuffer(jsonPlaintext),
	);

	const vault: ResumeVault = {
		version: 1,
		kdf: {
			name: 'PBKDF2',
			hash: 'SHA-256',
			iterations,
			salt: bytesToBase64(salt),
		},
		resume: {
			iv: bytesToBase64(jsonIv),
			aad: RESUME_JSON_AAD,
			ciphertext: bytesToBase64(new Uint8Array(jsonEncrypted)),
		},
	};

	let pdfCiphertext: Uint8Array | undefined;
	if (options.pdfBytes && options.pdfBytes.byteLength > 0) {
		const pdfIv = globalThis.crypto.getRandomValues(new Uint8Array(12));
		const pdfEncrypted = await subtle.encrypt(
			{
				name: 'AES-GCM',
				iv: toArrayBuffer(pdfIv),
				additionalData: toArrayBuffer(new TextEncoder().encode(RESUME_PDF_AAD)),
			},
			key,
			toArrayBuffer(options.pdfBytes),
		);
		pdfCiphertext = new Uint8Array(pdfEncrypted);
		vault.pdf = {
			path: options.pdfPath ?? '/files/resume-pdf.enc',
			iv: bytesToBase64(pdfIv),
			aad: RESUME_PDF_AAD,
			filename: options.pdfFilename ?? 'brian-ellsworth-resume.pdf',
			sizeBytes: options.pdfBytes.byteLength,
		};
	}

	return { vault, pdfCiphertext };
}

export async function unsealResumePayload(
	vault: ResumeVault,
	passphrase: string,
): Promise<{ data: ResumeData; key: CryptoKey }> {
	if (vault.version !== 1 || vault.kdf.name !== 'PBKDF2' || vault.kdf.hash !== 'SHA-256') {
		throw new Error('Unsupported résumé vault format.');
	}
	const subtle = getSubtle();
	const salt = base64ToBytes(vault.kdf.salt);
	const key = await deriveResumeKey(passphrase.trim(), salt, vault.kdf.iterations);
	const iv = base64ToBytes(vault.resume.iv);
	const ciphertext = base64ToBytes(vault.resume.ciphertext);
	const plaintext = await subtle.decrypt(
		{
			name: 'AES-GCM',
			iv: toArrayBuffer(iv),
			additionalData: toArrayBuffer(new TextEncoder().encode(vault.resume.aad)),
		},
		key,
		toArrayBuffer(ciphertext),
	);
	const decoded = new TextDecoder().decode(plaintext);
	const data = JSON.parse(decoded) as ResumeData;
	return { data, key };
}

export async function unsealPdfBytes(
	ciphertext: Uint8Array,
	meta: ResumeVaultPdfMeta,
	key: CryptoKey,
): Promise<Uint8Array<ArrayBuffer>> {
	const subtle = getSubtle();
	const iv = base64ToBytes(meta.iv);
	const plaintext = await subtle.decrypt(
		{
			name: 'AES-GCM',
			iv: toArrayBuffer(iv),
			additionalData: toArrayBuffer(new TextEncoder().encode(meta.aad)),
		},
		key,
		toArrayBuffer(ciphertext),
	);
	return new Uint8Array(plaintext);
}
