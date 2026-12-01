import { digest } from './held-text-pins.mjs';

export const sha256 = value => digest(value);
export const points = value => Array.from(value);
export const nonempty = value => typeof value === 'string' && value.trim().length > 0;
