import "dotenv/config";
import { input, password as secret, confirm } from "@inquirer/prompts";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "../src/models/User.js";
import { connectDatabase } from "../src/config/database.js";
import { validateEnvironment } from "../src/config/environment.js";
import { email, password, text } from "../src/utils/validation.js";
try {
  validateEnvironment({ auth: false });
  const address = email(await input({ message: "Admin email:" }));
  const pass = password(
    await secret({
      message: "New admin password (8+ characters; hidden):",
      mask: "*",
    }),
  );
  if (pass !== (await secret({ message: "Confirm password:", mask: "*" })))
    throw new Error("Passwords do not match");
  await connectDatabase();
  await User.init();
  const existing = await User.findOne({ email: address });
  if (existing) {
    if (
      !(await confirm({
        message: "Promote/update this existing account and reset its password?",
        default: false,
      }))
    )
      throw new Error("Canceled");
    await User.updateOne(
      { _id: existing._id },
      {
        $set: { role: "admin", passwordHash: await bcrypt.hash(pass, 12) },
        $inc: { adminSessionVersion: 1 },
      },
    );
  } else {
    const name = text(
      await input({ message: "Admin display name:" }),
      "name",
      2,
      80,
    );
    await User.create({
      name,
      email: address,
      role: "admin",
      passwordHash: await bcrypt.hash(pass, 12),
    });
  }
  console.log("Administrator account is ready. Sign in through the dashboard.");
} catch (e) {
  console.error(
    e.name === "ExitPromptError"
      ? "Canceled"
      : e.status === 400 ||
          ["Passwords do not match", "Canceled"].includes(e.message)
        ? e.message
        : "Admin creation failed. Check configuration and database access.",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
