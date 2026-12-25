import { token_set_ratio, ratio } from "fuzzball";
import * as dynamoDbLib from "../../libs/dynamodb-lib";
import { success, failure } from "../../libs/response-lib";

export const MAX_HISTORY_WEEKS = 12;
export const RECENT_WEEKS = 4;
export const MAX_SUMMARY_ITEMS = 100;
export const RESERVED_RECENT_ITEMS = 50;
export const MAX_SINGLE_SEARCH_ITEMS = 15;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 25;
const MIN_NORMALIZED_LENGTH = 3;
const WEEK_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const URL_REGEX = /^https?:\/\//i;
const NOISE_WORD_PATTERN =
  "\\b(chords?|guitar|tabs?|songs?|lyrics?|strumming|karaoke|ukulele|piano)\\b";
const NOISE_WORDS_GLOBAL_REGEX = new RegExp(NOISE_WORD_PATTERN, "gi");
const NOISE_WORD_TEST_REGEX = new RegExp(NOISE_WORD_PATTERN, "i");

const isValidTimestamp = (value) =>
  typeof value === "number" && Number.isFinite(value);

const isPositiveCount = (value) =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

export const cleanDisplayQuery = (query) => query.trim().replace(/\s+/g, " ");

export const normalizeQuery = (query) =>
  (typeof query === "string" ? query : "")
    .toLowerCase()
    .replace(NOISE_WORDS_GLOBAL_REGEX, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const toCompactQuery = (query) => normalizeQuery(query).replace(/\s+/g, "");

const hasNoiseWord = (query) => NOISE_WORD_TEST_REGEX.test(query);

const isTrackableQuery = (query) =>
  typeof query === "string" &&
  query.trim().length > 0 &&
  !URL_REGEX.test(query.trim()) &&
  normalizeQuery(query).length >= MIN_NORMALIZED_LENGTH;

export function areQueriesSimilar(queryA, queryB) {
  const normA = normalizeQuery(queryA);
  const normB = normalizeQuery(queryB);
  if (!normA || !normB) {
    return false;
  }
  if (normA === normB) {
    return true;
  }

  const compactA = normA.replace(/\s+/g, "");
  const compactB = normB.replace(/\s+/g, "");
  if (compactA === compactB) {
    return true;
  }

  const minLen = Math.min(compactA.length, compactB.length);
  const maxLen = Math.max(compactA.length, compactB.length);

  if (minLen >= 5 && ratio(compactA, compactB) >= 82) {
    return true;
  }

  return minLen / maxLen >= 0.55 && token_set_ratio(normA, normB) >= 80;
}

export function areSameIpQueriesSimilar(queryA, queryB) {
  if (areQueriesSimilar(queryA, queryB)) {
    return true;
  }

  const compactA = toCompactQuery(queryA);
  const compactB = toCompactQuery(queryB);
  if (!compactA || !compactB) {
    return false;
  }

  return (
    compactA.startsWith(compactB) ||
    compactB.startsWith(compactA) ||
    ratio(compactA, compactB) >= 65
  );
}

const compareRawDisplayPreference = (a, b) => {
  const noiseDiff =
    Number(hasNoiseWord(a.searchQuery)) - Number(hasNoiseWord(b.searchQuery));
  if (noiseDiff !== 0) {
    return noiseDiff;
  }

  const lengthDiff =
    normalizeQuery(b.searchQuery).length - normalizeQuery(a.searchQuery).length;
  if (lengthDiff !== 0) {
    return lengthDiff;
  }

  const tsA = isValidTimestamp(a.timestamp) ? a.timestamp : 0;
  const tsB = isValidTimestamp(b.timestamp) ? b.timestamp : 0;
  return tsB - tsA;
};

const pickCleanestRawQuery = (items) =>
  cleanDisplayQuery([...items].sort(compareRawDisplayPreference)[0].searchQuery);

function chooseDisplayQuery(a, b) {
  const cleanA = cleanDisplayQuery(a.searchQuery);
  const cleanB = cleanDisplayQuery(b.searchQuery);
  const noiseA = hasNoiseWord(cleanA);
  const noiseB = hasNoiseWord(cleanB);

  if (noiseA !== noiseB && normalizeQuery(cleanA) === normalizeQuery(cleanB)) {
    return noiseA ? cleanB : cleanA;
  }

  const countDiff = (b.count || 0) - (a.count || 0);
  if (countDiff !== 0) {
    return countDiff > 0 ? cleanB : cleanA;
  }

  if (noiseA !== noiseB) {
    return noiseA ? cleanB : cleanA;
  }

  return normalizeQuery(cleanB).length > normalizeQuery(cleanA).length
    ? cleanB
    : cleanA;
}

export function getWeekBucketKey(timestamp) {
  const date = new Date(timestamp);
  const day = date.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diffToMonday)
  );
  return monday.toISOString().slice(0, 10);
}

