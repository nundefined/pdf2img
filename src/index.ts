#!/usr/bin/env node

import { run } from "./cli.js";

const exitCode = await run(process.argv);
if (exitCode !== 0) {
  process.exit(exitCode);
}
