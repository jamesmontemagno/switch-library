# Offline Mode Testing Guide

## Overview

This document provides a comprehensive testing guide for the offline mode functionality implemented in the Switch Library PWA. The offline mode allows users to view their cached library and friends data while preventing any data modification when the network is unavailable.

## What Works Offline

### ✅ Cached Data Viewing
- **Library Page**: View all games in your collection (loaded from cache)
- **Game Details**: Open saved collection details from the library; online metadata and recommendations are unavailable
- **Friends Page**: View following and followers lists (loaded from cache)
- **Store mode**: Search every saved copy by title regardless of library filters
- **Navigation**: Library, Look up, Friends and Settings remain available
- **Theme Switching**: Light, Dark, System, NES and Famicom remain available

### ❌ Actions Disabled Offline
- **Search**: Cannot search for new games
- **Add Games**: Cannot add new games to library
- **Edit Games**: Cannot edit game details
- **Delete Games**: Cannot remove games from library
- **Friend Management**: Cannot add, edit, or remove friends
- **Library Sharing**: Cannot modify sharing settings
- **Compare Libraries**: Cannot compare with friends' libraries

## Testing Instructions

### Manual Testing

#### 1. Test Offline Detection

**Steps:**
1. Open the app in a browser (Chrome/Edge recommended)
2. Open DevTools (F12)
3. Go to Network tab
4. Enable "Offline" mode checkbox
5. Observe the offline banner appears at the top

**Expected Results:**
- A banner below the header says “Offline · Saved data is read-only and may be out of date.”

#### 2. Test Library Page Offline

**Steps:**
1. Run `npm run build` and `npm run preview`. Open the preview online, sign in to a test account and visit Library and Friends. Wait for the service worker to activate.
2. Choose **Filters → Format → Digital**. Note a physical title that disappears.
3. Close the app, disconnect the device and open the app's start URL in a new window using the same browser profile.
4. Type part of the physical title, open a result, then go back and choose **Exit**.
5. Open a saved detail URL directly, then try an ID not in this collection.

**Expected Results:**
- With a restored session, Store mode opens and searches all saved games. Check console, format and status for each match. Exiting restores the Digital filter.
- Add, manage and share controls are unavailable. Missing cover art does not prevent lookup.
- Clicking a game opens its saved collection details, with a stale-data notice and editing disabled.
- A game that is not in the saved collection shows an offline unavailable message.

#### 3. Test Friends Page Offline

**Steps:**
1. Go online and navigate to Friends page
2. Load friends/followers (cache will be populated)
3. Enable offline mode in DevTools
4. Refresh the page
5. Try clicking on:
   - "Follow User" button
   - "Refresh" button
   - "Share" button
   - "View" on a friend
   - "Edit" on a friend
   - "Unfollow" on a friend

**Expected Results:**
- Cached friends/followers display correctly
- Management, refresh, sharing, comparison and public profile actions are unavailable.
- If a list was never saved, the page says to reconnect rather than displaying a zero count.

#### 4. Test Search Page Offline

**Steps:**
1. Navigate to Search page
2. Enable offline mode in DevTools
3. Try to search for a game

**Expected Results:**
- Catalog search is replaced by “This page needs a connection” and a link to saved games.
- The calendar, shared library, comparison and admin routes also need a connection. Reconnecting reopens the requested page subject to its normal permissions.

#### 5. Test Settings Page Offline

**Steps:**
1. Navigate to Settings page
2. Enable offline mode in DevTools
3. Check **Manage sharing** and change the theme.

**Expected Results:**
- **Manage sharing** is disabled. The page explains that theme changes and sign-out are still available.

#### 6. Test account isolation

1. With account A's library and friends saved, sign out offline. Reopen the app and an old game URL. Neither should reveal account A's data.
2. Reconnect and sign in to a different test account B. Check any open tabs and repeat the offline launch. Only B's games and friends should be available, or an explicit missing-data message if not saved.
3. Reconnect and confirm that public links still work for enabled shares and respect the name and avatar settings.

### Automated Testing Checklist

#### Cache Functionality
- [ ] Games are cached after loading library while online
- [ ] Friends are cached after loading friends page while online
- [ ] Followers are cached after loading friends page while online
- [ ] Cache persists across page refreshes
- [ ] Cache loads correctly when going offline
- [ ] Cache updates when going back online

