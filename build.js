import { execSync } from "node:child_process";
import esbuild from "esbuild";

function getVersion() {
  const packageVersion = String(process.env.npm_package_version || "0.0.0").trim();

  try {
    const explicitVersion = String(process.env.VERSION || "").trim();
    if (explicitVersion) {
      return explicitVersion.replace(/^v/, "");
    }

    const eventName = process.env.GITHUB_EVENT_NAME || "";
    const refName = process.env.GITHUB_REF_NAME || "";

    if (eventName === "release" && refName) {
      return refName.replace(/^v/, "");
    }

    const commit = execSync("git rev-parse --short HEAD")
      .toString()
      .trim();

    return `${packageVersion}-dev.${commit}`;
  } catch (err) {
    console.warn("[build] Failed to determine git version:", err);
    return `${packageVersion}-dev`;
  }
}

const version = getVersion();

console.log(`[build] Building UniFi Device Card version: ${version}`);

const { metafile } = await esbuild.build({
  metafile: true,
  entryPoints: ["src/unifi-device-card.js"],
  bundle: true,
  format: "esm",
  target: "es2020",
  outfile: "dist/unifi-device-card.js",
  define: {
    __VERSION__: JSON.stringify(version),
  },
  banner: {
    js: `/* UniFi Device Card ${version} */`,
  },
});

// HACS and both release workflows distribute only this file.
const outputs = Object.values(metafile.outputs);
if (outputs.length !== 1 || outputs[0].imports.length) {
  throw new Error("The card must build as one self-contained JavaScript file.");
}
