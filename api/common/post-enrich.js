import * as userNameLib from "../libs/username-lib";
import { appendRatings } from "./post-ratings";
import { appendCommentsCount } from "./post-comments";

export async function enrichPost({ userId, ...post }) {
  const author = await userNameLib.getAuthorAttributes(userId);
  const result = await appendRatings({
    Items: [
      {
        ...post,
        authorName: author.authorName,
        userName: author.preferredUsername ?? author.userName,
        authorPicture: author.picture,
      },
    ],
  });
  const { Items } = await appendCommentsCount(result);
  return Items[0];
}
