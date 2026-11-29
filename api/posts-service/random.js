import { randomInt } from "crypto";
import * as dynamoDbLib from "../libs/dynamodb-lib";
import { success, failure } from "../libs/response-lib";
import { getPostIds } from "../common/post-ids";
import { enrichPost } from "../common/post-enrich";

export async function main() {
  try {
    const postIds = await getPostIds("POST");
    const postId = postIds[randomInt(postIds.length)];
    const { Item } = await dynamoDbLib.call("get", {
      TableName: "NaadanChords",
      Key: { postId },
    });

    return success(await enrichPost(Item));
  } catch (e) {
    return failure({ status: false, error: e });
  }
}
