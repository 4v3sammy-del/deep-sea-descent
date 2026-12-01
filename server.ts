import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  getNarrationSegment,
  isValidNarrationSegmentId,
  type NarrationSegmentId,
} from './src/ocean/narration.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const CACHE_DIR = path.resolve(__dirname, '.cache', 'narration');
const narrationCache = new Map<NarrationSegmentId, Buffer>();
const inFlightRequests = new Map<NarrationSegmentId, Promise<Buffer>>();

class NarrationError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
  }
}

function isValidWavBuffer(buf: Buffer): boolean {
  return buf.length > 44 && buf.subarray(0, 4).toString('ascii') === 'RIFF';
}

function loadCachedWav(segmentId: NarrationSegmentId): Buffer | null {
  const mem = narrationCache.get(segmentId);
  if (mem) return mem;

  const diskPath = path.join(CACHE_DIR, `${segmentId}.wav`);
  if (fs.existsSync(diskPath)) {
    const buf = fs.readFileSync(diskPath);
    if (isValidWavBuffer(buf)) {
      narrationCache.set(segmentId, buf);
      return buf;
    }
  }

  // Seed from /tmp if synthesized earlier in this container
  const tmpPath = path.join('/tmp', `narration-${segmentId}.wav`);
  if (fs.existsSync(tmpPath)) {
    const buf = fs.readFileSync(tmpPath);
    if (isValidWavBuffer(buf)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(diskPath, buf);
      narrationCache.set(segmentId, buf);
      return buf;
    }
  }

  return null;
}

function persistCachedWav(segmentId: NarrationSegmentId, wavBuffer: Buffer): void {
  narrationCache.set(segmentId, wavBuffer);
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(path.join(CACHE_DIR, `${segmentId}.wav`), wavBuffer);
  } catch (err) {
    console.warn('[narration] Failed to persist disk cache:', err);
  }
}

function normalizeTtsError(err: unknown): NarrationError {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return new NarrationError('Gemini API key is not configured.', 503);
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('quota')) {
    return new NarrationError(
      'Gemini TTS free-tier quota reached. Select a billing-enabled key in Settings > Secrets or retry later.',
      429
    );
  }
  if (raw.includes('400') || raw.includes('INVALID_ARGUMENT')) {
    return new NarrationError('Gemini TTS rejected the request configuration.', 400);
  }
  return new NarrationError('Unable to synthesize Gemini voiceover right now.', 502);
}

async function synthesizeWithModel(
  ai: GoogleGenAI,
  model: string,
  script: string
): Promise<Buffer | null> {
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: script,
            speechMetadata: {
              style:
                'Calm, awe-inspired deep-sea documentary narrator, measured cinematic pacing, clear diction',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Charon' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  return base64Audio ? Buffer.from(base64Audio, 'base64') : null;
}

async function synthesizeSegmentWav(segmentId: NarrationSegmentId): Promise<Buffer> {
  const cached = loadCachedWav(segmentId);
  if (cached) {
    return cached;
  }

  const existingPromise = inFlightRequests.get(segmentId);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new NarrationError('GEMINI_API_KEY is not configured in the server environment.', 503);
    }

    const segment = getNarrationSegment(segmentId);
    const ai = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1alpha',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const models = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
    let lastError: unknown = null;

    for (const model of models) {
      try {
        const wavBuffer = await synthesizeWithModel(ai, model, segment.script);
        if (wavBuffer) {
          persistCachedWav(segmentId, wavBuffer);
          return wavBuffer;
        }
        lastError = new NarrationError('Gemini TTS returned an empty audio payload.', 502);
      } catch (err) {
        lastError = err;
        const normalized = normalizeTtsError(err);
        // Only try the next TTS model on rate-limit/quota or 404; bail immediately on bad key/config
        if (normalized.statusCode === 400 || normalized.statusCode === 503) {
          throw normalized;
        }
      }
    }

    throw normalizeTtsError(lastError);
  })();

  inFlightRequests.set(segmentId, task);
  try {
    return await task;
  } finally {
    inFlightRequests.delete(segmentId);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.post('/api/narration', async (req, res) => {
    const { segmentId } = req.body ?? {};
    if (!isValidNarrationSegmentId(segmentId)) {
      res.status(400).json({ error: 'Invalid narration segmentId.' });
      return;
    }

    try {
      const wavBuffer = await synthesizeSegmentWav(segmentId);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(wavBuffer);
    } catch (err) {
      const normalized = err instanceof NarrationError ? err : normalizeTtsError(err);
      res.status(normalized.statusCode).json({ error: normalized.message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Deep Sea Descent server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
