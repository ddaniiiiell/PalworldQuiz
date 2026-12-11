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
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = old;
    }
  }
  return row[b.length];
}

export function isNearMiss(guess, pals) {
  const key = normalizeName(guess);
  if (key.length < 5) return false;
  const maxDistance = key.length >= 9 ? 2 : 1;
  return pals.some((pal) => {
    const name = normalizeName(pal.name);
    return Math.abs(name.length - key.length) <= maxDistance && editDistance(key, name) <= maxDistance;
  });
}