export function mergeHistory(...histories) {
  return histories.reduce((merged, source) => {
    if (!source || typeof source !== "object") {
      return merged;
    }
    for (const [weekKey, count] of Object.entries(source)) {
      if (isPositiveCount(count)) {
        merged[weekKey] = (merged[weekKey] || 0) + count;
      }
    }
    return merged;
  }, {});
}

export function pruneHistory(
  history = {},
  now = Date.now(),
  maxWeeks = MAX_HISTORY_WEEKS
) {
  if (!history || typeof history !== "object") {
    return {};
  }
  const cutoffWeekKey = getWeekBucketKey(now - (maxWeeks - 1) * WEEK_MS);
  return Object.entries(history).reduce((pruned, [weekKey, count]) => {
    if (
      WEEK_KEY_REGEX.test(weekKey) &&
      weekKey >= cutoffWeekKey &&
      isPositiveCount(count)
    ) {
      pruned[weekKey] = count;
    }
    return pruned;
  }, {});
}

export function getRecentCount(
  history = {},
  now = Date.now(),
  weeks = RECENT_WEEKS
) {
  return Object.values(pruneHistory(history, now, weeks)).reduce(
    (sum, count) => sum + count,
    0
  );
}

function combineMetrics(a, b) {
  const firstCandidates = [a.firstSearchedAt, b.firstSearchedAt].filter(
    isValidTimestamp
  );
  const lastCandidates = [a.lastSearchedAt, b.lastSearchedAt].filter(
    isValidTimestamp
  );

  return {
    count: (a.count || 0) + (b.count || 0),
    history: mergeHistory(a.history, b.history),
    ...(firstCandidates.length > 0 && {
      firstSearchedAt: Math.min(...firstCandidates),
    }),
    ...(lastCandidates.length > 0 && {
      lastSearchedAt: Math.max(...lastCandidates),
    }),
  };
}

export function mergeSearchItems(a, b) {
  return {
    searchQuery: chooseDisplayQuery(a, b),
    ...combineMetrics(a, b),
  };
}

export function selectTopSummaryItems(
  items,
  now = Date.now(),
  maxItems = MAX_SUMMARY_ITEMS,
  reservedRecent = RESERVED_RECENT_ITEMS,
  maxSingleSearch = MAX_SINGLE_SEARCH_ITEMS
) {
  const ranked = items.map((item, index) => ({
    item,
    index,
    recent: getRecentCount(item.history, now, RECENT_WEEKS),
    last: isValidTimestamp(item.lastSearchedAt) ? item.lastSearchedAt : 0,
    count: item.count || 0,
  }));

  const establishedRecent = ranked
    .filter((entry) => entry.recent > 0 && entry.count >= 2)
    .sort((a, b) => b.recent - a.recent || b.count - a.count || b.last - a.last)
    .slice(0, Math.min(reservedRecent, maxItems));

  const probationRecent = ranked
    .filter((entry) => entry.recent > 0 && entry.count === 1)
    .sort((a, b) => b.last - a.last)
    .slice(
      0,
      Math.min(maxSingleSearch, Math.max(0, maxItems - establishedRecent.length))
    );

  const selectedIndices = new Set(
    [...establishedRecent, ...probationRecent].map((entry) => entry.index)
  );
  const remainingCount = Math.max(
    0,
    maxItems - establishedRecent.length - probationRecent.length
  );
  const remainingPool = ranked
    .filter((entry) => !selectedIndices.has(entry.index))
    .sort((a, b) => b.count - a.count || b.last - a.last)
    .slice(0, remainingCount);

  return [...establishedRecent, ...probationRecent, ...remainingPool].map(
    (entry) => entry.item
  );
}

export function removeDuplicates(result) {
  const byIp = result.reduce((map, entry) => {
    if (!isTrackableQuery(entry.searchQuery)) {
      return map;
    }
    const list = map[entry.ipAddress] || [];
    list.push({ searchQuery: entry.searchQuery, timestamp: entry.timestamp });
    map[entry.ipAddress] = list;
    return map;
  }, {});

  return Object.entries(byIp).flatMap(([ipAddress, entries]) => {
    const clusters = [];
    for (const entry of entries) {
      const match = clusters.find((cluster) =>
        cluster.some((existing) =>
          areSameIpQueriesSimilar(existing.searchQuery, entry.searchQuery)
        )
      );
      if (match) {
        match.push(entry);
      } else {
        clusters.push([entry]);
      }
    }

    return clusters.map((cluster) => {
      const validTimestamps = cluster
        .map((item) => item.timestamp)
        .filter(isValidTimestamp);
      return {
        searchQuery: pickCleanestRawQuery(cluster),
        ipAddress,
        ...(validTimestamps.length > 0 && {
          timestamp: Math.max(...validTimestamps),
        }),
      };
    });
  });
}

