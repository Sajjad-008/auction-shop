import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default function globalSetup() {
  execSync("npm run e2e:reset", {
    cwd: path.resolve(__dirname, "../../server"),
    stdio: "inherit",
  });
}