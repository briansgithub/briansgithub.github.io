import vaultData from './resume.vault.json';
import type { ResumeVault } from '../utils/resume-crypto';

export type {
	ResumeContactLinks,
	ResumeData,
	ResumeEducation,
	ResumeExperience,
	ResumeProject,
	ResumeSkillGroup,
	ResumeVault,
	ResumeVaultPdfMeta,
} from '../utils/resume-crypto';

/**
 * Plaintext résumé content lives locally in Git-ignored `src/content/_drafts/resume/`.
 * Run `npm run resume:seal` to re-encrypt `src/data/resume.vault.json` and
 * `public/files/resume-pdf.enc`.
 */
export const resumeVault = vaultData as ResumeVault;
export const resumePlaceholder = false;
