import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const backend = new URL("../../", import.meta.url);
const frontendPackage = new URL("../frontend/package.json", backend);
const publicDir = new URL("public/", backend);

if (existsSync(frontendPackage)) {
  const options = { cwd: fileURLToPath(backend), stdio: "inherit" };
  execSync("npm --prefix ../frontend install --include=dev", options);
  execSync("npm --prefix ../frontend run build", options);
  await import("./sync-frontend-build.js");
}

const index = new URL("index.html", publicDir);
const html = existsSync(index) ? readFileSync(index, "utf8") : "";
const assets = Array.from(
  html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g),
  ([, asset]) => asset
);
if (!assets.some((asset) => asset.endsWith(".js")) ||
    assets.some((asset) => !existsSync(new URL(asset, publicDir)))) {
  throw Error("Frontend incompleto. Implante o repositório completo ou um ZIP com o frontend compilado em backend/public/.");
}
if (!existsSync(frontendPackage)) console.log("Usando o frontend compilado incluído no pacote.");
