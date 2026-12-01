import config from "../config";
import * as cognitoLib from "./cognito-lib";

export async function getAuthorAttributes(userId) {
  try {
    const userParams = {
      UserPoolId: config.cognito.USER_POOL_ID,
      AttributesToGet: ["name"],
      Filter: 'sub="' + userId + '"',
    };

    let userResults = await cognitoLib.call("listUsers", userParams);
    let user = userResults?.Users?.[0];
    if (!user) {
      return {
        authorName: "",
        userName: "",
        preferredUsername: "",
        picture: "",
        userCreateDate: "",
        identities: "",
      };
    }

    let authorName = user.Attributes?.[0]?.Value ?? user.Username;
    let picture;
    let identities;
    let userName = user.Username;
    let preferredUsername;
    let userCreateDate = user.UserCreateDate;

    try {
      userParams.AttributesToGet = ["preferred_username"];
      userResults = await cognitoLib.call("listUsers", userParams);
      preferredUsername = userResults.Users?.[0]?.Attributes?.[0]?.Value;
    } catch (e) {
      // Ignore, preferred_username does not exist.
    }

    try {
      userParams.AttributesToGet = ["picture"];
      userResults = await cognitoLib.call("listUsers", userParams);
      picture = userResults.Users?.[0]?.Attributes?.[0]?.Value;
    } catch (e) {
      // Ignore, picture does not exist.
    }

    try {
      userParams.AttributesToGet = ["identities"];
      userResults = await cognitoLib.call("listUsers", userParams);
      identities = userResults.Users?.[0]?.Attributes?.[0]?.Value;
    } catch (e) {
      // Ignore, identities does not exist.
    }

    return {
      authorName,
      userName,
      preferredUsername,
      picture,
      userCreateDate,
      identities,
    };
  } catch (e) {
    return {
      authorName: "",
      userName: "",
      preferredUsername: "",
      picture: "",
      userCreateDate: "",
      identities: "",
    };
  }
}

export async function getAuthorEmail(userId) {
  try {
    const userParams = {
      UserPoolId: config.cognito.USER_POOL_ID,
      AttributesToGet: ["email"],
      Filter: 'sub="' + userId + '"',
    };

    let userResults = await cognitoLib.call("listUsers", userParams);
    let email = userResults.Users?.[0]?.Attributes?.[0]?.Value;
    return email;
  } catch (e) {
    return null;
  }
}

export async function getUserId(userName) {
  const userParams = {
    UserPoolId: config.cognito.USER_POOL_ID,
    AttributesToGet: ["sub"],
    Filter: 'preferred_username="' + userName + '"',
  };

  let userResults = await cognitoLib.call("listUsers", userParams);
  if (userResults.Users[0]?.Attributes[0]?.Value) {
    return userResults.Users[0].Attributes[0].Value;
  } else {
    userParams.Filter = 'username="' + userName + '"';
    userResults = await cognitoLib.call("listUsers", userParams);
    return userResults.Users[0] ? userResults.Users[0].Attributes[0].Value : "";
  }
}

export async function getAdminUsers() {
  const userParams = {
    UserPoolId: config.cognito.USER_POOL_ID,
    GroupName: "admin",
  };

  let userResults = await cognitoLib.call("listUsersInGroup", userParams);
  return userResults.Users;
}

const FEDERATED_PROVIDERS = ["Google", "Facebook"];

export function parseFederatedUsername(username) {
  const separatorIndex = username.indexOf("_");
  const providerName = username.slice(0, separatorIndex);

  if (separatorIndex === -1 || !FEDERATED_PROVIDERS.includes(providerName)) {
    return null;
  }

  return { providerName, providerUserId: username.slice(separatorIndex + 1) };
}

async function getAvailableUsername(cognito, ListUsersCommand, email, suffix) {
  const username = email.split("@")[0];
  const { Users } = await cognito.send(
    new ListUsersCommand({
      UserPoolId: config.cognito.USER_POOL_ID,
      AttributesToGet: ["sub"],
      Filter: 'username="' + username + '"',
    })
  );

  return Users && Users.length > 0 ? `${username}_${suffix}` : username;
}

export async function syncRewriteFederatedUsername(email, callback, error) {
  const {
    CognitoIdentityProviderClient,
    ListUsersCommand,
    AdminUpdateUserAttributesCommand,
  } = await import("@aws-sdk/client-cognito-identity-provider");
  const cognito = new CognitoIdentityProviderClient({ region: "ap-south-1" });

  try {
    const { Users } = await cognito.send(
      new ListUsersCommand({
        UserPoolId: config.cognito.USER_POOL_ID,
        AttributesToGet: ["email"],
        Filter: 'email = "' + email + '"',
      })
    );
    const user = Users && Users.length === 1 ? Users[0] : null;
    const federatedIdentity =
      user?.UserStatus === "EXTERNAL_PROVIDER" &&
      parseFederatedUsername(user.Username);

    if (federatedIdentity) {
      const preferredUsername = await getAvailableUsername(
        cognito,
        ListUsersCommand,
        email,
        federatedIdentity.providerUserId
      );

      await cognito.send(
        new AdminUpdateUserAttributesCommand({
          UserAttributes: [
            { Name: "preferred_username", Value: preferredUsername },
          ],
          UserPoolId: config.cognito.USER_POOL_ID,
          Username: user.Username,
        })
      );
    }

    callback();
  } catch (err) {
    error(err);
  }
}
