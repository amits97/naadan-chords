import { signInWithRedirect, signOut } from "aws-amplify/auth";
import config from "../config";

export const SOCIAL_PROVIDERS = ["Google", "Facebook"];

const DEFAULT_PROVIDER = "Facebook";
const LAST_PROVIDER_KEY = "social_login_provider";
const PENDING_CONNECT_KEY = "social_connect_provider";
const CONNECTED_ACCOUNTS_PATH = "/account?tab=connections";

const hasSessionStorage = () => typeof sessionStorage !== "undefined";

const readProvider = (key) => {
  const provider = hasSessionStorage() ? sessionStorage.getItem(key) : null;
  return SOCIAL_PROVIDERS.includes(provider) ? provider : null;
};

const cognitoLogoutUrl = () => {
  const params = new URLSearchParams({
    client_id: config.cognito.APP_CLIENT_ID,
    logout_uri: config.oauth.REDIRECT_SIGN_OUT,
  });
  return `https://${config.oauth.DOMAIN}/logout?${params}`;
};

export function startSocialLogin(provider, customState) {
  if (hasSessionStorage()) {
    sessionStorage.setItem(LAST_PROVIDER_KEY, provider);
  }

  return signInWithRedirect({ provider, customState });
}

export function getLastSocialProvider() {
  return readProvider(LAST_PROVIDER_KEY) || DEFAULT_PROVIDER;
}

export async function connectSocialAccount(provider) {
  sessionStorage.setItem(PENDING_CONNECT_KEY, provider);
  await signOut({ global: true });
  window.location.assign(cognitoLogoutUrl());
}

export function hasPendingSocialConnect() {
  return Boolean(readProvider(PENDING_CONNECT_KEY));
}

export function resumeSocialConnect() {
  const provider = readProvider(PENDING_CONNECT_KEY);
  if (!provider) {
    return;
  }

  sessionStorage.removeItem(PENDING_CONNECT_KEY);
  startSocialLogin(provider, CONNECTED_ACCOUNTS_PATH);
}
