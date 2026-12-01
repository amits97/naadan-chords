import * as s3Lib from "./s3-lib";

const AVATAR_BUCKET = "naadanchords-avatars";
const FETCH_TIMEOUT_MS = 2000;

export async function importAvatar(avatarName, imageUrl) {
  const response = await fetch(imageUrl, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Avatar download failed with status ${response.status}`);
  }

  const key = `public/${avatarName}.png`;

  await s3Lib.call("putObject", {
    Bucket: AVATAR_BUCKET,
    Key: key,
    Body: Buffer.from(await response.arrayBuffer()),
    ContentType: response.headers.get("content-type") ?? "image/png",
  });

  return `https://s3.ap-south-1.amazonaws.com/${AVATAR_BUCKET}/${key}`;
}
