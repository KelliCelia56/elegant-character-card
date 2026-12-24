#!/usr/bin/env node

import { Command } from "commander";

import { VERSION } from "../constants/version.js";
import { registerCommands } from "./registry.js";

async function main(): Promise<void> {
  const program = new Command();

  program
    .name("elegant-character-card")
    .description("SillyTavern 角色卡与世界书命令行工具")
    .version(VERSION);

  registerCommands(program);

  if (process.argv.length <= 2) {
    console.log("✨ Elegant Character Card CLI");
    program.outputHelp();
    return;
  }

  await program.parseAsync(process.argv);
}

process.on("SIGINT", () => {
  console.error("⚠️  操作已取消");
  process.exit(130);
});

main().catch((error: unknown) => {
  if (error instanceof Error) {
    console.error(`❌ ${error.message}`);
  } else {
    console.error("❌ 未知错误");
  }
  process.exit(1);
});
