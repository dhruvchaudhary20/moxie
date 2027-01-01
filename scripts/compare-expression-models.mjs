import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { transformSync } from "esbuild";
const folder = "artifacts/expression-evaluation";
const modelName = process.argv[2] ?? "enet_b0_8_best_vgaf";
const imageSize = modelName.includes("_b2_") ? 260 : 224;
const dataset = JSON.parse(await readFile(`${folder}/samples.json`, "utf8"));
const ortModule = await readFile(
  "node_modules/onnxruntime-web/dist/ort.wasm.bundle.min.mjs",
  "utf8",
);
const ortCode = transformSync(ortModule, {
  format: "iife",
  globalName: "ort",
  target: "es2020",
  logLevel: "silent",
}).code;
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  await page.addScriptTag({
    content: await readFile("vendor/face-api.min.js", "utf8"),
  });
  await page.addScriptTag({ content: ortCode });
  const manifest = JSON.parse(
    await readFile(
      "vendor/face_expression_model-weights_manifest.json",
      "utf8",
    ),
  );
  const files = [];
  for (const group of manifest)
    for (const file of group.paths)
      files.push(await readFile("vendor/" + file));
  const buffers = {
    baseline: Buffer.concat(files).toString("base64"),
    specs: manifest.flatMap((group) => group.weights),
    wasm: (
      await readFile(
        "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
      )
    ).toString("base64"),
    model: (await readFile(`${folder}/${modelName}.onnx`)).toString("base64"),
  };
  await page.evaluate(async (data) => {
    const bytes = (input) =>
      Uint8Array.from(atob(input), (char) => char.charCodeAt(0));
    await faceapi.tf.setBackend("cpu");
    faceapi.nets.faceExpressionNet.loadFromWeightMap(
      faceapi.tf.io.decodeWeights(bytes(data.baseline).buffer, data.specs),
    );
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmBinary = bytes(data.wasm);
    window.candidate = await ort.InferenceSession.create(bytes(data.model), {
      executionProviders: ["wasm"],
    });
  }, buffers);
  console.log(
    "Both classifiers loaded. Evaluating the same 100 cropped faces.",
  );
  const records = [];
  for (const sample of dataset.samples) {
    const output = await page.evaluate(
      async ({ sample, imageSize, modelName }) => {
        const canvas = document.createElement("canvas");
        canvas.width = 48;
        canvas.height = 48;
        const context = canvas.getContext("2d");
        const image = context.createImageData(48, 48);
        sample.pixels.forEach((pixel, index) => {
          for (let channel = 0; channel < 3; channel++)
            image.data[4 * index + channel] = pixel;
          image.data[4 * index + 3] = 255;
        });
        context.putImageData(image, 0, 0);
        const before = performance.now();
        const baseline =
          await faceapi.nets.faceExpressionNet.predictExpressions(canvas);
        const baselineMs = performance.now() - before;
        const scaled = document.createElement("canvas");
        scaled.width = imageSize;
        scaled.height = imageSize;
        const scaledContext = scaled.getContext("2d");
        scaledContext.drawImage(canvas, 0, 0, imageSize, imageSize);
        const pixels = scaledContext.getImageData(
          0,
          0,
          imageSize,
          imageSize,
        ).data;
        const input = new Float32Array(3 * imageSize * imageSize);
        const mean = [0.485, 0.456, 0.406],
          std = [0.229, 0.224, 0.225];
        for (let i = 0; i < imageSize * imageSize; i++)
          for (let c = 0; c < 3; c++)
            input[c * imageSize * imageSize + i] =
              (pixels[4 * i + c] / 255 - mean[c]) / std[c];
        const start = performance.now();
        const result = await window.candidate.run({
          input: new ort.Tensor("float32", input, [1, 3, imageSize, imageSize]),
        });
        const logits = Array.from(Object.values(result)[0].data);
        const max = Math.max(...logits);
        const exp = logits.map((x) => Math.exp(x - max));
        const sum = exp.reduce((a, b) => a + b, 0);
        const labels = modelName.endsWith("_7")
          ? [
              "angry",
              "disgusted",
              "fearful",
              "happy",
              "neutral",
              "sad",
              "surprised",
            ]
          : [
              "angry",
              "contempt",
              "disgusted",
              "fearful",
              "happy",
              "neutral",
              "sad",
              "surprised",
            ];
        const candidate = Object.fromEntries(
          labels.map((label, i) => [label, exp[i] / sum]),
        );
        const top = (scores) =>
          Object.keys(scores).sort((a, b) => scores[b] - scores[a])[0];
        return {
          baseline: top(baseline),
          candidate: top(candidate),
          baselineScores: { ...baseline },
          candidateScores: candidate,
          baselineMs,
          candidateMs: performance.now() - start,
        };
      },
      { sample, imageSize, modelName },
    );
    records.push({ id: sample.id, label: sample.label, ...output });
    if (records.length % 25 === 0)
      console.log(`Evaluated ${records.length}/100`);
  }
  const summary = {};
  for (const label of Object.keys(dataset.counts)) {
    const group = records.filter((row) => row.label === label);
    summary[label] = {
      total: group.length,
      baselineCorrect: group.filter((row) => row.baseline === label).length,
      candidateCorrect: group.filter((row) => row.candidate === label).length,
    };
  }
  const report = {
    modelName,
    selection: dataset.selection,
    source: dataset.source,
    summary,
    records,
    limitations:
      "Small deterministic sanity check on 48x48 public cropped faces, not a representative phone-camera benchmark. Candidate may have seen overlapping source images during training; overlap not audited.",
  };
  await writeFile(
    `${folder}/comparison-${modelName}.json`,
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await browser.close();
}
