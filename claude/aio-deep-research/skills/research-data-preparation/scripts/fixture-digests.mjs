import { createHash } from 'node:crypto';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const jsonDigest = value => sha256(JSON.stringify(value));
export const serializedUtf8Digest = serialized => createHash('sha256').update(serialized, 'utf8').digest('hex');
