#!/usr/bin/env node

import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { sealResumePayload } from '../src/utils/resume-crypto.ts';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const DEFAULT_SOURCE = path.join(REPO_ROOT, 'src', 'content', '_drafts', 'resume', 'resume.json');
const DEFAULT_PDF = path.join(
	REPO_ROOT,
	'src',
	'content',
	'_drafts',
	'resume',
	'brian-ellsworth-resume.pdf',
);
const VAULT_OUTPUT = path.join(REPO_ROOT, 'src', 'data', 'resume.vault.json');
const PDF_OUTPUT = path.join(REPO_ROOT, 'public', 'files', 'resume-pdf.enc');
const SITE_URL = 'https://bellsworth.dev';
const MIN_PASSPHRASE_LENGTH = 8;

function usage() {
	console.log(`Encrypt local résumé JSON and PDF into committed AES-256-GCM vault files.

Usage:
  npm run resume:seal -- [--source <path>] [--pdf <path>] [--no-pdf]

Environment:
  RESUME_PASSPHRASE   Optional passphrase (otherwise prompted interactively with masked input).

Defaults:
  --source  src/content/_drafts/resume/resume.json
  --pdf     src/content/_drafts/resume/brian-ellsworth-resume.pdf

Outputs (committed ciphertext only):
  src/data/resume.vault.json
  public/files/resume-pdf.enc`);
}

function parseArgs(argv) {
	const options = {
		source: DEFAULT_SOURCE,
		pdf: DEFAULT_PDF,
		includePdf: true,
		help: false,
	};
	for (let index = 0; index < argv.length; index += 1) {
		const arg = argv[index];
		if (arg === '--help' || arg === '-h') {
			options.help = true;
		} else if (arg === '--source') {
			options.source = path.resolve(argv[index + 1] ?? '');
			index += 1;
		} else if (arg === '--pdf') {
			options.pdf = path.resolve(argv[index + 1] ?? '');
			index += 1;
		} else if (arg === '--no-pdf') {
			options.includePdf = false;
		} else {
			throw new Error(`Unknown argument: ${arg}`);
		}
	}
	return options;
}

function validateResumeData(data) {
	if (!data || typeof data !== 'object') {
		throw new Error('Résumé JSON must be an object.');
	}
	if (typeof data.summary !== 'string' || !data.summary.trim()) {
		throw new Error('Résumé JSON requires a non-empty string "summary".');
	}
	for (const key of ['experience', 'projects', 'education', 'skills']) {
		if (!Array.isArray(data[key])) {
			throw new Error(`Résumé JSON requires an array "${key}".`);
		}
	}
	return data;
}

function promptHidden(promptText) {
	return new Promise((resolve, reject) => {
		if (!process.stdin.isTTY) {
			reject(
				new Error(
					'Non-interactive terminal detected. Set RESUME_PASSPHRASE in the environment or run in an interactive shell.',
				),
			);
			return;
		}
		process.stdout.write(promptText);
		const stdin = process.stdin;
		const wasRaw = stdin.isRaw;
		stdin.setRawMode(true);
		stdin.resume();
		stdin.setEncoding('utf8');

		let value = '';
		const cleanup = () => {
			stdin.setRawMode(Boolean(wasRaw));
			stdin.pause();
			stdin.removeListener('data', onData);
		};
		const onData = (chunk) => {
			for (const ch of chunk) {
				if (ch === '\u0003') {
					cleanup();
					process.stdout.write('\n');
					reject(new Error('Cancelled by user.'));
					return;
				}
				if (ch === '\r' || ch === '\n') {
					cleanup();
					process.stdout.write('\n');
					resolve(value);
					return;
				}
				if (ch === '\u007f' || ch === '\b') {
					value = value.slice(0, -1);
					continue;
				}
				value += ch;
			}
		};
		stdin.on('data', onData);
	});
}

async function resolvePassphrase() {
	const fromEnv = process.env.RESUME_PASSPHRASE?.trim();
	if (fromEnv) {
		if (fromEnv.length < MIN_PASSPHRASE_LENGTH) {
			throw new Error(
				`RESUME_PASSPHRASE must be at least ${MIN_PASSPHRASE_LENGTH} characters long.`,
			);
		}
		return fromEnv;
	}

	const first = (await promptHidden('Enter résumé access code (min 8 chars): ')).trim();
	if (first.length < MIN_PASSPHRASE_LENGTH) {
		throw new Error(`Access code must be at least ${MIN_PASSPHRASE_LENGTH} characters long.`);
	}
	const second = (await promptHidden('Confirm résumé access code: ')).trim();
	if (first !== second) {
		throw new Error('Access codes did not match.');
	}
	return first;
}

async function main() {
	const options = parseArgs(process.argv.slice(2));
	if (options.help) {
		usage();
		return;
	}

	if (!existsSync(options.source)) {
		throw new Error(
			`Plaintext résumé source not found at ${path.relative(REPO_ROOT, options.source)}.`,
		);
	}
	const resume = validateResumeData(JSON.parse(await readFile(options.source, 'utf8')));

	let pdfBytes;
	if (options.includePdf) {
		if (!existsSync(options.pdf)) {
			throw new Error(
				`Plaintext résumé PDF not found at ${path.relative(REPO_ROOT, options.pdf)} (pass --no-pdf to omit).`,
			);
		}
		pdfBytes = new Uint8Array(await readFile(options.pdf));
	}

	const passphrase = await resolvePassphrase();
	const { vault, pdfCiphertext } = await sealResumePayload(resume, passphrase, {
		pdfBytes,
		pdfPath: '/files/resume-pdf.enc',
		pdfFilename: 'brian-ellsworth-resume.pdf',
	});

	await mkdir(path.dirname(VAULT_OUTPUT), { recursive: true });
	await writeFile(VAULT_OUTPUT, `${JSON.stringify(vault, null, '\t')}\n`, 'utf8');

	if (pdfCiphertext) {
		await mkdir(path.dirname(PDF_OUTPUT), { recursive: true });
		await writeFile(PDF_OUTPUT, pdfCiphertext);
	}

	console.log(`Sealed résumé vault: ${path.relative(REPO_ROOT, VAULT_OUTPUT)}`);
	if (pdfCiphertext) {
		console.log(
			`Sealed résumé PDF:   ${path.relative(REPO_ROOT, PDF_OUTPUT)} (${pdfCiphertext.byteLength} bytes)`,
		);
	}
	console.log('\nShareable magic link (the #code fragment is never sent to any server):');
	console.log(`  ${SITE_URL}/resume/#${encodeURIComponent(passphrase)}`);
}

main().catch((error) => {
	console.error(`resume:seal: ${error.message}`);
	process.exitCode = 1;
});
