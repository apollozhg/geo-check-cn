#!/usr/bin/env node
import { runCli } from '../src/cli.js';

runCli(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err) => {
    process.stderr.write(`运行出错：${err?.message || String(err)}\n`);
    process.exitCode = 1;
  });
