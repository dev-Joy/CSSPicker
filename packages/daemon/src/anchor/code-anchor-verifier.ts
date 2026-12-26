export { maskCode } from './verifier/code-mask.js';
export { escapeRegExp } from './verifier/fingerprint-match.js';
export type { AnchorFs, VerifyAnchorInput } from './verifier/verify-anchor.js';
export {
  verifyAnchor,
  createCodeAnchorVerifier,
  syncLocationWithVerification,
} from './verifier/verify-anchor.js';
