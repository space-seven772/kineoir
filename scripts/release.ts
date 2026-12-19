import { readdir, rm } from "node:fs/promises";

import { $ } from "bun";

import { name } from "../package.json";
import dayjs from "dayjs";

const ISOString = dayjs().toISOString().replace(/[:.]/g, "-");
const shortHash = (await $`git rev-parse --short HEAD`.text()).trim();

const pureFilename = name.replaceAll("@", "").replaceAll("/", "-");
const filename = `${pureFilename}-deploy-${ISOString}-${shortHash}.tar.gz`;

// REVISION lets ./cluster.sh tag images with the commit on a server, where there is no .git
await $`mkdir -p release && git archive --format=tar.gz --add-virtual-file=REVISION:${shortHash} HEAD -o release/${filename} && ls -lh release/${filename}`;

// 新包生成成功后再清理旧包，避免打包失败时一个都不剩
const prefix = `${pureFilename}-deploy-`;
for (const file of await readdir("release")) {
  if (
    file !== filename &&
    file.startsWith(prefix) &&
    file.endsWith(".tar.gz")
  ) {
    await rm(`release/${file}`);
    console.log(`removed release/${file}`);
  }
}
