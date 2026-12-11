export const TIMED_LIMIT_MS = 20 * 60 * 1000;

export function normalizeName(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function elapsedMs(run, now = Date.now()) {
  if (!run) return 0;
  const elapsed = Number(run.elapsedMs) || 0;
  return run.phase === "playing" ? elapsed + Math.max(0, now - run.startedAt) : elapsed;
}

export function remainingMs(run, now = Date.now()) {
  return Math.max(0, TIMED_LIMIT_MS - elapsedMs(run, now));
}

export function formatTime(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes >= 60) return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function findPal(guess, pals) {
  const key = normalizeName(guess);
  return key ? pals.find((pal) => normalizeName(pal.name) === key) : undefined;
}

function editDistance(a, b) {
  const rows = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) rows[i][0] = i;
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

export function suggestPals(guess, pals, limit = 3) {
  const key = normalizeName(guess);
  if (key.length < 3) return [];
  const maxDistance = key.length >= 9 ? 2 : 1;
  const matches = pals.flatMap((pal) => {
    const name = normalizeName(pal.name);
    if (Math.abs(name.length - key.length) > maxDistance) return [];
    const distance = editDistance(key, name);
    return distance > 0 && distance <= maxDistance ? [{ pal, distance }] : [];
  });
  if (!matches.length) return [];
  const closestDistance = Math.min(...matches.map(({ distance }) => distance));
  return matches.filter(({ distance }) => distance === closestDistance).slice(0, limit).map(({ pal }) => pal);
}
