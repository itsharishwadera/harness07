import { getApiRequestConnection } from '@/api/client'
import { type CredentialPoolResponse, getEnvVars, listCredentialPool, listOAuthProviders } from '@/hermes'
import { queryClient } from '@/lib/query-client'
import type { EnvVarInfo, OAuthProvider } from '@/types/hermes'

/**
 * Settings → Providers reads (harness07). The lists live in the shared query cache, so reopening
 * the page draws the last answer at once and refreshes it behind the scenes instead of showing a
 * skeleton for every visit, and opening Settings warms them before the user reaches the page.
 *
 * Keyed by the gateway connection as well as the profile: the same profile name on another
 * machine is a different set of accounts.
 */

const STALE_MS = 5_000

// The connection the request will actually go to (the same one the API client routes by).
const scopeKey = (profile?: null | string) =>
  `${getApiRequestConnection() ?? 'local'}::${(profile ?? '').trim() || 'default'}`

export const oauthProvidersQueryKey = (profile?: null | string) => ['settings-oauth-providers', scopeKey(profile)]

export const envVarsQueryKey = (profile?: null | string) => ['settings-env-vars', scopeKey(profile)]

export const oauthProvidersQuery = (profile?: null | string) => ({
  queryFn: async (): Promise<OAuthProvider[]> => (await listOAuthProviders(profile)).providers,
  queryKey: oauthProvidersQueryKey(profile),
  staleTime: STALE_MS
})

export const envVarsQuery = (profile?: null | string) => ({
  queryFn: (): Promise<Record<string, EnvVarInfo>> => getEnvVars(profile),
  queryKey: envVarsQueryKey(profile),
  staleTime: STALE_MS
})

export const credentialPoolQueryKey = (profile?: null | string) => ['settings-credential-pool', scopeKey(profile)]

/** Every saved account per provider (Accounts → a connected card's account list). */
export const credentialPoolQuery = (profile?: null | string) => ({
  queryFn: (): Promise<CredentialPoolResponse> => listCredentialPool(profile),
  queryKey: credentialPoolQueryKey(profile),
  staleTime: STALE_MS
})

/** Start the reads (no-op while fresh) so the Providers page is ready when the user gets there. */
export function prefetchProviderSettings(profile?: null | string) {
  void queryClient.prefetchQuery(oauthProvidersQuery(profile))
  void queryClient.prefetchQuery(envVarsQuery(profile))
  void queryClient.prefetchQuery(credentialPoolQuery(profile))
}
