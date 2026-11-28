/**
 * Lightweight anti-harvester payload encoding so static HTML never embeds raw
 * email addresses, `mailto:` URIs, or profile/repository URLs for passive
 * regex scrapers. This is an anti-harvesting layer (not cryptographic secrecy);
 * sensitive data that requires true secrecy belongs in the AES-256-GCM vault.
 */

const DEFAULT_SEED = 0x5a;

function bytesToBase64(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary);
}

function base64ToBytes(encoded: string): Uint8Array {
	const binary = atob(encoded);
	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index += 1) {
		bytes[index] = binary.charCodeAt(index);
	}
	return bytes;
}

export function encodeProtectedPayload(value: string, seed = DEFAULT_SEED): string {
	const input = new TextEncoder().encode(value);
	const salt = seed & 0xff || DEFAULT_SEED;
	const output = new Uint8Array(input.length + 1);
	output[0] = salt;
	for (let index = 0; index < input.length; index += 1) {
		const mask = (salt + index * 31) & 0xff;
		output[index + 1] = input[index] ^ mask;
	}
	return bytesToBase64(output);
}

export function decodeProtectedPayload(encoded: string): string {
	const raw = base64ToBytes(encoded);
	if (raw.length < 2) {
		return '';
	}
	const salt = raw[0];
	const output = new Uint8Array(raw.length - 1);
	for (let index = 0; index < output.length; index += 1) {
		const mask = (salt + index * 31) & 0xff;
		output[index] = raw[index + 1] ^ mask;
	}
	return new TextDecoder().decode(output);
}

export function obfuscateDisplayFallback(email: string): string {
	const trimmed = email.trim();
	const atIndex = trimmed.indexOf('@');
	if (atIndex <= 0) {
		return trimmed;
	}
	const local = trimmed.slice(0, atIndex);
	const domain = trimmed.slice(atIndex + 1).replaceAll('.', ' [dot] ');
	return `${local} [at] ${domain}`;
}
