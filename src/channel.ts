/**
 * Which build this is: the real app ("main") or the beta that is tried out next to it ("beta").
 * Both live on the same web address (github.io), so they would share browser storage. The beta therefore
 * has its own database, its own localStorage keys and its own tab channel, and it never talks to the sync server.
 * Set by the build: VITE_CHANNEL=beta.
 */
const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;

export const IS_BETA = env?.VITE_CHANNEL === 'beta';
export const CHANNEL: 'main' | 'beta' = IS_BETA ? 'beta' : 'main';
/** Added to every localStorage key in the beta. */
export const STORAGE_PREFIX = IS_BETA ? 'beta:' : '';
