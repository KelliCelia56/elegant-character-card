import { gif, uri } from "./inlineImages.js";

export const regexScript = {
  id: "aebf48a0-4573-40f0-bca4-f1fb2a05ceec",
  scriptName: "状态栏/日:夜?",
  findRegex: String.raw`/<状态>([\s\S]*?)<\/状态>/gim`,
  replaceString: `<div title="{{user}}">$1\\path\r\n<img src="${uri("gif", gif)}">\n</div>\n`,
  trimStrings: ["\\n", "  "],
  placement: [2, 1, 5],
  disabled: true,
  markdownOnly: true,
  promptOnly: true,
  runOnEdit: false,
  substituteRegex: 2,
  minDepth: 0,
  maxDepth: null,
  plugin: { options: [false, "保留", null], extra: { source: "{{char}}" } },
};

export const scripts = [
  regexScript,
  { ...regexScript, id: "b", scriptName: "其他", disabled: false, replaceString: "" },
  { ...regexScript, id: "c", placement: [6, 42, 3], substituteRegex: 9 },
];

export function regexCard(list: unknown = scripts) {
  return {
    spec: "chara_card_v3",
    spec_version: "3.0",
    data: {
      name: "Mira", description: "", personality: "", scenario: "", creator: "", character_version: "",
      mes_example: "", system_prompt: "", post_history_instructions: "", message: ["你好"],
      extensions: { regex_scripts: list },
    },
  };
}
