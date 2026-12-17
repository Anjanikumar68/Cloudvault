import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { authConfig } from '../config/auth.js';

const LINK_COOKIE_PREFIX = 'cloudvault_share_unlock_';
const LINK_PROOF_ISSUER = 'cloudvault-share-link';

/**
 * Generates a high-entropy random token (256-bit) suitable for share URLs.
 */
export function generateShareToken() {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Computes the SHA-256 hex digest of a raw share token.
 * Only hashes are stored in MongoDB; raw tokens are never persisted.
 */
export function hashShareToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function getLinkUnlockCookieName(shareId) {
  return `${LINK_COOKIE_PREFIX}${shareId}`;
}

export function signLinkUnlockProof(shareId, tokenHash) {
  return jwt.sign(
    {
      shareId: String(shareId),
      tokenPrefix: String(tokenHash).slice(0, 16),
    },
    authConfig.jwtSecret,
    {
      expiresIn: '2h',
      issuer: LINK_PROOF_ISSUER,
    }
  );
}

export function verifyLinkUnlockProof(proofToken, shareId, tokenHash) {
  if (!proofToken || typeof proofToken !== 'string') {
    return false;
  }

  try {
    const decoded = jwt.verify(proofToken, authConfig.jwtSecret, {
      issuer: LINK_PROOF_ISSUER,
    });
    return (
      decoded?.shareId === String(shareId) &&
      decoded?.tokenPrefix === String(tokenHash).slice(0, 16)
    );
  } catch {
    return false;
  }
}
