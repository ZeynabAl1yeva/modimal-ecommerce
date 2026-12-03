import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { validateSeedData, readSeedData } from "./seed.js";
import SwaggerParser from "@apidevtools/swagger-parser";
function check(dir) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const p = dir + "/" + f.name;
    if (f.isDirectory()) check(p);
    else if (p.endsWith(".js")) execFileSync(process.execPath, ["--check", p]);
  }
}
for (const dir of ["src", "scripts", "tests"]) check(dir);
await validateSeedData(await readSeedData());
await SwaggerParser.validate("docs/openapi.yaml");
console.log(
  "JavaScript syntax, complete seed data, image paths, and OpenAPI specification verified.",
);
