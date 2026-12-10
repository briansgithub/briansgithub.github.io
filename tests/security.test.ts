import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
	decodeProtectedPayload,
	encodeProtectedPayload,
	obfuscateDisplayFallback,
} from '../src/utils/obfuscate.ts';
import {
	sealResumePayload,
	unsealPdfBytes,
	unsealResumePayload,
	type ResumeData,
} from '../src/utils/resume-crypto.ts';

const SAMPLE_RESUME: ResumeData = {
	summary: 'Embedded systems engineer building deterministic firmware and tooling.',
	contact: {
		email: 'contact@example.test',
		github: 'https://github.com/example-owner',
		linkedin: 'https://www.linkedin.com/in/example-owner/',
	},
	experience: [
		{
			role: 'Firmware Engineer',
			organization: 'Example Hardware Labs',
			period: '2022 — 2025',
			location: 'Remote',
			highlights: ['Built low-latency SPI/I2S drivers.'],
		},
	],
	projects: [
		{
			name: 'SignalBox',
			summary: 'Portable logic capture device.',
			period: '2024',
			href: '/projects/signal-box/',
			highlights: ['Streamed 16-channel samples over USB.'],
		},
	],
	education: [
		{
			credential: 'B.S. Computer Engineering',
			institution: 'State University',
			period: '2020',
		},
	],
	skills: [{ category: 'Languages', items: ['C', 'Python'] }],
};

test('protected contact/link encoding hides raw addresses and round-trips cleanly', () => {
	const email = 'recruiter-contact@example.dev';
	const encodedEmail = encodeProtectedPayload(email);
	assert.equal(encodedEmail.includes('@'), false);
	assert.equal(encodedEmail.includes('example.dev'), false);
	assert.equal(decodeProtectedPayload(encodedEmail), email);

	const repo = 'https://github.com/example-owner/private-demo';
	const encodedRepo = encodeProtectedPayload(repo);
	assert.equal(encodedRepo.includes('github.com'), false);
	assert.equal(decodeProtectedPayload(encodedRepo), repo);

	assert.equal(obfuscateDisplayFallback(email), 'recruiter-contact [at] example [dot] dev');
});

test('resume vault encrypts and decrypts structured JSON and PDF bytes with AES-256-GCM', async () => {
	const passphrase = 'correct-horse-battery-staple';
	const fakePdf = new TextEncoder().encode('%PDF-1.7\n% synthetic test payload\n%%EOF\n');

	const { vault, pdfCiphertext } = await sealResumePayload(SAMPLE_RESUME, passphrase, {
		iterations: 10_000,
		pdfBytes: fakePdf,
		pdfPath: '/files/resume-pdf.enc',
		pdfFilename: 'example-resume.pdf',
	});

	const serialized = JSON.stringify(vault);
	assert.equal(serialized.includes('Example Hardware Labs'), false);
	assert.equal(serialized.includes('contact@example.test'), false);
	assert.ok(vault.pdf);
	assert.ok(pdfCiphertext);
	assert.equal(new TextDecoder().decode(pdfCiphertext).includes('%PDF-1.7'), false);

	const { data, key } = await unsealResumePayload(vault, passphrase);
	assert.deepEqual(data, SAMPLE_RESUME);

	const decryptedPdf = await unsealPdfBytes(pdfCiphertext, vault.pdf, key);
	assert.deepEqual(decryptedPdf, fakePdf);
});

test('resume vault rejects wrong passphrases and tampered ciphertext', async () => {
	const passphrase = 'valid-passphrase-123';
	const fakePdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
	const { vault, pdfCiphertext } = await sealResumePayload(SAMPLE_RESUME, passphrase, {
		iterations: 10_000,
		pdfBytes: fakePdf,
	});

	await assert.rejects(() => unsealResumePayload(vault, 'wrong-passphrase-999'));

	const tamperedVault = structuredClone(vault);
	tamperedVault.resume.aad = 'tampered-aad';
	await assert.rejects(() => unsealResumePayload(tamperedVault, passphrase));

	const { key } = await unsealResumePayload(vault, passphrase);
	const pdfMeta = vault.pdf;
	assert.ok(pdfMeta);
	assert.ok(pdfCiphertext);
	const tamperedPdf = new Uint8Array(pdfCiphertext);
	tamperedPdf[0] ^= 0xff;
	await assert.rejects(() => unsealPdfBytes(tamperedPdf, pdfMeta, key));
});

test('robots.txt blocks AI crawlers and omits sitemap advertisements', async () => {
	const robots = await readFile(new URL('../public/robots.txt', import.meta.url), 'utf8');
	assert.equal(/^\s*Sitemap:/im.test(robots), false);
	assert.match(robots, /User-agent:\s*GPTBot/i);
	assert.match(robots, /User-agent:\s*ClaudeBot/i);
	assert.match(robots, /User-agent:\s*\*[\s\S]*Disallow:\s*\/\s*$/im);
	assert.match(robots, /Allow:\s*\/apps\/acquiring\/privacy\//i);
});
