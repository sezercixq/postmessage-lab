// Pure logic shared conceptually with hook.js's classifyListener. Content scripts loaded via
// manifest.json's "js" array can't use ES modules, so hook.js keeps its own inline copy — this
// file exists so the heuristic has one runnable test (see analyze.test.js). Keep both in sync.
export function classifyListener(source) {
  if (!/\.origin\b/.test(source)) return { risk: 'no-check', note: 'No event.origin check found.' };
  if (/\.origin\s*(?:===|==)\s*['"]\*['"]/.test(source))
    return { risk: 'no-check', note: "Accepts event.origin === '*' (any origin)." };
  if (/\.origin\.(?:includes|indexOf)\s*\(/.test(source))
    return { risk: 'weak', note: 'Matches origin with includes()/indexOf() — bypassable substring check.' };
  if (/\.origin\.endsWith\s*\(/.test(source))
    return { risk: 'weak', note: "Matches origin with endsWith() — check it anchors on a '.' boundary." };
  return { risk: 'checked', note: 'Appears to check event.origin.' };
}
