import * as dynamoDbLib from "../../libs/dynamodb-lib";
import * as adminCheckLib from "../../libs/admincheck-lib";
import { success, failure } from "../../libs/response-lib";

const SUMMARY_LIMIT = 100;

export async function main(event) {
  const provider = event.requestContext.identity.cognitoAuthenticationProvider;
  const sub = provider.split(":")[2];

  if (!(await adminCheckLib.checkIfAdmin(sub))) {
    return failure({ status: false, message: "Access denied" });
  }

  const params = {
    TableName: "NaadanChordsEmptySearchSummary",
    IndexName: "type-count-index",
    KeyConditionExpression: "#type = :type",
    ExpressionAttributeValues: { ":type": "SEARCH" },
    ExpressionAttributeNames: { "#type": "type" },
    ScanIndexForward: false,
    Limit: SUMMARY_LIMIT,
  };

  try {
    const items = [];
    let result;

    do {
      params.Limit = SUMMARY_LIMIT - items.length;
      result = await dynamoDbLib.call("query", params);
      items.push(...(result.Items || []));
      params.ExclusiveStartKey = result.LastEvaluatedKey;
    } while (
      result.hasOwnProperty("LastEvaluatedKey") &&
      items.length < SUMMARY_LIMIT
    );

    return success(items.slice(0, SUMMARY_LIMIT));
  } catch (e) {
    return failure({ status: false, error: e });
  }
}
