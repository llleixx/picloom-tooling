#!/usr/bin/env bun
import { buildPlugin, checkPlugin } from "./build";

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === "build") {
  await buildPlugin();
} else if (args.length === 1 && args[0] === "check") {
  await checkPlugin();
} else {
  throw Error("Usage: picloom-plugin build | picloom-plugin check");
}
