import * as emailLib from "../libs/email-lib";
import { syncRewriteFederatedUsername } from "../libs/username-lib";

exports.handler = (event, context, callback) => {
  try {
    if (event.triggerSource === "PostConfirmation_ConfirmSignUp") {
      const { name, email } = event.request.userAttributes;

      emailLib.sendWelcomeEmail(name, email).finally(() => {
        syncRewriteFederatedUsername(email, () => {
          callback(null, event);
        }, (err) => {
          console.error("Username rewrite failed", err);
          callback(null, event);
        });
      });
    } else {
      context.done(null, event);
    }
  } catch (e) {
    console.error("Post-confirmation trigger failed", e);
    context.done(null,event);
  }
}