#### Offline Detection
- [ ] `useOnlineStatus` hook correctly detects online state
- [ ] `useOnlineStatus` hook correctly detects offline state
- [ ] Hook responds to `window.online` event
- [ ] Hook responds to `window.offline` event
- [ ] Network status banner appears when offline
- [ ] Network status banner disappears when back online

#### UI State Management
- [ ] Add/edit/delete actions unavailable when offline
- [ ] Missing snapshots are distinguished from empty collections
- [ ] Switching accounts and signing out clear the previous user's snapshots
- [ ] Cached collection details open offline and editing remains disabled
- [ ] Catalog search blocked offline; Store mode searches saved games
- [ ] Sharing settings disabled offline

#### Data Integrity
- [ ] No data mutations possible when offline
- [ ] Cache data is read-only when offline
- [ ] Going back online re-enables all functionality
- [ ] No data corruption when transitioning online/offline

## Browser Compatibility

### Tested Browsers
- ✅ Chrome 120+
- ✅ Edge 120+
- ✅ Firefox 120+
- ✅ Safari 17+

### Known Issues
- None at this time

## Network Simulation

### Chrome DevTools
1. Open DevTools (F12)
2. Go to Network tab
3. Use "Throttling" dropdown
4. Select "Offline" to simulate offline mode
5. Select "Online" to restore connectivity

### Firefox DevTools
1. Open DevTools (F12)
2. Go to Network tab
3. Check "Offline" checkbox to simulate offline mode
4. Uncheck to restore connectivity

## Implementation Details

### Key Files
- `src/hooks/useOnlineStatus.ts` - Online/offline detection hook
- `src/services/offlineCache.ts` - Data caching utilities
- `src/pages/Library.tsx` - Offline support in library view
- `src/pages/Friends.tsx` - Offline support in friends view
- `src/pages/Search.tsx` - Disabled when offline
- `src/pages/Settings.tsx` - Limited functionality offline
- `src/pages/GameDetails.tsx` - Read-only cached collection details when offline
- `src/components/NetworkStatus.tsx` - Offline warning banner

### Caching Strategy
- Uses localStorage for caching (simple, reliable, no IndexedDB complexity)
- Cache keys are versioned for future migration
- Separate caches for library, friends, and followers
- Cache includes timestamp for future TTL implementation
- User-specific caching (multiple users can use same device)

### Online Detection
- Uses `navigator.onLine` API
- Listens to `window.online` and `window.offline` events
- Hook updates React state on network changes
- Banner component shows/hides based on online state

## Future Enhancements

### Potential Improvements
1. **Queue Offline Actions**: Store user actions made offline and sync when back online
2. **IndexedDB Migration**: Move from localStorage to IndexedDB for larger datasets
3. **Cache TTL**: Add time-to-live for cached data
4. **Offline Indicators**: Add subtle indicators to UI elements (e.g., "Cached" badges)
5. **Sync Status**: Show last sync time and manual sync button
6. **Service Worker Integration**: Deeper integration with service worker for better offline experience

## Troubleshooting

### Cache Not Loading
**Problem**: Offline mode shows empty lists
**Solution**: Go online first and visit each page to populate cache

### Actions Not Disabled
**Problem**: Buttons still clickable when offline
**Solution**: Hard refresh (Ctrl+Shift+R) to clear old code

### Offline Detection Not Working
**Problem**: Banner doesn't appear when offline
**Solution**: Ensure browser supports `navigator.onLine` API

### Cache Stale Data
**Problem**: Old data showing in offline mode
**Solution**: Reconnect and reopen Library and Friends to refresh the snapshots. Do not clear browser storage in demo mode: it contains the only copy of the games.

## Testing Coverage

### Unit Tests (Future)
- [ ] Test `useOnlineStatus` hook with mock events
- [ ] Test cache save/load functions
- [ ] Test offline state detection in components

### Integration Tests (Future)
- [ ] Test full offline flow: online → offline → cache load → online
- [ ] Test action prevention when offline
- [ ] Test navigation blocking when offline

### E2E Tests (Future)
- [ ] Simulate full user journey with network toggle
- [ ] Test multiple users with separate caches
- [ ] Test data sync after coming back online
