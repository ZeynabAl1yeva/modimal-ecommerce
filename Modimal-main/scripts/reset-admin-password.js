import "dotenv/config";
import { input, password as secret } from "@inquirer/prompts";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import { connectDatabase } from "../src/config/database.js";
import { validateEnvironment } from "../src/config/environment.js";
import { email, password } from "../src/utils/validation.js";
import { resetAdminPassword } from "../src/services/adminPasswordService.js";

// Dependencies are injectable for tests; the executable always uses hidden TTY prompts.
export async function runResetPassword({
  prompt = input,
  promptPassword = secret,
  connect = connectDatabase,
  disconnect = () => mongoose.disconnect(),
  reset = resetAdminPassword,
  validateConfig = () => validateEnvironment({ auth: false }),
  interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY),
  args = process.argv.slice(2),
  log = (message) => console.log(message),
  error = (message) => console.error(message),
} = {}) {
  try {
    if (!interactive || args.length) {
      error(
        "Run npm run admin:reset-password in an interactive terminal without arguments. Passwords must be entered at the hidden prompts.",
      );
      return 1;
    }
    validateConfig();
    const address = email(await prompt({ message: "Existing admin email:" }));
    const pass = password(
      await promptPassword({
        message: "New password (8+ characters; hidden):",
        mask: false,
        toggleMask: false,
      }),
    );
    const confirmation = await promptPassword({
      message: "Confirm new password (hidden):",
      mask: false,
      toggleMask: false,
    });
    if (pass !== confirmation) {
      error("Passwords do not match. No account was changed.");
      return 1;
    }
    // Resetting credentials must not initialize collections or alter indexes.
    mongoose.set("autoIndex", false);
    mongoose.set("autoCreate", false);
    await connect();
    await reset(address, pass, confirmation);
    log(
      "Admin password reset. Existing sessions for this account have been revoked. Sign in with the new password.",
    );
    return 0;
  } catch (e) {
    if (["ExitPromptError", "AbortPromptError"].includes(e.name))
      error("Canceled. No reset was requested.");
    else if (e.status === 400 || e.status === 404) error(e.message);
    else
      error(
        "Admin password reset failed. Check configuration and database access. If the connection was interrupted, verify by signing in or rerun the command.",
      );
    return 1;
  } finally {
    try {
      await disconnect();
    } catch {
      error("Could not close the database connection cleanly.");
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = await runResetPassword();
