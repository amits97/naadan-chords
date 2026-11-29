import NodeCache from "node-cache";
import * as dynamoDbLib from "../libs/dynamodb-lib";
import { success, notFound, failure } from "../libs/response-lib";
import { getPostIds } from "../common/post-ids";
import { enrichPost } from "../common/post-enrich";

const cacheTTL = 300; // 5 mins
const myCache = new NodeCache();

const MIN_SLUG_FRAGMENT_LENGTH = 3;

async function getPost(postId) {
  const result = await dynamoDbLib.call("get", {
    TableName: "NaadanChords",
    Key: { postId },
  });
  return result.Item;
}

export function findClosestPostId(postIds, slug) {
  const segments = slug.split("-");

  while (segments.join("-").length >= MIN_SLUG_FRAGMENT_LENGTH) {
    const fragment = segments.join("-");
    const match =
      postIds.find((postId) => postId === fragment) ??
      postIds.find((postId) => postId.includes(fragment));
    if (match) {
      return match;
    }
    segments.pop();
  }
}

async function findPost(slug) {
  const post = await getPost(slug);
  if (post) {
    return post;
  }

  const postIds = [
    ...(await getPostIds("POST")),
    ...(await getPostIds("PAGE")),
  ];
  const closestPostId = findClosestPostId(postIds, slug);
  return closestPostId && getPost(closestPostId);
}

export async function main(event) {
  const slug = event.pathParameters.id;
  const cache = myCache.get("getCache") || {};

  if (event.queryStringParameters?.clearCache) {
    delete cache[slug];
  }

  if (cache[slug]) {
    return success({ ...cache[slug], responseFromCache: true });
  }

  try {
    const post = await findPost(slug);
    if (!post) {
      return notFound({ status: false, error: "Item not found." });
    }

    cache[slug] = await enrichPost(post);
    myCache.set("getCache", cache, cacheTTL);
    return success({ ...cache[slug], responseFromCache: false });
  } catch (e) {
    return failure({ status: false, error: e });
  }
}
