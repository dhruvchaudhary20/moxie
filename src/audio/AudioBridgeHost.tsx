import React, { useEffect, useRef } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import { soundEngine, type AudioCommand } from "./soundEngine";

// Pure offline Web Audio synthesizer running inside an invisible local WebView
// so white/pink/brown/green/black/blue noises and built-in instrumental mood
// playlists play natively on Android and iOS without any external server calls.
const AUDIO_BRIDGE_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body>
<script>
(function () {
  var ctx = null;
  var noiseSrc = null, noiseFilter = null, noiseGain = null;
  var musicGain = null, musicTimer = null, chordStep = 0;
  var noiseVol = 0.35, musicVol = 0.45;

  function ensureCtx() {
    if (!ctx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") {
      try { ctx.resume(); } catch (e) {}
    }
    return ctx;
  }

  function stopNoise() {
    try { if (noiseSrc) noiseSrc.stop(); } catch (e) {}
    try { if (noiseSrc) noiseSrc.disconnect(); } catch (e) {}
    try { if (noiseFilter) noiseFilter.disconnect(); } catch (e) {}
    try { if (noiseGain) noiseGain.disconnect(); } catch (e) {}
    noiseSrc = null; noiseFilter = null; noiseGain = null;
  }

  function startNoise(id, volume) {
    var c = ensureCtx();
    if (!c) return;
    stopNoise();
    noiseVol = typeof volume === "number" ? volume : noiseVol;
    var length = c.sampleRate * 3;
    var buffer = c.createBuffer(1, length, c.sampleRate);
    var data = buffer.getChannelData(0);

    if (id === "white") {
      for (var i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.28;
    } else if (id === "pink") {
      var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (var i = 0; i < length; i++) {
        var w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.065;
        b6 = w * 0.115926;
      }
    } else if (id === "brown" || id === "black") {
      var lastOut = 0;
      var coeff = id === "black" ? 0.012 : 0.025;
      for (var i = 0; i < length; i++) {
        var w = Math.random() * 2 - 1;
        data[i] = (lastOut + coeff * w) / (1 + coeff);
        lastOut = data[i];
        data[i] *= id === "black" ? 2.4 : 3.2;
      }
    } else if (id === "green") {
      for (var i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * 0.65;
    } else if (id === "blue") {
      var prev = 0;
      for (var i = 0; i < length; i++) {
        var w = Math.random() * 2 - 1;
        data[i] = (w - prev) * 0.18;
        prev = w;
      }
    }

    var src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    var filter = c.createBiquadFilter();
    if (id === "green") { filter.type = "bandpass"; filter.frequency.value = 500; filter.Q.value = 0.7; }
    else if (id === "black") { filter.type = "lowpass"; filter.frequency.value = 110; filter.Q.value = 0.6; }
    else if (id === "blue") { filter.type = "lowpass"; filter.frequency.value = 3400; filter.Q.value = 0.5; }
    else if (id === "white") { filter.type = "lowpass"; filter.frequency.value = 5200; filter.Q.value = 0.4; }
    else { filter.type = "lowpass"; filter.frequency.value = id === "brown" ? 650 : 2800; filter.Q.value = 0.5; }

    var gain = c.createGain();
    gain.gain.value = 0.0001;
    gain.gain.setTargetAtTime(Math.max(0.01, noiseVol), c.currentTime, 0.18);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start();

    noiseSrc = src; noiseFilter = filter; noiseGain = gain;
  }

  function stopTrack() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    try { if (musicGain) musicGain.disconnect(); } catch (e) {}
    musicGain = null;
  }

  function startTrack(track, volume) {
    var c = ensureCtx();
    if (!c) return;
    stopTrack();
    musicVol = typeof volume === "number" ? volume : musicVol;
    chordStep = 0;

    var master = c.createGain();
    master.gain.value = Math.max(0.0001, musicVol * 0.34);
    master.connect(c.destination);
    musicGain = master;

    var progressions = [
      [1, 1.25, 1.5],
      [0.89, 1.12, 1.33],
      [0.75, 0.94, 1.12],
      [0.89, 1.19, 1.49]
    ];

    function playChord() {
      if (!ctx || !musicGain) return;
      var now = ctx.currentTime;
      var chord = progressions[chordStep % progressions.length];
      chordStep++;
      var style = track.style || "soft";
      var dur = style === "ambient" ? 3.8 : style === "soft" ? 2.8 : style === "warm" ? 2.0 : 1.4;
      for (var idx = 0; idx < chord.length; idx++) {
        var osc = ctx.createOscillator();
        var env = ctx.createGain();
        osc.type = style === "bright" && idx === 2 ? "triangle" : style === "warm" ? "triangle" : "sine";
        osc.frequency.value = (track.rootHz || 220) * chord[idx];
        var peak = idx === 0 ? 0.28 : 0.16;
        env.gain.value = 0.0001;
        env.gain.setTargetAtTime(peak, now, style === "ambient" ? 0.45 : 0.09);
        env.gain.setTargetAtTime(0.0001, now + dur * 0.48, dur * 0.3);
        osc.connect(env);
        env.connect(musicGain);
        osc.start(now);
        osc.stop(now + dur + 0.6);
      }
    }

    var bpm = Math.max(46, track.bpm || 64);
    var mult = track.style === "ambient" ? 3 : track.style === "soft" ? 2.5 : 2;
    var beatMs = Math.max(1400, Math.min(4000, Math.round((60000 / bpm) * mult)));
    playChord();
    musicTimer = setInterval(playChord, beatMs);
  }

  window.__moxieAudio = function (cmd) {
    if (!cmd) return;
    if (cmd.type === "startNoise") startNoise(cmd.id, cmd.volume);
    else if (cmd.type === "setNoiseVolume") {
      noiseVol = cmd.volume;
      if (ctx && noiseGain) noiseGain.gain.setTargetAtTime(Math.max(0.0001, cmd.volume), ctx.currentTime, 0.08);
    }
    else if (cmd.type === "stopNoise") stopNoise();
    else if (cmd.type === "startTrack") startTrack(cmd.track, cmd.volume);
    else if (cmd.type === "setMusicVolume") {
      musicVol = cmd.volume;
      if (ctx && musicGain) musicGain.gain.setTargetAtTime(Math.max(0.0001, cmd.volume * 0.34), ctx.currentTime, 0.08);
    }
    else if (cmd.type === "stopTrack") stopTrack();
  };

  if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
    window.ReactNativeWebView.postMessage("ready");
  }
})();
</script>
</body>
</html>`;

export function AudioBridgeHost() {
  const webRef = useRef<WebView<object>>(null);
  const readyRef = useRef(false);
  const queueRef = useRef<AudioCommand[]>([]);

  useEffect(() => {
    const dispatch = (cmd: AudioCommand) => {
      if (!readyRef.current || !webRef.current) {
        if (queueRef.current.length > 16) queueRef.current.shift();
        queueRef.current.push(cmd);
        return;
      }
      webRef.current.injectJavaScript(
        `window.__moxieAudio(${JSON.stringify(cmd)}); true;`,
      );
    };
    soundEngine.attachNativeBridge(dispatch);
    return () => {
      soundEngine.detachNativeBridge();
    };
  }, []);

  const flush = () => {
    readyRef.current = true;
    const pending = queueRef.current.splice(0, queueRef.current.length);
    for (const cmd of pending) {
      webRef.current?.injectJavaScript(
        `window.__moxieAudio(${JSON.stringify(cmd)}); true;`,
      );
    }
  };

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: "absolute",
        width: 2,
        height: 2,
        top: -20,
        left: -20,
        opacity: 0.01,
        overflow: "hidden",
      }}
    >
      <WebView<object>
        ref={webRef}
        originWhitelist={["about:*"]}
        source={{ html: AUDIO_BRIDGE_HTML, baseUrl: "about:blank" }}
        javaScriptEnabled
        domStorageEnabled={false}
        scrollEnabled={false}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        mixedContentMode="never"
        onShouldStartLoadWithRequest={(request) =>
          request.url === "about:blank"
        }
        onLoadEnd={flush}
        onMessage={(e) => {
          if (e.nativeEvent.data === "ready") flush();
        }}
      />
    </View>
  );
}
