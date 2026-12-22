import {
  MAX_SINGLE_SEARCH_ITEMS,
  getWeekBucketKey,
  pruneHistory,
  removeDuplicates,
  countSearchOccurances,
  selectTopSummaryItems,
  main,
} from "../admin/empty-search-summary-generator";
import * as dynamoDbLib from "../../libs/dynamodb-lib";

jest.mock("../../libs/dynamodb-lib");

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

describe("Analytics Service - empty-search-summary-generator", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe("getWeekBucketKey", () => {
    it("maps Monday, mid-week, Sunday, and cross-year dates to UTC Monday", () => {
      expect(getWeekBucketKey(Date.UTC(2026, 11, 14, 0, 0, 0))).toBe("2026-12-14");
      expect(getWeekBucketKey(Date.UTC(2026, 11, 16, 15, 30, 0))).toBe("2026-12-14");
      expect(getWeekBucketKey(Date.UTC(2026, 11, 20, 23, 59, 59))).toBe("2026-12-14");
      expect(getWeekBucketKey(Date.UTC(2026, 0, 1, 12, 0, 0))).toBe("2025-12-29");
    });
  });

  describe("pruneHistory", () => {
    it("keeps the 12-week rolling window and drops older, zero, negative, and invalid keys", () => {
      const now = Date.UTC(2026, 11, 20, 12, 0, 0);
      const oldestKept = getWeekBucketKey(now - 11 * WEEK_MS);
      const dropped = getWeekBucketKey(now - 12 * WEEK_MS);

      const pruned = pruneHistory(
        {
          [oldestKept]: 2,
          [dropped]: 9,
          "2026-12-14": 4,
          "2026-12-07": 0,
          "2026-11-30": -1,
          "invalid-key": 5,
        },
        now
      );

      expect(pruned).toEqual({
        [oldestKept]: 2,
        "2026-12-14": 4,
      });
    });
  });

  describe("removeDuplicates", () => {
    it("dedupes similar queries from the same IP and preserves the matched entry timestamp", () => {
      const t1 = Date.UTC(2026, 11, 18, 10, 0, 0);
      const t2 = Date.UTC(2026, 11, 19, 10, 0, 0);
      const t3 = Date.UTC(2026, 11, 20, 10, 0, 0);

      const result = removeDuplicates([
        { searchQuery: "malare", ipAddress: "1.1.1.1", timestamp: t1 },
        { searchQuery: "malare chords", ipAddress: "1.1.1.1", timestamp: t2 },
        { searchQuery: "vazhkai", ipAddress: "1.1.1.1", timestamp: t3 },
        { searchQuery: "", ipAddress: "1.1.1.1", timestamp: t3 },
        { searchQuery: "https://youtu.be/5pt0D754qEE", ipAddress: "1.1.1.1", timestamp: t3 },
        { searchQuery: "http://example.com/song", ipAddress: "2.2.2.2", timestamp: t3 },
      ]);

      expect(result).toHaveLength(2);
      expect(result).toEqual(
        expect.arrayContaining([
          { searchQuery: "malare chords", ipAddress: "1.1.1.1", timestamp: t2 },
          { searchQuery: "vazhkai", ipAddress: "1.1.1.1", timestamp: t3 },
        ])
      );
    });
  });

  describe("countSearchOccurances", () => {
    it("aggregates counts, firstSearchedAt, lastSearchedAt, and weekly history across IPs", () => {
      const week1Ts = Date.UTC(2026, 11, 8, 10, 0, 0);
      const week2TsA = Date.UTC(2026, 11, 15, 10, 0, 0);
      const week2TsB = Date.UTC(2026, 11, 19, 10, 0, 0);

      const result = countSearchOccurances(
        [
          { searchQuery: "neeyilla neram", ipAddress: "1.1.1.1", timestamp: week1Ts },
          { searchQuery: "neeyilla neram chords", ipAddress: "2.2.2.2", timestamp: week2TsA },
          { searchQuery: "neeyilla neram guitar", ipAddress: "3.3.3.3", timestamp: week2TsB },
        ],
        week2TsB
      );

      expect(result).toHaveLength(1);
      expect(result[0].count).toBe(3);
      expect(result[0].firstSearchedAt).toBe(week1Ts);
      expect(result[0].lastSearchedAt).toBe(week2TsB);
      expect(result[0].history).toEqual({
        "2026-12-07": 1,
        "2026-12-14": 2,
      });
    });
  });

  describe("selectTopSummaryItems", () => {
    it("preserves a newly trending query even when 100 stale higher-count queries exist", () => {
      const now = Date.UTC(2026, 11, 20, 12, 0, 0);
      const staleWeek = getWeekBucketKey(now - 10 * WEEK_MS);
      const currentWeek = getWeekBucketKey(now);

      const staleItems = Array.from({ length: 100 }, (_, i) => ({
        searchQuery: `stale song ${i}`,
        count: 50 + i,
        lastSearchedAt: now - 10 * WEEK_MS,
        history: { [staleWeek]: 50 + i },
      }));

      const newTrending = {
        searchQuery: "brand new release",
        count: 2,
        firstSearchedAt: now - 24 * 60 * 60 * 1000,
        lastSearchedAt: now,
        history: { [currentWeek]: 2 },
      };

      const selected = selectTopSummaryItems([...staleItems, newTrending], now);

      expect(selected).toHaveLength(100);
      expect(selected.map((i) => i.searchQuery)).toContain("brand new release");
      expect(selected[0].searchQuery).toBe("brand new release");
    });

    it("breaks recent ties by total count before lastSearchedAt", () => {
      const now = Date.UTC(2026, 11, 20, 12, 0, 0);
      const currentWeek = getWeekBucketKey(now);

      const provenHit = {
        searchQuery: "sun sun sundari",
        count: 55,
        lastSearchedAt: now - 3600 * 1000,
        history: { [currentWeek]: 1 },
      };
      const newerLowCount = {
        searchQuery: "random typo",
        count: 2,
        lastSearchedAt: now,
        history: { [currentWeek]: 1 },
      };

      const selected = selectTopSummaryItems([newerLowCount, provenHit], now);

      expect(selected.map((i) => i.searchQuery)).toEqual([
        "sun sun sundari",
        "random typo",
      ]);
    });

    it("caps single-search probation entries so one-offs do not evict multi-search backlog rows", () => {
      const now = Date.UTC(2026, 11, 20, 12, 0, 0);
      const staleWeek = getWeekBucketKey(now - 10 * WEEK_MS);
      const currentWeek = getWeekBucketKey(now);

      const backlog = Array.from({ length: 90 }, (_, i) => ({
        searchQuery: `backlog song ${i}`,
        count: 20 + i,
        lastSearchedAt: now - 10 * WEEK_MS,
        history: { [staleWeek]: 20 + i },
      }));
      const oneOffs = Array.from({ length: 40 }, (_, i) => ({
        searchQuery: `one off ${i}`,
        count: 1,
        lastSearchedAt: now - i * 1000,
        history: { [currentWeek]: 1 },
      }));

      const selected = selectTopSummaryItems([...backlog, ...oneOffs], now);
      const keptOneOffs = selected.filter((i) => i.count === 1);

      expect(selected).toHaveLength(100);
      expect(keptOneOffs).toHaveLength(MAX_SINGLE_SEARCH_ITEMS);
      expect(keptOneOffs[0].searchQuery).toBe("one off 0");
      expect(selected.filter((i) => i.count >= 20)).toHaveLength(
        100 - MAX_SINGLE_SEARCH_ITEMS
      );
    });
  });

  describe("main", () => {
    it("merges new searches with existing/legacy rows, avoids double-counting, and clears raw table last", async () => {
      jest.useFakeTimers();
      const now = Date.UTC(2026, 11, 20, 12, 0, 0);
      jest.setSystemTime(now);

      const prevWeekKey = "2026-12-07";
      const currWeekKey = "2026-12-14";
      const existingFirst = Date.UTC(2026, 11, 9, 8, 0, 0);
      const newTs = Date.UTC(2026, 11, 18, 14, 0, 0);

      dynamoDbLib.call
        .mockResolvedValueOnce({
          Items: [
            { searchQuery: "kanmani anbodu", ipAddress: "1.1.1.1", timestamp: newTs },
            { searchQuery: "alpha beta", ipAddress: "2.2.2.2", timestamp: newTs },
          ],
        })
        .mockResolvedValueOnce({
          Items: [
            {
              searchQuery: "kanmani anbodu",
              count: 5,
              type: "SEARCH",
              firstSearchedAt: existingFirst,
              lastSearchedAt: existingFirst,
              history: { [prevWeekKey]: 5 },
            },
            {
              searchQuery: "alpha beta chords",
              count: 3,
              type: "SEARCH",
            },
            {
              searchQuery: "alpha beta guitar",
              count: 4,
              type: "SEARCH",
            },
            {
              searchQuery: "legacy untouched",
              count: 10,
              type: "SEARCH",
            },
            {
              searchQuery: "https://youtu.be/5pt0D754qEE",
              count: 1,
              type: "SEARCH",
            },
          ],
        })
        .mockResolvedValueOnce({ Items: [{ searchQuery: "kanmani anbodu" }] })
        .mockResolvedValueOnce({ Items: [{ timestamp: newTs }] });

      const callOrder = [];
      dynamoDbLib.batchCall.mockImplementation(async (params) => {
        const table = Object.keys(params.RequestItems)[0];
        const op = params.RequestItems[table][0].PutRequest ? "put" : "delete";
        callOrder.push(`${op}:${table}`);
        return {};
      });

      const response = await main();
      expect(response.statusCode).toBe(200);
      expect(callOrder).toEqual([
        "delete:NaadanChordsEmptySearchSummary",
        "put:NaadanChordsEmptySearchSummary",
        "delete:NaadanChordsEmptySearch",
      ]);

      const writtenItems =
        dynamoDbLib.batchCall.mock.calls[1][0].RequestItems.NaadanChordsEmptySearchSummary.map(
          (req) => req.PutRequest.Item
        );

      expect(writtenItems.find((i) => i.searchQuery === "kanmani anbodu")).toEqual({
        searchQuery: "kanmani anbodu",
        count: 6,
        type: "SEARCH",
        firstSearchedAt: existingFirst,
        lastSearchedAt: newTs,
        history: { [prevWeekKey]: 5, [currWeekKey]: 1 },
      });

      const alpha = writtenItems.find((i) => i.searchQuery.includes("alpha beta"));
      expect(alpha.count).toBe(8);
      expect(alpha.firstSearchedAt).toBe(newTs);
      expect(alpha.lastSearchedAt).toBe(newTs);
      expect(alpha.history).toEqual({ [currWeekKey]: 1 });

      const legacy = writtenItems.find((i) => i.searchQuery === "legacy untouched");
      expect(legacy).toEqual({
        searchQuery: "legacy untouched",
        count: 10,
        type: "SEARCH",
        history: {},
      });
      expect(legacy.firstSearchedAt).toBeUndefined();
      expect(legacy.lastSearchedAt).toBeUndefined();
      expect(
        writtenItems.find((i) => i.searchQuery.startsWith("https://"))
      ).toBeUndefined();

      jest.useRealTimers();
    });

    it("does not clear raw searches if writing the summary table fails", async () => {
      const now = Date.UTC(2026, 11, 20, 12, 0, 0);

      dynamoDbLib.call
        .mockResolvedValueOnce({
          Items: [{ searchQuery: "new song", ipAddress: "1.1.1.1", timestamp: now }],
        })
        .mockResolvedValueOnce({ Items: [] })
        .mockResolvedValueOnce({ Items: [] });

      dynamoDbLib.batchCall.mockRejectedValueOnce(new Error("DynamoDB write failed"));

      const response = await main();
      expect(response.statusCode).toBe(500);

      const rawClearCall = dynamoDbLib.batchCall.mock.calls.find(
        (call) => call[0].RequestItems.NaadanChordsEmptySearch
      );
      expect(rawClearCall).toBeUndefined();
    });
  });
});
