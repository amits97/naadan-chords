import { handler } from "../pre-signup";
import { sendWelcomeEmail } from "../../libs/email-lib";
import { importAvatar } from "../../libs/avatar-lib";

const mockSend = jest.fn();

jest.mock("@aws-sdk/client-cognito-identity-provider", () => {
  const command = (type) => jest.fn((input) => ({ type, input }));
  return {
    CognitoIdentityProviderClient: jest.fn(() => ({
      send: (...args) => mockSend(...args),
    })),
    AdminCreateUserCommand: command("AdminCreateUser"),
    AdminSetUserPasswordCommand: command("AdminSetUserPassword"),
    AdminLinkProviderForUserCommand: command("AdminLinkProviderForUser"),
    AdminUpdateUserAttributesCommand: command("AdminUpdateUserAttributes"),
    ListUsersCommand: command("ListUsers"),
  };
});
jest.mock("../../libs/cognito-lib", () => ({ call: jest.fn() }));
jest.mock("../../libs/email-lib", () => ({ sendWelcomeEmail: jest.fn() }));
jest.mock("../../libs/avatar-lib", () => ({ importAvatar: jest.fn() }));

const AVATAR_URL =
  "https://s3.ap-south-1.amazonaws.com/naadanchords-avatars/public/jane.png";
const GOOGLE_PICTURE = "https://lh3.googleusercontent.com/a/photo";

const googleSignUp = (attributes = {}) => ({
  triggerSource: "PreSignUp_ExternalProvider",
  userName: "Google_123",
  request: {
    userAttributes: {
      email: "jane@example.com",
      name: "Jane",
      "custom:idp_picture": GOOGLE_PICTURE,
      ...attributes,
    },
  },
  response: {},
});

const sentCommands = (type) =>
  mockSend.mock.calls
    .map(([command]) => command)
    .filter((command) => command.type === type);

const respondTo = (responses) =>
  mockSend.mockImplementation(async (command) => responses[command.type] ?? {});

describe("pre-signup", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSend.mockReset();
    sendWelcomeEmail.mockResolvedValue({});
    importAvatar.mockResolvedValue(AVATAR_URL);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("ignores native sign-ups", async () => {
    const event = { triggerSource: "PreSignUp_SignUp", request: { userAttributes: {} } };

    await expect(handler(event)).resolves.toBe(event);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("creates, links, welcomes and imports the picture for a new user", async () => {
    respondTo({ ListUsers: { Users: [] } });

    const event = await handler(googleSignUp());

    expect(sentCommands("AdminCreateUser")[0].input.Username).toBe("jane");
    expect(sentCommands("AdminLinkProviderForUser")[0].input).toMatchObject({
      DestinationUser: { ProviderAttributeValue: "jane" },
      SourceUser: { ProviderName: "Google", ProviderAttributeValue: "123" },
    });
    expect(event.response.autoConfirmUser).toBe(true);
    expect(sendWelcomeEmail).toHaveBeenCalledWith("Jane", "jane@example.com");
    expect(importAvatar).toHaveBeenCalledWith("jane", GOOGLE_PICTURE);
    expect(sentCommands("AdminUpdateUserAttributes")[0].input).toMatchObject({
      Username: "jane",
      UserAttributes: [{ Name: "picture", Value: AVATAR_URL }],
    });
  });

  it("requests a larger Google photo", async () => {
    respondTo({ ListUsers: { Users: [] } });

    await handler(
      googleSignUp({ "custom:idp_picture": `${GOOGLE_PICTURE}=s96-c` })
    );

    expect(importAvatar).toHaveBeenCalledWith(
      "jane",
      `${GOOGLE_PICTURE}=s400-c`
    );
  });

  it("still signs up when the welcome email and picture import fail", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    respondTo({ ListUsers: { Users: [] } });
    sendWelcomeEmail.mockRejectedValue(new Error("SES down"));
    importAvatar.mockRejectedValue(new Error("timeout"));

    const event = await handler(googleSignUp());

    expect(event.response.autoConfirmUser).toBe(true);
    expect(event.error).toBeUndefined();
  });

  it("links an existing user and imports the picture when they have none", async () => {
    respondTo({
      ListUsers: {
        Users: [
          { Username: "Facebook_9", UserStatus: "EXTERNAL_PROVIDER" },
          {
            Username: "jane",
            UserStatus: "CONFIRMED",
            Attributes: [{ Name: "preferred_username", Value: "janed" }],
          },
        ],
      },
    });

    const event = await handler(googleSignUp());

    expect(sentCommands("AdminCreateUser")).toHaveLength(0);
    expect(
      sentCommands("AdminLinkProviderForUser")[0].input.DestinationUser
        .ProviderAttributeValue
    ).toBe("jane");
    expect(importAvatar).toHaveBeenCalledWith("janed", GOOGLE_PICTURE);
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
    expect(event.response.autoConfirmUser).toBeUndefined();
  });

  it("returns the event untouched when linking fails", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockSend.mockImplementation(async (command) => {
      if (command.type === "AdminLinkProviderForUser") {
        throw new Error("link failed");
      }
      return { Users: [{ Username: "jane", UserStatus: "CONFIRMED" }] };
    });
    const signUp = googleSignUp();
    const original = JSON.parse(JSON.stringify(signUp));

    const event = await handler(signUp);

    expect(JSON.parse(JSON.stringify(event))).toEqual(original);
    expect(console.error).toHaveBeenCalled();
  });

  it("looks up existing users with all their attributes", async () => {
    respondTo({ ListUsers: { Users: [] } });

    await handler(googleSignUp());

    expect(sentCommands("ListUsers")[0].input.AttributesToGet).toBeUndefined();
  });

  it("keeps an existing user's own picture", async () => {
    respondTo({
      ListUsers: {
        Users: [
          {
            Username: "jane",
            UserStatus: "CONFIRMED",
            Attributes: [{ Name: "picture", Value: AVATAR_URL }],
          },
        ],
      },
    });

    await handler(googleSignUp());

    expect(importAvatar).not.toHaveBeenCalled();
    expect(sentCommands("AdminUpdateUserAttributes")).toHaveLength(0);
  });
});
