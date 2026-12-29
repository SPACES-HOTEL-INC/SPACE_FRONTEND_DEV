import type { Session } from '../types'

function getCacheScope(session: Session) {
  const identity =
    session.user?.id ||
    session.userId ||
    session.user?.email?.trim().toLowerCase() ||
    session.email?.trim().toLowerCase()

  return identity ? encodeURIComponent(identity) : null
}

export function getProfileCacheKey(session: Session) {
  const scope = getCacheScope(session)
  return scope ? `spaces-hm-profile:${scope}` : null
}

export function getOverviewCacheKey(session: Session) {
  const scope = getCacheScope(session)
  return scope ? `spaces-hm-overview:${scope}` : null
}

export function clearDashboardCache(session: Session | null) {
  if (!session) return

  const keys = [getProfileCacheKey(session), getOverviewCacheKey(session)]
  try {
    for (const key of keys) {
      if (key) window.localStorage.removeItem(key)
    }
  } catch (error) {
    console.error('Unable to clear cached dashboard data:', error)
  }
}
