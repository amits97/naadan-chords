const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const SORT_COMPARATORS = {
  recent: (a, b) => b.last - a.last || b.count - a.count,
  allTime: (a, b) => b.count - a.count || b.recent - a.recent || b.last - a.last,
  trending: (a, b) => b.recent - a.recent || b.last - a.last || b.count - a.count,
};

export function getWeekBucketKey(timestamp) {
  const date = new Date(timestamp);
  const day = date.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diffToMonday)
  );
  return monday.toISOString().slice(0, 10);
}

export function getLastNWeekKeys(weeks = 12, now = Date.now()) {
  return Array.from({ length: weeks }, (_, index) =>
    getWeekBucketKey(now - (weeks - 1 - index) * WEEK_MS)
  );
}

export function getWeeklySeries(history = {}, now = Date.now(), weeks = 12) {
  const safeHistory = history && typeof history === "object" ? history : {};
  return getLastNWeekKeys(weeks, now).map((weekKey) => {
    const val = safeHistory[weekKey];
    return {
      weekKey,
      count: typeof val === "number" && val > 0 ? val : 0,
    };
  });
}

export function getRecentCount(history = {}, now = Date.now(), weeks = 4) {
  return getWeeklySeries(history, now, weeks).reduce(
    (sum, { count }) => sum + count,
    0
  );
}

export function sortEmptySearches(
  items = [],
  sortBy = "trending",
  now = Date.now()
) {
  const compare = SORT_COMPARATORS[sortBy] || SORT_COMPARATORS.trending;
  return items
    .map((item) => ({
      item,
      recent: getRecentCount(item.history, now, 4),
      last: typeof item.lastSearchedAt === "number" ? item.lastSearchedAt : 0,
      count: item.count || 0,
    }))
    .sort(compare)
    .map(({ item }) => item);
}
