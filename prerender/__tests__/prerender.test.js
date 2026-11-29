import axios from "axios";
import { handler } from "../prerender";
import * as dynamoDbLib from "../libs/dynamodb-lib";

jest.mock("axios");
jest.mock("../libs/dynamodb-lib");

const HOSTNAME = "https://www.naadanchords.com";
const SITEMAP = `<?xml version="1.0"?><urlset>
  <url><loc>${HOSTNAME}/munbe-vaa-sillunu-oru-kaadhal</loc></url>
  <url><loc>${HOSTNAME}/about</loc></url>
</urlset>`;
const NOT_FOUND_HTML = "<html>not found</html>";

const request = (url) => handler({ queryStringParameters: { url } });
const apiCalls = () =>
  axios.get.mock.calls.filter(([url]) => url.startsWith("https://api."));

describe("prerender handler", () => {
  beforeEach(() => {
    jest.resetAllMocks();

    axios.get.mockImplementation(async (url) => {
      if (url.endsWith("/sitemap.xml")) {
        return { data: SITEMAP };
      }
      if (url.endsWith("/posts/munbe-vaa-sillunu-oru-kaadhal-guitar-chords")) {
        return { data: { postId: "munbe-vaa-sillunu-oru-kaadhal" } };
      }
      if (url.endsWith("/posts/new-song-not-in-sitemap")) {
        return { data: { postId: "new-song-not-in-sitemap" } };
      }
      throw Object.assign(new Error("Not Found"), { response: { status: 404 } });
    });

    dynamoDbLib.call.mockImplementation(async (action, params) =>
      action === "get" && params.Key.url === "not-found"
        ? { Item: { html: NOT_FOUND_HTML, timestamp: Date.now() } }
        : {},
    );
  });

  it("rejects a request without a url", async () => {
    expect((await handler({ queryStringParameters: {} })).statusCode).toBe(400);
    expect((await handler({})).statusCode).toBe(400);
  });

  it("rejects hosts outside the allow list", async () => {
    const response = await request("https://evil.example.com/about");

    expect(response.statusCode).toBe(400);
    expect(axios.get).not.toHaveBeenCalled();
  });

  it("serves a cached page without fetching the sitemap", async () => {
    dynamoDbLib.call.mockResolvedValueOnce({
      Item: { html: "<html>cached</html>", timestamp: Date.now() },
    });

    const response = await request(`${HOSTNAME}/about`);

    expect(response).toMatchObject({ statusCode: 200, body: "<html>cached</html>" });
    expect(axios.get).not.toHaveBeenCalled();
  });

  it("redirects a legacy slug to its sitemap url, keeping the tab", async () => {
    const response = await request(
      `${HOSTNAME}/munbe-vaa-sillunu-oru-kaadhal-guitar-chords?tab=video`,
    );

    expect(response.statusCode).toBe(301);
    expect(response.headers.Location).toBe(
      `${HOSTNAME}/munbe-vaa-sillunu-oru-kaadhal?tab=video`,
    );
  });

  it("serves the cached 404 page when the api finds no post", async () => {
    const response = await request(`${HOSTNAME}/zz-unknown-song`);

    expect(response).toMatchObject({ statusCode: 404, body: NOT_FOUND_HTML });
    expect(apiCalls()).toHaveLength(1);
  });

  it("does not redirect to a post that is missing from the sitemap", async () => {
    const response = await request(`${HOSTNAME}/new-song-not-in-sitemap`);

    expect(response.statusCode).toBe(404);
  });

  it.each([
    "/a/b-nested-path",
    "/UPPER-CASE-SLUG",
    "/..%2F..%2Fetc",
    "/%2Fevil.example.com",
    "/ab",
    `/${"a".repeat(201)}`,
    "/https:%2F%2Fevil.example.com",
  ])("returns 404 for %s without calling the api", async (path) => {
    const response = await request(`${HOSTNAME}${path}`);

    expect(response.statusCode).toBe(404);
    expect(apiCalls()).toHaveLength(0);
  });
});
