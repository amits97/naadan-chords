import { main, findClosestPostId } from "../get";
import * as dynamoDbLib from "../../libs/dynamodb-lib";
import * as userNameLib from "../../libs/username-lib";
import * as postRatings from "../../common/post-ratings";
import * as postComments from "../../common/post-comments";
import * as postIds from "../../common/post-ids";

jest.mock("../../libs/dynamodb-lib");
jest.mock("../../libs/username-lib");
jest.mock("../../common/post-ratings");
jest.mock("../../common/post-comments");
jest.mock("../../common/post-ids");

const POSTS = {
  "munbe-vaa-sillunu-oru-kaadhal": {
    postId: "munbe-vaa-sillunu-oru-kaadhal",
    title: "Munbe Vaa - Sillunu Oru Kaadhal",
    userId: "user-1",
  },
  "about-us": { postId: "about-us", title: "About", userId: "user-1" },
};

const getEvent = (id, queryStringParameters) => ({
  pathParameters: { id },
  queryStringParameters,
});

describe("Posts Service - get", () => {
  beforeEach(() => {
    jest.resetAllMocks();

    dynamoDbLib.call.mockImplementation(async (action, params) => ({
      Item: POSTS[params.Key.postId],
    }));
    postIds.getPostIds.mockImplementation(async (postType) =>
      postType === "POST" ? ["munbe-vaa-sillunu-oru-kaadhal"] : ["about-us"],
    );
    userNameLib.getAuthorAttributes.mockResolvedValue({
      authorName: "Author 1",
      preferredUsername: "author1",
      picture: "pic.jpg",
    });
    postRatings.appendRatings.mockImplementation(async (result) => result);
    postComments.appendCommentsCount.mockImplementation(async (result) => {
      result.Items[0].commentsCount = 3;
      return result;
    });
  });

  it("returns the enriched post for an exact id without listing post ids", async () => {
    const response = await main(getEvent("munbe-vaa-sillunu-oru-kaadhal"));

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({
      postId: "munbe-vaa-sillunu-oru-kaadhal",
      authorName: "Author 1",
      userName: "author1",
      authorPicture: "pic.jpg",
      commentsCount: 3,
      responseFromCache: false,
    });
    expect(JSON.parse(response.body).userId).toBeUndefined();
    expect(postIds.getPostIds).not.toHaveBeenCalled();
  });

  it("serves a repeated request from the cache", async () => {
    await main(getEvent("about-us"));
    const response = await main(getEvent("about-us"));

    expect(JSON.parse(response.body).responseFromCache).toBe(true);
    expect(dynamoDbLib.call).toHaveBeenCalledTimes(1);
  });

  it("resolves a legacy slug to the closest post id", async () => {
    const response = await main(
      getEvent("munbe-vaa-sillunu-oru-kaadhal-guitar-chords"),
    );

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).postId).toBe(
      "munbe-vaa-sillunu-oru-kaadhal",
    );
  });

  it("returns 404 when no post matches", async () => {
    const response = await main(getEvent("zz-unknown-song"));

    expect(response.statusCode).toBe(404);
    expect(JSON.parse(response.body)).toEqual({
      status: false,
      error: "Item not found.",
    });
  });

  it("returns 500 when DynamoDB fails", async () => {
    dynamoDbLib.call.mockRejectedValue(new Error("boom"));

    const response = await main(getEvent("failing-post"));

    expect(response.statusCode).toBe(500);
  });
});

describe("findClosestPostId", () => {
  const ids = ["munbe-vaa-sillunu-oru-kaadhal", "about-us"];

  it("drops trailing segments until a post id contains the slug", () => {
    expect(findClosestPostId(ids, "munbe-vaa-extra-words")).toBe(
      "munbe-vaa-sillunu-oru-kaadhal",
    );
  });

  it("prefers an exact id over a longer id containing the fragment", () => {
    const sequelIds = [
      "makane-x-koodappirannor-vaazha-2",
      "koodappirannor-vaazha-2",
    ];

    expect(findClosestPostId(sequelIds, "koodappirannor-vaazha-2-chords")).toBe(
      "koodappirannor-vaazha-2",
    );
  });

  it("matches a page id", () => {
    expect(findClosestPostId(ids, "about-us-team")).toBe("about-us");
  });

  it("ignores fragments shorter than three characters", () => {
    expect(findClosestPostId(ids, "ab-xyz")).toBeUndefined();
  });
});
