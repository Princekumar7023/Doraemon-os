/**
 * Stand-in for the phone's lock. Jest applies it to every test: there is a PIN, and the next
 * prompt succeeds unless a test says otherwise.
 */
export const SecurityLevel = { NONE: 0, SECRET: 1, BIOMETRIC_WEAK: 2, BIOMETRIC_STRONG: 3 };

export const __auth = {
  level: 1,
  result: { success: true } as { success: boolean; error?: string },
  prompts: [] as string[],
  reset() {
    __auth.level = 1;
    __auth.result = { success: true };
    __auth.prompts = [];
  },
};

export async function getEnrolledLevelAsync() {
  return __auth.level;
}

export async function authenticateAsync(options?: { promptMessage?: string }) {
  __auth.prompts.push(options?.promptMessage ?? '');
  return __auth.result;
}
