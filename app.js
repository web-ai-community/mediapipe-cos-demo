// SPDX-FileCopyrightText: 2026 Thomas Steiner
// SPDX-License-Identifier: Apache-2.0

// The nightly build is the first one on npm with Cross-Origin Storage support
// for models (`modelAssetSha256` plus `crossOriginStorage`). The `latest`
// release (1.4.0) only supports it for the Wasm binary.
const VERSION = '1.4.1-rc.20261215';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/float32/1/efficientnet_lite0.tflite';
const MODEL_SHA256 =
  '6c7ab0a6e5dcbf38a8c33b960996a55a3b4300b36a018c4545801de3a3c8bde0';

const ORIGINS = [
  'https://tomayac.github.io/mediapipe-cos-demo/',
  'https://web-ai-community.github.io/mediapipe-cos-demo/',
];

const status = document.querySelector('#status');
// Link to whichever of the two deployments this page is not.
document.querySelector('#mirror').href =
  ORIGINS.find((url) => !url.startsWith(location.origin)) ?? ORIGINS[0];
document
  .querySelector('#reload')
  .addEventListener('click', () => location.reload());

const row = (label, value, className = '') => {
  const tr = document.createElement('tr');
  const th = document.createElement('th');
  const td = document.createElement('td');
  th.textContent = label;
  td.textContent = value;
  if (className) td.className = className;
  tr.append(th, td);
  status.append(tr);
  return td;
};

// A resource that came from Cross-Origin Storage leaves no resource timing
// entry for its URL, so the absence of one means a COS hit.
const source = (pattern) => {
  const entry = performance
    .getEntriesByType('resource')
    .find((e) => pattern.test(e.name));
  if (!entry) return ['Cross-Origin Storage', 'hit'];
  const size = entry.transferSize
    ? ` (${(entry.transferSize / 1e6).toFixed(2)} MB transferred)`
    : '';
  return [`network${size}`, 'miss'];
};

row('MediaPipe', `@mediapipe/tasks-vision@${VERSION}`);
row(
  'navigator.crossOriginStorage',
  'crossOriginStorage' in navigator ? 'available' : 'not available',
  'crossOriginStorage' in navigator ? 'hit' : 'miss',
);
const progress = row('Status', 'Loading…');

try {
  performance.setResourceTimingBufferSize(1000);
  const { FilesetResolver, ImageClassifier } = await import(
    `${CDN}/vision_bundle.mjs`
  );

  const t0 = performance.now();
  const fileset = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  fileset.crossOriginStorage = '*';
  const classifier = await ImageClassifier.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: MODEL_URL,
      modelAssetSha256: MODEL_SHA256,
      crossOriginStorage: '*',
    },
    maxResults: 3,
  });
  const loadMs = performance.now() - t0;

  const image = document.querySelector('#image');
  await image.decode();
  const { classifications } = classifier.classify(image);

  progress.textContent = 'Done';
  row('Load time', `${Math.round(loadMs)} ms (Wasm + model)`);
  row('Wasm binary', ...source(/\.wasm$/));
  row('Model', ...source(/\.tflite$/));
  row(
    'Result',
    classifications[0].categories
      .map((c) => `${c.categoryName} (${(c.score * 100).toFixed(1)} %)`)
      .join(', '),
  );
  classifier.close();
} catch (err) {
  progress.textContent = `Error: ${err.message}`;
  progress.className = 'miss';
  console.error(err);
}
