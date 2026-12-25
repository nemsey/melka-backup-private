import ZAI from "z-ai-web-dev-sdk";
import { readFileSync } from "fs";
const file = process.argv[2];
const q = process.argv[3] ?? "این صفحه را شرح بده";
const zai = await ZAI.create();
const b64 = readFileSync(file).toString("base64");
const r = await zai.chat.completions.create({
  messages: [
    { role: "user", content: [{ type: "text", text: q }, { type: "image_url", image_url: { url: `data:image/png;base64,${b64}` } }] },
  ],
});
console.log(r.choices[0]?.message?.content ?? "(no content)");
