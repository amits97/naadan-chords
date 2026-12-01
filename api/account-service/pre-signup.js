import {
  CognitoIdentityProviderClient,
  AdminCreateUserCommand,
  AdminSetUserPasswordCommand,
  AdminLinkProviderForUserCommand,
  AdminUpdateUserAttributesCommand,
  ListUsersCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import config from "../config";
import { generatePassword } from "../libs/utils";
import { parseFederatedUsername } from "../libs/username-lib";
import { sendWelcomeEmail } from "../libs/email-lib";
import { importAvatar } from "../libs/avatar-lib";

const IDP_PICTURE_ATTRIBUTE = "custom:idp_picture";
const AVATAR_SIZE = 400;
const GOOGLE_PHOTO_SIZE = /=s\d+-c$/;
const USER_POOL_ID = config.cognito.USER_POOL_ID;

const cognito = new CognitoIdentityProviderClient({
  region: config.cognito.REGION,
});

const logError = (message) => (err) => console.error(message, err);

const getAttribute = (user, name) =>
  user.Attributes?.find((attribute) => attribute.Name === name)?.Value;

async function findNativeUser(email) {
  const { Users } = await cognito.send(
    new ListUsersCommand({
      UserPoolId: USER_POOL_ID,
      Filter: 'email = "' + email + '"',
    })
  );

  return Users?.find((user) => user.UserStatus !== "EXTERNAL_PROVIDER");
}

async function createNativeUser(email) {
  const username = email.split("@")[0];

  await cognito.send(
    new AdminCreateUserCommand({
      UserPoolId: USER_POOL_ID,
      DesiredDeliveryMediums: [],
      MessageAction: "SUPPRESS",
      Username: username,
      UserAttributes: [
        { Name: "email", Value: email },
        { Name: "name", Value: username },
      ],
    })
  );

  await cognito.send(
    new AdminSetUserPasswordCommand({
      UserPoolId: USER_POOL_ID,
      Password: generatePassword(),
      Username: username,
      Permanent: true,
    })
  );

  return username;
}

function linkFederatedUser(destinationUsername, federatedUsername) {
  const { providerName, providerUserId } =
    parseFederatedUsername(federatedUsername);

  return cognito.send(
    new AdminLinkProviderForUserCommand({
      DestinationUser: {
        ProviderAttributeValue: destinationUsername,
        ProviderName: "Cognito",
      },
      SourceUser: {
        ProviderAttributeName: "Cognito_Subject",
        ProviderAttributeValue: providerUserId,
        ProviderName: providerName,
      },
      UserPoolId: USER_POOL_ID,
    })
  );
}

const withAvatarSize = (imageUrl) =>
  imageUrl.replace(GOOGLE_PHOTO_SIZE, `=s${AVATAR_SIZE}-c`);

async function importProfilePicture(username, avatarName, imageUrl) {
  const picture = await importAvatar(avatarName, withAvatarSize(imageUrl));

  await cognito.send(
    new AdminUpdateUserAttributesCommand({
      UserPoolId: USER_POOL_ID,
      Username: username,
      UserAttributes: [{ Name: "picture", Value: picture }],
    })
  );
}

async function linkExistingUser(event, nativeUser, idpPicture) {
  await linkFederatedUser(nativeUser.Username, event.userName);

  if (idpPicture && !getAttribute(nativeUser, "picture")) {
    const avatarName =
      getAttribute(nativeUser, "preferred_username") ?? nativeUser.Username;

    await importProfilePicture(
      nativeUser.Username,
      avatarName,
      idpPicture
    ).catch(logError("Profile picture import failed"));
  }
}

async function createAndLinkUser(event, email, name, idpPicture) {
  const username = await createNativeUser(email);
  await linkFederatedUser(username, event.userName);
  event.response.autoConfirmUser = true;

  await Promise.all([
    sendWelcomeEmail(name ?? username, email).catch(
      logError("Welcome email failed")
    ),
    idpPicture &&
      importProfilePicture(username, username, idpPicture).catch(
        logError("Profile picture import failed")
      ),
  ]);
}

exports.handler = async (event) => {
  const {
    email,
    name,
    [IDP_PICTURE_ATTRIBUTE]: idpPicture,
  } = event.request.userAttributes;

  if (!event.triggerSource.includes("ExternalProvider") || !email) {
    return event;
  }

  try {
    const nativeUser = await findNativeUser(email);

    if (nativeUser) {
      await linkExistingUser(event, nativeUser, idpPicture);
    } else {
      await createAndLinkUser(event, email, name, idpPicture);
    }
  } catch (err) {
    logError("Linking federated user failed")(err);
  }

  return event;
};
