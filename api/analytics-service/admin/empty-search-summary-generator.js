import { dedupe, token_set_ratio } from "fuzzball";
import * as dynamoDbLib from "../../libs/dynamodb-lib";
import { success, failure } from "../../libs/response-lib";

export const MAX_HISTORY_WEEKS = 12;
export const RECENT_WEEKS = 4;
export const MAX_SUMMARY_ITEMS = 100;
export const RESERVED_RECENT_ITEMS = 50;
export const MAX_SINGLE_SEARCH_ITEMS = 15;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const BATCH_SIZE = 25;
const WEEK_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const URL_REGEX = /^https?:\/\//i;

const isValidTimestamp = (value) =>
  typeof value === "number" && Number.isFinite(value);

const isPositiveCount = (value) =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const isTrackableQuery = (query) =>
  typeof query === "string" &&
  query.trim().length > 0 &&
  !URL_REGEX.test(query.trim());

const pickBestQuery = (queries) =>
  dedupe(queries, { cutoff: 60, scorer: token_set_ratio })[0][0];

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
    searchQuery: pickBestQuery([a.searchQuery, b.searchQuery]),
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
    .slice(0, Math.min(maxSingleSearch, Math.max(0, maxItems - establishedRecent.length)));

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

  return Object.entries(byIp).flatMap(([ipAddress, entries]) =>
    dedupe(
      entries.map((entry) => entry.searchQuery),
      { cutoff: 45, scorer: token_set_ratio }
    ).map(([searchQuery, originalIndex]) => ({
      searchQuery,
      ipAddress,
      timestamp: entries[originalIndex]?.timestamp,
    }))
  );
}

export function countSearchOccurances(result, now = Date.now()) {
  const groups = [];

  for (let i = 0; i < result.length; i++) {
    if (result[i].marked) {
      continue;
    }
    const similarItems = [result[i]];
    const { searchQuery, ipAddress } = result[i];

    for (let j = i + 1; j < result.length; j++) {
      if (
        !result[j].marked &&
        result[j].ipAddress !== ipAddress &&
        token_set_ratio(searchQuery, result[j].searchQuery) > 75
      ) {
        similarItems.push(result[j]);
        result[j].marked = true;
      }
    }

    const timestamps = similarItems.map((item) =>
      isValidTimestamp(item.timestamp) ? item.timestamp : now
    );
    const history = timestamps.reduce((map, ts) => {
      const weekKey = getWeekBucketKey(ts);
      map[weekKey] = (map[weekKey] || 0) + 1;
      return map;
    }, {});

    groups.push({
      searchQuery: pickBestQuery(similarItems.map((item) => item.searchQuery)),
      count: similarItems.length,
      firstSearchedAt: Math.min(...timestamps),
      lastSearchedAt: Math.max(...timestamps),
      history,
    });
  }

  return groups
    .sort((a, b) => b.count - a.count || b.lastSearchedAt - a.lastSearchedAt)
    .slice(0, MAX_SUMMARY_ITEMS);
}

async function writeToTable(tableName, result, now = Date.now()) {
  const dedupedByQuery = result.reduce((map, item) => {
    const existing = map[item.searchQuery];
    map[item.searchQuery] = existing
      ? { searchQuery: item.searchQuery, ...combineMetrics(existing, item) }
      : { ...item, history: mergeHistory(item.history) };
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
  const existingItems = (
    await queryAllByType("NaadanChordsEmptySearchSummary", "type-count-index")
  ).filter((item) => isTrackableQuery(item.searchQuery));

  const mergedNew = newResult.map((newItem) => {
    let merged = newItem;
    for (const existing of existingItems) {
      if (
        !existing.marked &&
        token_set_ratio(newItem.searchQuery, existing.searchQuery) > 75
      ) {
        merged = mergeSearchItems(merged, existing);
        existing.marked = true;
      }
    }
    return merged;
  });

  const untouchedExisting = existingItems.filter((item) => !item.marked);
  const resultsToWrite = selectTopSummaryItems(
    [...mergedNew, ...untouchedExisting],
    now
  );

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
