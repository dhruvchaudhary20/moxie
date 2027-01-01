import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
await mkdir("artifacts/expression-evaluation", { recursive: true });
const source =
  "https://datasets-server.huggingface.co/rows?dataset=abhilash88%2Ffer2013-enhanced&config=default&split=test";
const wanted = ["angry", "sad", "neutral", "happy"];
const counts = Object.fromEntries(wanted.map((label) => [label, 0]));
const samples = [];
for (
  let offset = 0;
  offset < 3000 && wanted.some((label) => counts[label] < 25);
  offset += 100
) {
  const response = await fetch(`${source}&offset=${offset}&length=100`);
  if (!response.ok) throw new Error(`Dataset response: ${response.status}`);
  const page = await response.json();
  for (const { row, row_idx } of page.rows) {
    const label = row.emotion_name;
    if (!wanted.includes(label) || counts[label] >= 25) continue;
    const pixels = Array.isArray(row.image)
      ? row.image.flat()
      : row.pixels.split(" ").map(Number);
    if (pixels.length !== 2304) throw new Error("Invalid face crop");
    samples.push({ id: row.sample_id, row: row_idx, label, pixels });
    counts[label]++;
  }
}
if (wanted.some((label) => counts[label] !== 25))
  throw new Error("Not enough evaluation examples");
await writeFile(
  "artifacts/expression-evaluation/samples.json",
  JSON.stringify({
    source,
    selection:
      "First 25 test rows of each target class, without filtering for correctness.",
    counts,
    samples,
  }),
);
const commit = "520a051c64cd191521e5934655314e769a319684";
const base = `https://raw.githubusercontent.com/sb-ai-lab/EmotiEffLib/${commit}/`;
const name = "enet_b0_8_best_vgaf.onnx";
const url = `${base}models/affectnet_emotions/onnx/${name}`;
const response = await fetch(url);
if (!response.ok) throw new Error(`Model response: ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
await writeFile(`artifacts/expression-evaluation/${name}`, bytes);
await writeFile(
  "artifacts/expression-evaluation/model-source.json",
  JSON.stringify(
    { url, commit, sha256: createHash("sha256").update(bytes).digest("hex") },
    null,
    2,
  ),
);
await writeFile(
  "artifacts/expression-evaluation/LICENSE-EmotiEffLib",
  await (await fetch(base + "LICENSE")).text(),
);
console.log(
  JSON.stringify({ samples: samples.length, counts, modelBytes: bytes.length }),
);
