const DAY_MS = 24 * 60 * 60 * 1000;
const REVIEW_DAYS = [1, 3, 7, 14, 30];

export function nextPracticeRecord(previous, recalled, now = Date.now()) {
  const streak = recalled ? Math.min((previous?.streak || 0) + 1, REVIEW_DAYS.length) : 0;
  return {
    streak,
    dueAt: recalled ? now + REVIEW_DAYS[streak - 1] * DAY_MS : now,
    misses: (previous?.misses || 0) + (recalled ? 0 : 1),
  };
}

export function selectPracticeDeck(pals, records = {}, focusNumbers = [], limit = 12, now = Date.now(), random = Math.random) {
  const focus = new Set(focusNumbers);
  const buckets = [[], [], [], []];
  for (const pal of pals) {
    const record = records[pal.number];
    const bucket = focus.has(pal.number) ? 0 : record && record.dueAt <= now ? 1 : !record ? 2 : 3;
    buckets[bucket].push(pal.number);
  }
  for (const bucket of buckets) {
    for (let i = bucket.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [bucket[i], bucket[j]] = [bucket[j], bucket[i]];
    }
  }
  return buckets.flat().slice(0, limit);
}

export function practiceDueCount(pals, records = {}, now = Date.now()) {
  return pals.filter((pal) => records[pal.number] && records[pal.number].dueAt <= now).length;
}
