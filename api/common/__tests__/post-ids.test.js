import { getPostIds } from "../post-ids";
import * as dynamoDbLib from "../../libs/dynamodb-lib";

jest.mock("../../libs/dynamodb-lib");

describe("getPostIds", () => {
  it("pages through the postType index and caches the ids per type", async () => {
    dynamoDbLib.call
      .mockResolvedValueOnce({
        Items: [{ postId: "song-a" }],
        LastEvaluatedKey: { postId: "song-a" },
      })
      .mockResolvedValueOnce({ Items: [{ postId: "song-b" }] });

    expect(await getPostIds("POST")).toEqual(["song-a", "song-b"]);
    expect(await getPostIds("POST")).toEqual(["song-a", "song-b"]);

    expect(dynamoDbLib.call).toHaveBeenCalledTimes(2);
    expect(dynamoDbLib.call).toHaveBeenLastCalledWith(
      "query",
      expect.objectContaining({
        IndexName: "postType-updatedAt-index",
        ExpressionAttributeValues: { ":postType": "POST" },
        ExclusiveStartKey: { postId: "song-a" },
      }),
    );
  });
});
