import type { PeopleBinData, PersonRecord, SelfieMatchResult } from '../types';

/**
 * Parses `people.bin` produced by the laptop indexer.
 * Supported binary layout (JSON header + packed Float32 embeddings):
 *   [4 bytes uint32 LE headerLength][UTF-8 JSON header][Float32 vectors...]
 * Header format:
 *   { "model": "insightface-buffalo_l" | "local-grid-v1", "dimension": 512, "people": [{ "id": "...", "name": "..." }] }
 * Also detects raw float32 streams when no JSON header is present.
 */
export function parsePeopleBin(buffer: ArrayBuffer): PeopleBinData {
  if (buffer.byteLength < 8) {
    return { format: 'unknown', dimension: 0, entries: [], byteLength: buffer.byteLength };
  }

  const view = new DataView(buffer);
  const headerLength = view.getUint32(0, true);

  if (headerLength > 0 && headerLength < 512_000 && 4 + headerLength <= buffer.byteLength) {
    try {
      const headerBytes = new Uint8Array(buffer, 4, headerLength);
      const headerText = new TextDecoder('utf-8', { fatal: true }).decode(headerBytes);
      const header = JSON.parse(headerText) as {
        model?: string;
        dimension?: number;
        people?: Array<{ id: string; name?: string }>;
      };

      if (header.dimension && Array.isArray(header.people) && header.people.length > 0) {
        const floatOffset = 4 + headerLength;
        const floats = new Float32Array(
          buffer.slice(floatOffset, floatOffset + header.people.length * header.dimension * 4)
        );
        const entries = header.people.map((person, idx) => ({
          personId: person.id,
          name: person.name || person.id,
          vector: floats.slice(idx * header.dimension!, (idx + 1) * header.dimension!),
        }));
        return {
          format: 'json-header',
          dimension: header.dimension,
          modelName: header.model,
          entries,
          byteLength: buffer.byteLength,
        };
      }
    } catch {
      // Fall through to raw check
    }
  }

  const rawFloatCount = Math.floor(buffer.byteLength / 4);
  if (rawFloatCount >= 512 && rawFloatCount % 512 === 0) {
    const dim = 512;
    const count = rawFloatCount / dim;
    const floats = new Float32Array(buffer);
    const entries = Array.from({ length: count }, (_, idx) => ({
      personId: `person_${String(idx + 1).padStart(3, '0')}`,
      name: `Person ${idx + 1}`,
      vector: floats.slice(idx * dim, (idx + 1) * dim),
    }));
    return {
      format: 'raw-float32',
      dimension: dim,
      modelName: 'external-512d',
      entries,
      byteLength: buffer.byteLength,
    };
  }

  return { format: 'unknown', dimension: 0, entries: [], byteLength: buffer.byteLength };
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Extracts a normalized 128-dim local appearance descriptor strictly on-device
 * using an HTMLCanvasElement. Used only when `people.bin` carries matching
 * `local-grid-v1` (128-dim) vectors. The selfie never leaves the device.
 */
export function extractLocalDescriptor(imageEl: HTMLImageElement | HTMLVideoElement): Float32Array {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return new Float32Array(128);

  const srcW = imageEl instanceof HTMLVideoElement ? imageEl.videoWidth : imageEl.naturalWidth;
  const srcH = imageEl instanceof HTMLVideoElement ? imageEl.videoHeight : imageEl.naturalHeight;
  if (!srcW || !srcH || srcW < 16 || srcH < 16) {
    throw new Error('Camera frame was not ready yet. Please hold still for a second and try again.');
  }

  const side = Math.max(16, Math.min(srcW, srcH) * 0.65);
  const sx = Math.max(0, Math.min(srcW - side, (srcW - side) / 2));
  const sy = Math.max(0, Math.min(srcH - side, (srcH - side) / 2.2));

  ctx.drawImage(imageEl, sx, sy, side, side, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size).data;

  // Pool 16x16 into 8x8 luminance + gradient magnitude = 128 dims
  const out = new Float32Array(128);
  let mean = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      let lum = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const i = ((y * 2 + dy) * size + (x * 2 + dx)) * 4;
          lum += 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
        }
      }
      lum /= 4;
      out[y * 8 + x] = lum;
      mean += lum;
    }
  }
  mean /= 64;
  for (let i = 0; i < 64; i++) {
    out[i] -= mean;
  }
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const idx = y * 8 + x;
      const gx = x < 7 ? out[idx + 1] - out[idx] : 0;
      const gy = y < 7 ? out[idx + 8] - out[idx] : 0;
      out[64 + idx] = Math.hypot(gx, gy);
    }
  }

  // L2 normalize
  let norm = 0;
  for (let i = 0; i < out.length; i++) norm += out[i] * out[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < out.length; i++) out[i] /= norm;

  // Wipe canvas immediately so selfie pixels aren't retained
  ctx.clearRect(0, 0, size, size);
  return out;
}

export function matchSelfieOnDevice(
  imageEl: HTMLImageElement | HTMLVideoElement,
  peopleBin: PeopleBinData | null,
  peopleList: PersonRecord[],
  threshold: number
): SelfieMatchResult {
  if (!peopleBin || peopleBin.entries.length === 0) {
    return {
      matchedPerson: null,
      confidence: null,
      status: 'no-index',
      message:
        'Your selfie stayed safely on this device. No people.bin face-signature file was found in the linked Google Drive folder yet, so you can select your name below or browse by event.',
      candidates: [],
    };
  }

  // Honesty check: if people.bin holds 512-dim InsightFace/ArcFace vectors, don't fabricate a fake match score.
  if (peopleBin.dimension !== 128) {
    return {
      matchedPerson: null,
      confidence: null,
      status: 'model-mismatch',
      message: `Loaded people.bin contains ${peopleBin.entries.length} face signatures (${peopleBin.dimension}-dim${peopleBin.modelName ? `, ${peopleBin.modelName}` : ''}). In-browser matching requires the matching ONNX face model file; meanwhile, pick your name from the indexed people list below.`,
      candidates: [],
    };
  }

  const queryVec = extractLocalDescriptor(imageEl);
  const byId = new Map(peopleList.map((p) => [p.id, p]));

  const scored = peopleBin.entries
    .map((entry) => {
      const score = cosineSimilarity(queryVec, entry.vector);
      const person = byId.get(entry.personId) ?? { id: entry.personId, name: entry.name };
      return { person, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (best && best.score >= threshold) {
    return {
      matchedPerson: best.person,
      confidence: best.score,
      status: 'matched',
      message: `Matched ${best.person.name} on this device.`,
      candidates: scored.slice(0, 5),
    };
  }

  return {
    matchedPerson: null,
    confidence: best?.score ?? null,
    status: 'below-threshold',
    message:
      'No close match met the confidence threshold. Try brighter front lighting or pick your name from the list below.',
    candidates: scored.slice(0, 5),
  };
}
