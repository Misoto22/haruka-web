/**
 * Begins again where it cannot go on: after the system has taken the graphics card away, when nothing that was painted once
 * is there any more, and in a page left open so long that the rest of its program is no longer on the server.
 * The address already says where one is.
 */
const KEY = 'lightyears.again', PAUSE = 20_000;
export function again() {
  try {
    // Twice in a row would mean that it does not help.
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < PAUSE) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { return false; }
  location.reload();
  return true;
}
addEventListener('vite:preloadError', (e) => { if (again()) e.preventDefault(); });
