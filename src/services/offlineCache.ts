import type { GameEntry, FriendWithDetails, FollowerEntry } from '../types';
import { logger } from './logger';

/**
 * Offline cache utilities for storing and retrieving data when offline
 * Uses localStorage for simplicity (could be upgraded to IndexedDB if needed)
 */

const CACHE_PREFIX = 'switch-library-offline-cache';
const CACHE_VERSION = '1';

// Cache keys
const KEYS = {
  LIBRARY: `${CACHE_PREFIX}-library-v${CACHE_VERSION}`,
  FRIENDS: `${CACHE_PREFIX}-friends-v${CACHE_VERSION}`,
  FOLLOWERS: `${CACHE_PREFIX}-followers-v${CACHE_VERSION}`,
  LAST_SYNC: `${CACHE_PREFIX}-last-sync-v${CACHE_VERSION}`,
};

// Object identity also distinguishes signing out and back into the same account.
let session: Readonly<{ userId: string }> | null = null;

export function getOfflineCacheSession() {
  return session;
}

export function setOfflineCacheUser(userId: string | null): void {
  if (userId && userId === session?.userId) return;
  session = userId ? { userId } : null;

  // On a cold start retain only snapshots belonging to the restored session.
  for (const key of Object.values(KEYS)) {
    try {
      if (!userId || !readCache(key, userId)) localStorage.removeItem(key);
    } catch (error) {
      logger.error('Failed to remove offline cache', error);
    }
  }
}

function writeCache(key: string, userId: string, data: Record<string, unknown>): void {
  if (session?.userId !== userId) return;
  try {
    localStorage.setItem(key, JSON.stringify({ userId, ...data, timestamp: Date.now() }));
    logger.cache('set', key);
  } catch (error) {
    logger.error('Failed to save offline cache', error);
  }
}

function readCache(key: string, userId: string): Record<string, unknown> | null {
  if (session?.userId !== userId) return null;
  try {
    const cached = localStorage.getItem(key);
    if (!cached) return null;
    const data = JSON.parse(cached);
    return data?.userId === userId ? data : null;
  } catch (error) {
    logger.error('Failed to read offline cache', error);
    return null;
  }
}

export function cacheLibraryData(userId: string, games: GameEntry[]): void {
  if (games.every(game => game.userId === userId)) writeCache(KEYS.LIBRARY, userId, { games });
}

export function loadCachedLibraryData(userId: string): GameEntry[] | null {
  const games = readCache(KEYS.LIBRARY, userId)?.games;
  return Array.isArray(games) && games.every(game =>
    game?.userId === userId && typeof game.id === 'string' && typeof game.title === 'string'
  ) ? games : null;
}

export function cacheFriendsData(userId: string, friends: FriendWithDetails[]): void {
  if (friends.every(friend => friend.userId === userId)) writeCache(KEYS.FRIENDS, userId, { friends });
}

export function loadCachedFriendsData(userId: string): FriendWithDetails[] | null {
  const friends = readCache(KEYS.FRIENDS, userId)?.friends;
  return Array.isArray(friends) && friends.every(friend =>
    friend?.userId === userId && typeof friend.nickname === 'string'
  ) ? friends : null;
}

export function cacheFollowersData(userId: string, followers: FollowerEntry[]): void {
  writeCache(KEYS.FOLLOWERS, userId, { followers });
}

export function loadCachedFollowersData(userId: string): FollowerEntry[] | null {
  const followers = readCache(KEYS.FOLLOWERS, userId)?.followers;
  return Array.isArray(followers) && followers.every(follower =>
    typeof follower?.followerUserId === 'string' && typeof follower.nickname === 'string'
  ) ? followers : null;
}

export function recordLastSync(): void {
  if (session) writeCache(KEYS.LAST_SYNC, session.userId, {});
}

export function getLastSyncTime(): Date | null {
  const timestamp = session && readCache(KEYS.LAST_SYNC, session.userId)?.timestamp;
  return typeof timestamp === 'number' ? new Date(timestamp) : null;
}

export function clearOfflineCache(): void {
  setOfflineCacheUser(null);
}
