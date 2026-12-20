import { main } from "../admin/empty-search-summary";
import * as dynamoDbLib from "../../libs/dynamodb-lib";
import * as adminCheckLib from "../../libs/admincheck-lib";

jest.mock("../../libs/dynamodb-lib");
jest.mock("../../libs/admincheck-lib");

const makeEvent = () => ({
  requestContext: {
    identity: {
      cognitoAuthenticationProvider: "pool:ap-south-1:user-sub-123",
    },
  },
});

describe("Analytics Service - empty-search-summary", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("denies access for non-admin users", async () => {
    adminCheckLib.checkIfAdmin.mockResolvedValueOnce(false);

    const response = await main(makeEvent());
    expect(response.statusCode).toBe(500);
    expect(JSON.parse(response.body)).toEqual({
      status: false,
      message: "Access denied",
    });
    expect(dynamoDbLib.call).not.toHaveBeenCalled();
  });

  it("queries up to 100 summary items including history and timestamps", async () => {
    adminCheckLib.checkIfAdmin.mockResolvedValueOnce(true);

    const mockItems = [
      {
        searchQuery: "neeyilla neram",
        count: 7,
        type: "SEARCH",
        firstSearchedAt: 1796774400000,
        lastSearchedAt: 1797638400000,
        history: { "2026-12-07": 2, "2026-12-14": 5 },
      },
    ];

    dynamoDbLib.call.mockResolvedValueOnce({ Items: mockItems });

    const response = await main(makeEvent());
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual(mockItems);

    expect(dynamoDbLib.call).toHaveBeenCalledWith(
      "query",
      expect.objectContaining({
        TableName: "NaadanChordsEmptySearchSummary",
        IndexName: "type-count-index",
        Limit: 100,
        ScanIndexForward: false,
      })
    );
  });
});