export function countSearchOccurances(result, now = Date.now()) {
  const clusters = [];

  for (const entry of result) {
    const match = clusters.find(
      (cluster) =>
        !cluster.ips.has(entry.ipAddress) &&
        cluster.items.some((existing) =>
          areQueriesSimilar(existing.searchQuery, entry.searchQuery)
        )
    );
    if (match) {
      match.ips.add(entry.ipAddress);
      match.items.push(entry);
    } else {
      clusters.push({ ips: new Set([entry.ipAddress]), items: [entry] });
    }
  }

  return clusters
    .map(({ items }) => {
      const timestamps = items.map((item) =>
        isValidTimestamp(item.timestamp) ? item.timestamp : now
      );
      const history = timestamps.reduce((map, ts) => {
        const weekKey = getWeekBucketKey(ts);
        map[weekKey] = (map[weekKey] || 0) + 1;
        return map;
      }, {});

      return {
        searchQuery: pickCleanestRawQuery(items),
        count: items.length,
        firstSearchedAt: Math.min(...timestamps),
        lastSearchedAt: Math.max(...timestamps),
        history,
      };
    })
    .sort((a, b) => b.count - a.count || b.lastSearchedAt - a.lastSearchedAt)
    .slice(0, MAX_SUMMARY_ITEMS);
}

export function clusterSummaryItems(items) {
  const sorted = items
    .filter((item) => isTrackableQuery(item.searchQuery))
    .sort((a, b) => (b.count || 0) - (a.count || 0));

  const clustered = [];
  for (const item of sorted) {
    const matchIndex = clustered.findIndex((existing) =>
      areQueriesSimilar(existing.searchQuery, item.searchQuery)
    );
    if (matchIndex >= 0) {
      clustered[matchIndex] = mergeSearchItems(clustered[matchIndex], item);
    } else {
      clustered.push({
        ...item,
        searchQuery: cleanDisplayQuery(item.searchQuery),
        history: mergeHistory(item.history),
      });
    }
  }

  return clustered;
}

async function fetchAllPages(action, params) {
  const items = [];
  const requestParams = { ...params };
  let result;

  do {
    result = await dynamoDbLib.call(action, requestParams);
    items.push(...(result.Items || []));
    requestParams.ExclusiveStartKey = result.LastEvaluatedKey;
  } while (result.hasOwnProperty("LastEvaluatedKey"));

  return items;
}

const queryAllByType = (tableName, indexName) =>
  fetchAllPages("query", {
    TableName: tableName,
    IndexName: indexName,
    KeyConditionExpression: "#type = :type",
    ExpressionAttributeValues: { ":type": "SEARCH" },
    ExpressionAttributeNames: { "#type": "type" },
    ScanIndexForward: false,
    Limit: 3000,
  });

async function batchWrite(tableName, requests) {
  for (let i = 0; i < requests.length; i += BATCH_SIZE) {
    await dynamoDbLib.batchCall({
      RequestItems: {
        [tableName]: requests.slice(i, i + BATCH_SIZE),
      },
      ReturnItemCollectionMetrics: "SIZE",
      ConsumedCapacity: "INDEXES",
    });
  }
}

async function clearTable(tableName, key) {
  const items = await fetchAllPages("scan", {
    TableName: tableName,
    ScanIndexForward: false,
  });

  const deleteRequests = items.map((item) => ({
    DeleteRequest: { Key: { [key]: item[key] } },
  }));

  await batchWrite(tableName, deleteRequests);
}

async function writeToTable(tableName, result, now = Date.now()) {
  const dedupedByQuery = result.reduce((map, item) => {
    const key = cleanDisplayQuery(item.searchQuery);
    const existing = map[key];
    map[key] = existing
      ? { searchQuery: key, ...combineMetrics(existing, item) }
      : { ...item, searchQuery: key, history: mergeHistory(item.history) };
    return map;
  }, {});

  const putRequests = Object.values(dedupedByQuery).map((item) => ({
    PutRequest: {
      Item: {
        searchQuery: item.searchQuery,
        count: item.count,
        type: "SEARCH",
        history: pruneHistory(item.history, now),
        ...(isValidTimestamp(item.firstSearchedAt) && {
          firstSearchedAt: item.firstSearchedAt,
        }),
        ...(isValidTimestamp(item.lastSearchedAt) && {
          lastSearchedAt: item.lastSearchedAt,
        }),
      },
    },
  }));

  await batchWrite(tableName, putRequests);
}

async function writeResultsToTable(newResult, now = Date.now()) {
  const existingItems = await queryAllByType(
    "NaadanChordsEmptySearchSummary",
    "type-count-index"
  );
  const consolidated = clusterSummaryItems([...existingItems, ...newResult]);
  const resultsToWrite = selectTopSummaryItems(consolidated, now);

  await clearTable("NaadanChordsEmptySearchSummary", "searchQuery");
  await writeToTable("NaadanChordsEmptySearchSummary", resultsToWrite, now);
  await clearTable("NaadanChordsEmptySearch", "timestamp");
}

export async function main() {
  const now = Date.now();
  try {
    const rawItems = await queryAllByType(
      "NaadanChordsEmptySearch",
      "type-timestamp-index"
    );
    const summaryItems = countSearchOccurances(removeDuplicates(rawItems), now);
    await writeResultsToTable(summaryItems, now);
    return success({ status: true });
  } catch (e) {
    return failure({ status: false, error: e });
  }
}
