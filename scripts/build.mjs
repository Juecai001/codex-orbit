import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { buildMetadataEnv, createBuildMetadata } from "./build-metadata.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const viteBin = path.join(projectRoot, "node_modules", "vite", "bin", "vite.js");
const buildDir = path.join(projectRoot, "build");
const staticBasePlaceholder = "/__CODEX_WEBUI_BASE__";
const serviceWorkerVersionPlaceholder = "__CODEX_WEBUI_APP_VERSION__";
const buildMetadata = createBuildMetadata(projectRoot);
const buildEnv = buildMetadataEnv(buildMetadata);

function runStaticBuild() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [viteBin, "build"], {
      cwd: projectRoot,
      stdio: "inherit",
      env: {
        ...process.env,
        ...buildEnv,
        CODEX_WEBUI_BUILD_BASE_PATH: process.env.CODEX_WEBUI_BUILD_BASE_PATH ?? staticBasePlaceholder
      }
    });

    child.once("exit", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`static build failed with ${signal ? `signal ${signal}` : `exit code ${code}`}.`));
    });
    child.once("error", reject);
  });
}

async function patchStaticBuildMetadata() {
  const versionPath = path.join(buildDir, "static", "_app", "version.json");
  const serviceWorkerPath = path.join(buildDir, "static", "service-worker.js");
  const versionPayload = JSON.parse(await fs.readFile(versionPath, "utf8"));
  const version = String(versionPayload.version ?? buildMetadata.version).trim();
  if (!version || version !== buildMetadata.version) {
    throw new Error("SvelteKit version payload does not match the build metadata version.");
  }

  await fs.writeFile(
    versionPath,
    `${JSON.stringify({
      ...versionPayload,
      version: buildMetadata.version,
      packageVersion: buildMetadata.packageVersion,
      commit: buildMetadata.commit,
      commitShort: buildMetadata.commitShort,
      dirty: buildMetadata.dirty,
      builtAt: buildMetadata.timestamp,
      buildEpochMs: buildMetadata.epochMs
    })}\n`
  );

  const serviceWorker = await fs.readFile(serviceWorkerPath, "utf8");
  if (!serviceWorker.includes(serviceWorkerVersionPlaceholder)) {
    throw new Error("service-worker.js is missing the app version placeholder.");
  }
  await fs.writeFile(serviceWorkerPath, serviceWorker.replaceAll(serviceWorkerVersionPlaceholder, buildMetadata.version));
}

await fs.mkdir(buildDir, { recursive: true });
await runStaticBuild();
await patchStaticBuildMetadata();
// Preserve both attribution scopes when the static folder is distributed alone.
const notices = await Promise.all(
  ["LICENSES/MIT.txt", "LICENSE"].map((name) => fs.readFile(path.join(projectRoot, name), "utf8"))
);
await fs.writeFile(
  path.join(buildDir, "static", "LICENSE.txt"),
  "Upstream: seo-rii/codex-webui (MIT)\n\n" + notices[0] +
    "\nOriginal Codex Orbit contributions (0BSD)\n\n" + notices[1]
);
