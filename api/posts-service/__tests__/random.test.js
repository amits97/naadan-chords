import { randomInt } from "crypto";
import { main } from "../random";
import * as dynamoDbLib from "../../libs/dynamodb-lib";
import * as postIds from "../../common/post-ids";
import * as postEnrich from "../../common/post-enrich";

jest.mock("crypto", () => ({ randomInt: jest.fn() }));
jest.mock("../../libs/dynamodb-lib");
jest.mock("../../common/post-ids");
jest.mock("../../common/post-enrich");

const IDS = ["song-a", "song-b", "song-c"];

describe("Posts Service - random", () => {
  beforeEach(() => {
    jest.resetAllMocks();

    postIds.getPostIds.mockResolvedValue(IDS);
    dynamoDbLib.call.mockImplementation(async (action, params) => ({
      Item: { postId: params.Key.postId, userId: "user-1" },
    }));
    postEnrich.enrichPost.mockImplementation(async ({ userId, ...post }) => ({
      ...post,
      authorName: "Author 1",
    }));
  });

  it("draws an index below the number of posts", async () => {
    randomInt.mockReturnValue(2);

    const response = await main();

    expect(postIds.getPostIds).toHaveBeenCalledWith("POST");
    expect(randomInt).toHaveBeenCalledWith(IDS.length);
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({
      postId: "song-c",
      authorName: "Author 1",
    });
  });

  it("returns 500 when the post lookup fails", async () => {
    randomInt.mockReturnValue(0);
    dynamoDbLib.call.mockRejectedValue(new Error("boom"));

    const response = await main();

    expect(response.statusCode).toBe(500);
  });
});
