import {
  parseFederatedUsername,
  syncRewriteFederatedUsername,
} from "../username-lib";

const mockSend = jest.fn();

jest.mock("../cognito-lib", () => ({ call: jest.fn() }));
jest.mock("@aws-sdk/client-cognito-identity-provider", () => ({
  CognitoIdentityProviderClient: jest.fn(() => ({ send: mockSend })),
  ListUsersCommand: jest.fn((input) => ({ type: "ListUsers", input })),
  AdminUpdateUserAttributesCommand: jest.fn((input) => ({
    type: "AdminUpdateUserAttributes",
    input,
  })),
}));

const rewriteUsername = (email) =>
  new Promise((resolve, reject) =>
    syncRewriteFederatedUsername(email, resolve, reject)
  );

const updateCalls = () =>
  mockSend.mock.calls
    .map(([command]) => command)
    .filter((command) => command.type === "AdminUpdateUserAttributes");

describe("username-lib", () => {
  beforeEach(() => {
    mockSend.mockReset();
  });

  describe("parseFederatedUsername", () => {
    it.each([
      ["Google_1234567890", "Google", "1234567890"],
      ["Facebook_987654", "Facebook", "987654"],
    ])("parses %s", (username, providerName, providerUserId) => {
      expect(parseFederatedUsername(username)).toEqual({
        providerName,
        providerUserId,
      });
    });

    it.each(["amit", "amit_sn", "Twitter_123"])(
      "returns null for non-federated username %s",
      (username) => {
        expect(parseFederatedUsername(username)).toBeNull();
      }
    );
  });

  describe("syncRewriteFederatedUsername", () => {
    it("sets preferred_username from the email for a lone federated user", async () => {
      mockSend
        .mockResolvedValueOnce({
          Users: [
            { Username: "Google_123", UserStatus: "EXTERNAL_PROVIDER" },
          ],
        })
        .mockResolvedValueOnce({ Users: [] })
        .mockResolvedValueOnce({});

      await rewriteUsername("jane@example.com");

      expect(updateCalls()).toHaveLength(1);
      expect(updateCalls()[0].input).toMatchObject({
        Username: "Google_123",
        UserAttributes: [{ Name: "preferred_username", Value: "jane" }],
      });
    });

    it("suffixes the provider user id when the username is taken", async () => {
      mockSend
        .mockResolvedValueOnce({
          Users: [
            { Username: "Facebook_456", UserStatus: "EXTERNAL_PROVIDER" },
          ],
        })
        .mockResolvedValueOnce({ Users: [{ Username: "jane" }] })
        .mockResolvedValueOnce({});

      await rewriteUsername("jane@example.com");

      expect(updateCalls()[0].input.UserAttributes).toEqual([
        { Name: "preferred_username", Value: "jane_456" },
      ]);
    });

    it("leaves native users untouched", async () => {
      mockSend.mockResolvedValueOnce({
        Users: [{ Username: "jane", UserStatus: "CONFIRMED" }],
      });

      await rewriteUsername("jane@example.com");

      expect(updateCalls()).toHaveLength(0);
    });
  });
});
