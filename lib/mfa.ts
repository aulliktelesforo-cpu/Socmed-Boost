import type { SupabaseClient } from '@supabase/supabase-js';

export type MfaState = { currentLevel: 'aal1'|'aal2'; nextLevel: 'aal1'|'aal2' };

// The caller must first verify the user using auth.getUser(). Supplying the JWT
// explicitly makes Supabase check the token and fetch current factor information.
export async function readMfaState(db: Pick<SupabaseClient, 'auth'>): Promise<MfaState|null> {
  try {
    const session = await db.auth.getSession();
    const token = session.data.session?.access_token;
    if (session.error || !token) return null;
    const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel(token);
    if (error || !data) return null;
    const { currentLevel, nextLevel } = data;
    if ((currentLevel !== 'aal1' && currentLevel !== 'aal2') ||
        (nextLevel !== 'aal1' && nextLevel !== 'aal2')) return null;
    // The SDK's open-ended assurance-level type is wider than MfaState.
    // Map only the two validated literals to the closed application type.
    return {
      currentLevel: currentLevel === 'aal2' ? 'aal2' : 'aal1',
      nextLevel: nextLevel === 'aal2' ? 'aal2' : 'aal1',
    };
  } catch { return null; }
}

export function allowsAccess(state: MfaState|null): boolean {
  return !!state && (state.currentLevel === 'aal2' || state.nextLevel === 'aal1');
}
