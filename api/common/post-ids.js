import NodeCache from "node-cache";
import * as dynamoDbLib from "../libs/dynamodb-lib";

const cache = new NodeCache({ stdTTL: 3600 });

export async function getPostIds(postType) {
  const cachedPostIds = cache.get(postType);
  if (cachedPostIds) {
    return cachedPostIds;
  }

  const params = {
    TableName: "NaadanChords",
    IndexName: "postType-updatedAt-index",
    KeyConditionExpression: "postType = :postType",
    ExpressionAttributeValues: {
      ":postType": postType,
    },
    ScanIndexForward: false,
    ProjectionExpression: "postId",
  };

  const postIds = [];
  let lastEvaluatedKey;
  do {
    const result = await dynamoDbLib.call("query", {
      ...params,
      ExclusiveStartKey: lastEvaluatedKey,
    });
    postIds.push(...result.Items.map(({ postId }) => postId));
    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  cache.set(postType, postIds);
  return postIds;
}
