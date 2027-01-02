// Speech to text for Ask Sarthi: TinyASR by Telegram with its English model, about 37 MB. This site serves the files itself,
// so nobody's browser asks another company for them. They stay out of git; only missing ones are downloaded.
// For a newer version, change the commit, folder and checksums in speech-files.json.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

const { commit, folder, files } = JSON.parse(
  readFileSync(new URL("../src/features/assistant/speech-files.json", import.meta.url), "utf8"),
);
const all = new URL("../public/speech/", import.meta.url);
const to = new URL(`${folder}/`, all);
const checksum = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function download(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(`https://raw.githubusercontent.com/dkaraush/tinyasr/${commit}/${path}`);
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
      return Buffer.from(await answer.arrayBuffer());
    } catch (problem) {
      if (attempt === 5) throw new Error(`${path} could not be downloaded: ${problem.cause?.message ?? problem.message}`);
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

try {
  mkdirSync(to, { recursive: true });
  for (const old of readdirSync(all)) if (old !== folder) rmSync(new URL(old, all), { recursive: true });
  for (const [path, expected] of Object.entries(files)) {
    const file = new URL(path === "LICENSE" ? "LICENSE.txt" : basename(path), to);
    if (existsSync(file) && checksum(readFileSync(file)) === expected) continue;
    console.log(`Speech to text: downloading ${path}`);
    const bytes = await download(path);
    if (checksum(bytes) !== expected) throw new Error(`${path} is not the expected file`);
    writeFileSync(file, bytes);
  }
} catch (problem) {
  console.error(`Speech to text: ${problem.message}`);
  // without them only the microphone of Ask Sarthi does not work, so development goes on. A release needs them
  if (!process.argv.includes("--optional")) process.exitCode = 1;
}
