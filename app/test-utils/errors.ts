/** A request that got no answer, as postgrest-js reports it. */
export const NETWORK_ERROR = { message: 'TypeError: Network request failed', code: '' };

/** The server answering "no": here, a table the signed-in role has no grant on. */
export const DENIED_ERROR = { message: 'permission denied for table tasks', code: '42501' };
