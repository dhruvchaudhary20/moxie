/* Runs inside the isolated WebView (or a sandboxed iframe for browser preview). */
let ready = false;
let busy = false;
let expressionSession;
const assetBuffers = {};
const assetOffsets = {};
function send(message) {
  const payload = JSON.stringify({ channel: "moxie-detector", ...message });
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(payload);
  else window.parent.postMessage(payload, "*");
}
async function boot() {
  try {
    // CPU also works in tiny/offscreen WebViews, without a GPU context.
    await faceapi.tf.setBackend("cpu");
    const nets = {
      tiny_face_detector: faceapi.nets.tinyFaceDetector,
    };
    for (const [key, net] of Object.entries(nets)) {
      const model = MODEL_DATA[key];
      const binary = Uint8Array.from(atob(model.base64), (c) =>
        c.charCodeAt(0),
      );
      const weights = faceapi.tf.io.decodeWeights(binary.buffer, model.weights);
      net.loadFromWeightMap(weights);
    }
    send({
      type: "progress",
      message: "Loading on-device expression model…",
    });
    send({ type: "asset-request", name: "wasm", offset: 0 });
  } catch (error) {
    send({
      type: "error",
      code: "model",
      message: "The expression reader could not start.",
    });
  }
}
window.receiveAssetChunk = async function (chunk) {
  try {
    const { name, total, offset, data } = chunk;
    if (
      !["wasm", "emotion"].includes(name) ||
      offset !== (assetOffsets[name] ?? 0)
    )
      throw new Error("Invalid asset sequence");
    if (!assetBuffers[name]) assetBuffers[name] = new Uint8Array(total);
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
    if (!bytes.length || offset + bytes.length > total)
      throw new Error("Invalid asset chunk");
    assetBuffers[name].set(bytes, offset);
    assetOffsets[name] = offset + bytes.length;
    if (assetOffsets[name] < total) {
      if (Math.floor(offset / (192 * 1024)) % 10 === 0)
        send({
          type: "progress",
          message: `Loading on-device ${name === "wasm" ? "runtime" : "expression model"}… ${Math.round((assetOffsets[name] / total) * 100)}%`,
        });
      send({ type: "asset-request", name, offset: assetOffsets[name] });
    } else if (name === "wasm") {
      send({
        type: "progress",
        message: "Loading on-device expression model…",
      });
      send({ type: "asset-request", name: "emotion", offset: 0 });
    } else {
      send({
        type: "progress",
        message: "Starting on-device expression reader…",
      });
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmBinary = assetBuffers.wasm;
      expressionSession = await ort.InferenceSession.create(
        assetBuffers.emotion,
        { executionProviders: ["wasm"], graphOptimizationLevel: "all" },
      );
      delete assetBuffers.emotion;
      delete assetBuffers.wasm;
      ready = true;
      send({ type: "ready" });
    }
  } catch (error) {
    send({
      type: "error",
      code: "model",
      message:
        "The on-device expression model could not start. Reopen the camera to retry, or choose your mood.",
    });
  }
};
const EXPRESSION_LABELS = [
  "angry",
  "disgusted",
  "fearful",
  "happy",
  "neutral",
  "sad",
  "surprised",
];
function topLabel(scores) {
  return EXPRESSION_LABELS.reduce((best, label) =>
    scores[label] > scores[best] ? label : best,
  );
}
function extractPaddedCrop(img, box) {
  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  const pad = Math.round(Math.min(box.width, box.height) * 0.08);
  const x = Math.max(0, Math.floor(box.x - pad));
  const y = Math.max(0, Math.floor(box.y - pad));
  const right = Math.min(imgW, Math.ceil(box.x + box.width + pad));
  const bottom = Math.min(imgH, Math.ceil(box.y + box.height + pad));
  const w = Math.max(1, right - x);
  const h = Math.max(1, bottom - y);
  const crop = document.createElement("canvas");
  crop.width = w;
  crop.height = h;
  const ctx = crop.getContext("2d");
  ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
  return crop;
}
async function classifyFace(canvas) {
  const size = 260;
  const resized = document.createElement("canvas");
  resized.width = size;
  resized.height = size;
  const context = resized.getContext("2d");
  context.drawImage(canvas, 0, 0, size, size);
  const pixels = context.getImageData(0, 0, size, size).data;
  const input = new Float32Array(3 * size * size);
  const mean = [0.485, 0.456, 0.406],
    std = [0.229, 0.224, 0.225];
  for (let i = 0; i < size * size; i++)
    for (let c = 0; c < 3; c++)
      input[c * size * size + i] = (pixels[4 * i + c] / 255 - mean[c]) / std[c];
  const tensor = new ort.Tensor("float32", input, [1, 3, size, size]);
  const result = await expressionSession.run({
    [expressionSession.inputNames[0]]: tensor,
  });
  const logits = Array.from(result[expressionSession.outputNames[0]].data);
  const max = Math.max(...logits),
    exps = logits.map((value) => Math.exp(value - max)),
    sum = exps.reduce((a, b) => a + b, 0);
  tensor.dispose();
  Object.values(result).forEach((value) => value.dispose());
  resized.width = 0;
  resized.height = 0;
  return Object.fromEntries(
    EXPRESSION_LABELS.map((label, i) => [label, exps[i] / sum]),
  );
}
window.analyzePhoto = async function (request) {
  if (!ready || busy) return;
  busy = true;
  const img = new Image();
  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = request.data;
    });
    let results = await faceapi.detectAllFaces(
      img,
      new faceapi.TinyFaceDetectorOptions({
        inputSize: 416,
        scoreThreshold: 0.5,
      }),
    );
    if (!results.length) {
      results = await faceapi.detectAllFaces(
        img,
        new faceapi.TinyFaceDetectorOptions({
          inputSize: 608,
          scoreThreshold: 0.5,
        }),
      );
    }
    if (results.length === 0)
      send({
        type: "error",
        id: request.id,
        code: "no-face",
        message:
          "No clear face found. Try facing the light and keeping your face inside the frame.",
      });
    else if (results.length > 1)
      send({
        type: "error",
        id: request.id,
        code: "many-faces",
        message:
          "More than one face found. Please take a selfie with just you in the frame.",
      });
    else if (Math.min(results[0].box.width, results[0].box.height) < 80)
      send({
        type: "error",
        id: request.id,
        code: "small-face",
        message:
          "Your face is too small in the photo to read an expression. Move a little closer, or choose your mood below.",
      });
    else {
      // Run two slightly different crops on-device to verify top-expression agreement.
      const crops = await faceapi.extractFaces(img, [results[0]]);
      const paddedCrop = extractPaddedCrop(img, results[0].box);
      let firstScores, secondScores;
      try {
        firstScores = await classifyFace(crops[0]);
        secondScores = await classifyFace(paddedCrop);
      } finally {
        crops.forEach((canvas) => {
          canvas.width = 0;
          canvas.height = 0;
        });
        paddedCrop.width = 0;
        paddedCrop.height = 0;
      }
      const consistent = topLabel(firstScores) === topLabel(secondScores);
      const scores = Object.fromEntries(
        EXPRESSION_LABELS.map((label) => [
          label,
          (firstScores[label] + secondScores[label]) / 2,
        ]),
      );
      send({
        type: "result",
        id: request.id,
        scores,
        consistent,
        model: "EmotiEffNet-B2",
      });
    }
  } catch (error) {
    send({
      type: "error",
      id: request.id,
      code: "analysis",
      message:
        "This photo could not be read. Try another selfie, or choose your mood.",
    });
  } finally {
    img.onload = null;
    img.onerror = null;
    img.src = "";
    busy = false;
  }
};
window.addEventListener("message", (event) => {
  if (event.source !== window.parent) return;
  try {
    const data = JSON.parse(event.data);
    if (data.type === "analyze") window.analyzePhoto(data);
    if (data.type === "asset-chunk") window.receiveAssetChunk(data);
  } catch {}
});
boot();
