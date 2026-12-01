import { importAvatar } from "../avatar-lib";
import * as s3Lib from "../s3-lib";

jest.mock("../s3-lib", () => ({ call: jest.fn() }));

const mockFetchResponse = (response) => {
  global.fetch = jest.fn().mockResolvedValue(response);
};

describe("avatar-lib", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("copies the image into the avatars bucket", async () => {
    mockFetchResponse({
      ok: true,
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
      headers: { get: () => "image/jpeg" },
    });

    const url = await importAvatar("jane", "https://example.com/photo");

    expect(s3Lib.call).toHaveBeenCalledWith(
      "putObject",
      expect.objectContaining({
        Bucket: "naadanchords-avatars",
        Key: "public/jane.png",
        ContentType: "image/jpeg",
      })
    );
    expect(url).toBe(
      "https://s3.ap-south-1.amazonaws.com/naadanchords-avatars/public/jane.png"
    );
  });

  it("rejects when the download fails", async () => {
    mockFetchResponse({ ok: false, status: 404 });

    await expect(
      importAvatar("jane", "https://example.com/missing")
    ).rejects.toThrow("404");
    expect(s3Lib.call).not.toHaveBeenCalled();
  });
});
