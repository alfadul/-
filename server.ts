import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const CACHE_DIR = path.resolve(__dirname, ".tts-cache");

// Single consistent male Shaigiya narrator voice across the entire audiobook
const SINGLE_SHAIGIYA_VOICE = "Charon";
const SHAIGIYA_VOICE_STYLE =
  "Single elderly northern Sudanese Shaigiya male storyteller (راوي سوداني شايقي وقور دافئ الصوت), speaking exclusively in authentic Sudanese Shaigiya Arabic dialect with calm, dignified pacing, warm fireside cadence, and crisp pronunciation of Shaigiya heritage vocabulary and poetry.";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Speech generation with speechMetadata and speechConfig requires v1beta
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const memoryAudioCache = new Map<string, Buffer>();

function ensureCacheDir(): void {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

function getCacheKey(text: string): string {
  return crypto
    .createHash("sha256")
    .update(`${SINGLE_SHAIGIYA_VOICE}::v1::${text.trim()}`)
    .digest("hex");
}

function readCachedWav(key: string): Buffer | null {
  const mem = memoryAudioCache.get(key);
  if (mem) return mem;
  const filePath = path.join(CACHE_DIR, `${key}.wav`);
  if (fs.existsSync(filePath)) {
    const buf = fs.readFileSync(filePath);
    memoryAudioCache.set(key, buf);
    return buf;
  }
  return null;
}

function writeCachedWav(key: string, wavBuffer: Buffer): void {
  ensureCacheDir();
  if (memoryAudioCache.size > 120) {
    const firstKey = memoryAudioCache.keys().next().value;
    if (firstKey) memoryAudioCache.delete(firstKey);
  }
  memoryAudioCache.set(key, wavBuffer);
  const filePath = path.join(CACHE_DIR, `${key}.wav`);
  fs.writeFile(filePath, wavBuffer, () => {
    // non-blocking disk cache
  });
}

function extractPcmPayload(wavBuffer: Buffer): {
  pcm: Buffer;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
} {
  if (
    wavBuffer.length < 44 ||
    wavBuffer.toString("ascii", 0, 4) !== "RIFF" ||
    wavBuffer.toString("ascii", 8, 12) !== "WAVE"
  ) {
    return {
      pcm: wavBuffer,
      sampleRate: 24000,
      channels: 1,
      bitsPerSample: 16,
    };
  }

  let offset = 12;
  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;

  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString("ascii", offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;

    if (chunkId === "fmt " && dataStart + 16 <= wavBuffer.length) {
      channels = wavBuffer.readUInt16LE(dataStart + 2);
      sampleRate = wavBuffer.readUInt32LE(dataStart + 4);
      bitsPerSample = wavBuffer.readUInt16LE(dataStart + 14);
    } else if (chunkId === "data") {
      const end = Math.min(dataStart + chunkSize, wavBuffer.length);
      return {
        pcm: wavBuffer.subarray(dataStart, end),
        sampleRate,
        channels,
        bitsPerSample,
      };
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  return {
    pcm: wavBuffer.subarray(44),
    sampleRate,
    channels,
    bitsPerSample,
  };
}

function concatWavBuffers(wavBuffers: Buffer[]): Buffer {
  if (wavBuffers.length === 1) return wavBuffers[0];

  const extracted = wavBuffers.map(extractPcmPayload);
  const sampleRate = extracted[0]?.sampleRate || 24000;
  const channels = extracted[0]?.channels || 1;
  const bitsPerSample = extracted[0]?.bitsPerSample || 16;

  // Insert short 220ms warm storytelling silence between chunks
  const silenceSamples = Math.floor(sampleRate * 0.22);
  const silenceBuffer = Buffer.alloc(silenceSamples * channels * (bitsPerSample / 8));

  const parts: Buffer[] = [];
  extracted.forEach((item, index) => {
    parts.push(item.pcm);
    if (index < extracted.length - 1) {
      parts.push(silenceBuffer);
    }
  });

  const combinedPcm = Buffer.concat(parts);
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);

  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + combinedPcm.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(combinedPcm.length, 40);

  return Buffer.concat([header, combinedPcm]);
}

function splitIntoSpeechChunks(text: string, maxChars = 3000): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxChars) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!؟؛\n])\s+/);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (!sentence) continue;
    if ((current + " " + sentence).trim().length <= maxChars) {
      current = (current + " " + sentence).trim();
    } else {
      if (current) chunks.push(current);
      if (sentence.length <= maxChars) {
        current = sentence;
      } else {
        const words = sentence.split(" ");
        let piece = "";
        for (const word of words) {
          if ((piece + " " + word).trim().length <= maxChars) {
            piece = (piece + " " + word).trim();
          } else {
            if (piece) chunks.push(piece);
            piece = word;
          }
        }
        current = piece;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

let flashQuotaResetAt = 0;
let liteQuotaResetAt = 0;

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("quota") ||
    msg.includes("QUOTA_EXHAUSTED")
  );
}

function isTtsQuotaLimitedNow(): boolean {
  const now = Date.now();
  return now < flashQuotaResetAt && now < liteQuotaResetAt;
}

async function synthesizeSingleChunk(textChunk: string): Promise<Buffer> {
  const key = getCacheKey(textChunk);
  const cached = readCachedWav(key);
  if (cached) return cached;

  const now = Date.now();
  if (isTtsQuotaLimitedNow()) {
    throw new Error("QUOTA_EXHAUSTED_COOLDOWN");
  }

  const requestConfig = {
    contents: [
      {
        role: "user" as const,
        parts: [
          {
            text: textChunk,
            speechMetadata: {
              style: SHAIGIYA_VOICE_STYLE,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ["AUDIO" as const],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: SINGLE_SHAIGIYA_VOICE },
        },
      },
    },
  };

  let response;
  if (now >= flashQuotaResetAt) {
    try {
      response = await ttsAi.models.generateContent({
        model: "gemini-3.8-flash-tts",
        ...requestConfig,
      });
    } catch (err) {
      if (isQuotaError(err)) {
        flashQuotaResetAt = Date.now() + 10 * 60 * 1000;
      }
      if (Date.now() < liteQuotaResetAt) {
        throw err;
      }
      try {
        response = await ttsAi.models.generateContent({
          model: "gemini-3.8-flash-lite-tts",
          ...requestConfig,
        });
      } catch (liteErr) {
        if (isQuotaError(liteErr)) {
          liteQuotaResetAt = Date.now() + 10 * 60 * 1000;
        }
        throw liteErr;
      }
    }
  } else {
    try {
      response = await ttsAi.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        ...requestConfig,
      });
    } catch (liteErr) {
      if (isQuotaError(liteErr)) {
        liteQuotaResetAt = Date.now() + 10 * 60 * 1000;
      }
      throw liteErr;
    }
  }

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

  if (!base64Audio) {
    throw new Error("لم يتم استلام بيانات صوتية من خادم التوليد الصوتي.");
  }

  const wavBuffer = Buffer.from(base64Audio, "base64");
  writeCachedWav(key, wavBuffer);
  return wavBuffer;
}

async function synthesizeText(text: string): Promise<Buffer> {
  const wholeKey = getCacheKey(text);
  const cachedWhole = readCachedWav(wholeKey);
  if (cachedWhole) return cachedWhole;

  const chunks = splitIntoSpeechChunks(text);
  const wavBuffers: Buffer[] = [];
  for (const chunk of chunks) {
    const buf = await synthesizeSingleChunk(chunk);
    wavBuffers.push(buf);
  }
  const combined = concatWavBuffers(wavBuffers);
  writeCachedWav(wholeKey, combined);
  return combined;
}

function encodeWavBufferToMp3Buffer(
  wavBuffer: Buffer,
  metadata?: { title?: string; artist?: string; album?: string; comment?: string }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-f",
      "wav",
      "-i",
      "pipe:0",
      "-codec:a",
      "libmp3lame",
      "-b:a",
      "96k",
      "-ar",
      "24000",
      "-ac",
      "1",
    ];
    if (metadata?.title) args.push("-metadata", `title=${metadata.title}`);
    if (metadata?.artist) args.push("-metadata", `artist=${metadata.artist}`);
    if (metadata?.album) args.push("-metadata", `album=${metadata.album}`);
    if (metadata?.comment) args.push("-metadata", `comment=${metadata.comment}`);
    args.push("-f", "mp3", "pipe:1");

    const proc = spawn("ffmpeg", args);
    const outChunks: Buffer[] = [];
    const errChunks: Buffer[] = [];

    proc.stdout.on("data", (chunk: Buffer) => outChunks.push(chunk));
    proc.stderr.on("data", (chunk: Buffer) => errChunks.push(chunk));
    proc.on("error", (err) => reject(err));
    proc.on("close", (code) => {
      if (code === 0) {
        resolve(Buffer.concat(outChunks));
      } else {
        reject(
          new Error(
            `ffmpeg failed with code ${code}: ${Buffer.concat(errChunks).toString("utf8")}`
          )
        );
      }
    });

    proc.stdin.write(wavBuffer);
    proc.stdin.end();
  });
}

function encodePcmFileToMp3File(
  pcmPath: string,
  mp3Path: string,
  sampleRate: number,
  channels: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-f",
      "s16le",
      "-ar",
      String(sampleRate),
      "-ac",
      String(channels),
      "-i",
      pcmPath,
      "-codec:a",
      "libmp3lame",
      "-b:a",
      "96k",
      "-id3v2_version",
      "3",
      "-metadata",
      "title=شذرات من تاريخ وتراث المقل والحجير (الكتاب الصوتي الكامل)",
      "-metadata",
      "artist=أحمد محمد الفضل — راوٍ شايقي واحد",
      "-metadata",
      "album=شذرات من تاريخ وتراث المقل والحجير",
      "-metadata",
      "publisher=دار آرام للطباعة والنشر والتوزيع",
      "-metadata",
      "copyright=جميع الحقوق محفوظة للمؤلف أحمد محمد الفضل ودار آرام",
      mp3Path,
    ];

    const proc = spawn("ffmpeg", args);
    const errChunks: Buffer[] = [];
    proc.stderr.on("data", (chunk: Buffer) => errChunks.push(chunk));
    proc.on("error", (err) => reject(err));
    proc.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(
          new Error(
            `ffmpeg full-book failed (${code}): ${Buffer.concat(errChunks).toString("utf8")}`
          )
        );
      }
    });
  });
}

interface FullBookTrackInput {
  id: string;
  title: string;
  segments: string[];
}

interface FullBookJob {
  jobId: string;
  contentHash: string;
  status: "processing" | "ready" | "error";
  totalSegments: number;
  completedSegments: number;
  currentTrackTitle: string;
  mp3Path: string;
  fileSizeBytes: number;
  error?: string;
}

const fullBookJobs = new Map<string, FullBookJob>();
const hashToJobId = new Map<string, string>();

function formatTtsError(error: unknown): {
  status: number;
  message: string;
  quotaExceeded: boolean;
} {
  if (isQuotaError(error)) {
    return {
      status: 429,
      quotaExceeded: true,
      message:
        "تم بلوغ الحد اليومي المجاني لخدمة التوليد الصوتي (١٠ طلبات يومياً لكل نموذج في الباقة المجانية). يمكنك الاستماع فوراً للمقاطع الجاهزة أو تنزيل الفصول المولَّدة بصيغة MP3، وإكمال باقي الكتاب بعد تجدد الحصة اليومية أو باستخدام مفتاح Gemini مدفوع.",
    };
  }
  return {
    status: 500,
    quotaExceeded: false,
    message: "تعذر توليد المقطع الصوتي حالياً، يرجى المحاولة مرة أخرى.",
  };
}

async function synthesizeSegmentWithRetry(text: string): Promise<Buffer> {
  try {
    return await synthesizeText(text);
  } catch (firstErr) {
    const raw = firstErr instanceof Error ? firstErr.message : String(firstErr || "");
    if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
      throw firstErr;
    }
    console.warn("Retrying segment TTS after transient error:", firstErr);
    await new Promise((r) => setTimeout(r, 900));
    return await synthesizeText(text);
  }
}

async function runFullBookJob(
  job: FullBookJob,
  tracks: FullBookTrackInput[]
): Promise<void> {
  ensureCacheDir();
  const tempPcmPath = path.join(CACHE_DIR, `full-book-${job.contentHash}.pcm`);

  try {
    const flatTasks: Array<{ trackIndex: number; trackTitle: string; text: string }> = [];
    tracks.forEach((track, trackIndex) => {
      track.segments.forEach((seg) => {
        if (seg.trim()) {
          flatTasks.push({
            trackIndex,
            trackTitle: track.title,
            text: seg.trim(),
          });
        }
      });
    });

    const orderedWavBuffers: Buffer[] = new Array(flatTasks.length);
    let cursor = 0;
    const concurrency = 2;

    const worker = async () => {
      while (true) {
        const index = cursor++;
        if (index >= flatTasks.length) break;
        const task = flatTasks[index];
        job.currentTrackTitle = task.trackTitle;
        const wavBuf = await synthesizeSegmentWithRetry(task.text);
        orderedWavBuffers[index] = wavBuf;
        job.completedSegments += 1;
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(concurrency, flatTasks.length) }, () => worker())
    );

    job.currentTrackTitle = "دمج الفصول وضغط الملف الصوتي بصيغة MP3...";

    const extracted0 = extractPcmPayload(orderedWavBuffers[0]);
    const sampleRate = extracted0.sampleRate || 24000;
    const channels = extracted0.channels || 1;
    const bytesPerSample = (extracted0.bitsPerSample || 16) / 8;

    const shortPause = Buffer.alloc(
      Math.floor(sampleRate * 0.25) * channels * bytesPerSample
    );
    const trackPause = Buffer.alloc(
      Math.floor(sampleRate * 0.55) * channels * bytesPerSample
    );

    const writeStream = fs.createWriteStream(tempPcmPath);
    for (let i = 0; i < orderedWavBuffers.length; i++) {
      const { pcm } = extractPcmPayload(orderedWavBuffers[i]);
      writeStream.write(pcm);
      if (i < orderedWavBuffers.length - 1) {
        const sameTrack = flatTasks[i].trackIndex === flatTasks[i + 1].trackIndex;
        writeStream.write(sameTrack ? shortPause : trackPause);
      }
    }
    await new Promise<void>((resolve, reject) => {
      writeStream.on("finish", () => resolve());
      writeStream.on("error", reject);
      writeStream.end();
    });

    await encodePcmFileToMp3File(tempPcmPath, job.mp3Path, sampleRate, channels);
    fs.unlink(tempPcmPath, () => {
      // cleanup temp PCM
    });

    const stats = fs.statSync(job.mp3Path);
    job.fileSizeBytes = stats.size;
    job.status = "ready";
    job.currentTrackTitle = "اكتمل تجهيز الكتاب الصوتي الكامل";
  } catch (error) {
    fs.unlink(tempPcmPath, () => {});
    const formatted = formatTtsError(error);
    if (!formatted.quotaExceeded) {
      console.error("Full-book MP3 build error:", error);
    }
    job.status = "error";
    job.error = formatted.message;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Serve public assets explicitly so PDF reference always resolves
  app.use(
    "/assets",
    express.static(path.resolve(__dirname, "public/assets"), {
      maxAge: "1d",
    })
  );

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      voice: SINGLE_SHAIGIYA_VOICE,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post("/api/tts/cache-status", (req, res) => {
    const rawTracks = Array.isArray(req.body?.tracks) ? req.body.tracks : [];
    const cachedTrackIds: string[] = [];
    let cachedSegmentsCount = 0;
    let totalSegmentsCount = 0;

    for (const item of rawTracks) {
      const obj = item as { id?: unknown; segments?: unknown };
      const id = typeof obj?.id === "string" ? obj.id : "";
      const segments = Array.isArray(obj?.segments)
        ? obj.segments.filter((s: unknown): s is string => typeof s === "string" && s.trim().length > 0)
        : [];
      if (!id || segments.length === 0) continue;

      let allSegsCached = true;
      for (const seg of segments) {
        totalSegmentsCount += 1;
        if (readCachedWav(getCacheKey(seg.trim()))) {
          cachedSegmentsCount += 1;
        } else {
          allSegsCached = false;
        }
      }
      if (allSegsCached) {
        cachedTrackIds.push(id);
      }
    }

    const part1Path = path.resolve(
      __dirname,
      "public/assets/shatharat-almaqal-walhijeer-part1.mp3"
    );

    res.json({
      cachedTrackIds,
      cachedSegmentsCount,
      totalSegmentsCount,
      quotaLimited: isTtsQuotaLimitedNow(),
      hasPart1Mp3: fs.existsSync(part1Path),
    });
  });

  app.post("/api/tts", async (req, res) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      if (!text) {
        res.status(400).json({ error: "النص مطلوب لتوليد الصوت." });
        return;
      }
      if (text.length > 6000) {
        res.status(400).json({ error: "النص أطول من الحد المسموح للطلب الواحد." });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: "مفتاح الخدمة الصوتية غير مهيأ على الخادم." });
        return;
      }

      const wavBuffer = await synthesizeText(text);
      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Content-Length", String(wavBuffer.length));
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(wavBuffer);
    } catch (error) {
      const formatted = formatTtsError(error);
      if (!formatted.quotaExceeded) {
        console.error("TTS generation error:", error);
      }
      res.status(formatted.status).json({
        error: formatted.message,
        quotaExceeded: formatted.quotaExceeded,
      });
    }
  });

  app.post("/api/tts/track", async (req, res) => {
    try {
      const segments = Array.isArray(req.body?.segments)
        ? req.body.segments.filter((s: unknown): s is string => typeof s === "string" && s.trim().length > 0)
        : [];
      const format = req.body?.format === "wav" ? "wav" : "mp3";
      const trackTitle = typeof req.body?.title === "string" ? req.body.title.trim() : "مسار صوتي";

      if (segments.length === 0) {
        res.status(400).json({ error: "مقاطع الفصل غير صالحة." });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: "مفتاح الخدمة الصوتية غير مهيأ على الخادم." });
        return;
      }

      const wavBuffers: Buffer[] = [];
      for (const segment of segments) {
        const buf = await synthesizeText(segment);
        wavBuffers.push(buf);
      }

      const combined = concatWavBuffers(wavBuffers);
      if (format === "mp3") {
        const mp3Buffer = await encodeWavBufferToMp3Buffer(combined, {
          title: trackTitle,
          artist: "أحمد محمد الفضل — راوٍ شايقي واحد",
          album: "شذرات من تاريخ وتراث المقل والحجير",
          comment: "جميع الحقوق محفوظة للمؤلف ودار آرام للطباعة والنشر والتوزيع",
        });
        res.setHeader("Content-Type", "audio/mpeg");
        res.setHeader("Content-Length", String(mp3Buffer.length));
        res.setHeader(
          "Content-Disposition",
          'attachment; filename="shaigiya-audiobook-track.mp3"'
        );
        res.send(mp3Buffer);
        return;
      }

      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Content-Length", String(combined.length));
      res.setHeader("Content-Disposition", 'attachment; filename="shaigiya-audiobook-track.wav"');
      res.send(combined);
    } catch (error) {
      const formatted = formatTtsError(error);
      if (!formatted.quotaExceeded) {
        console.error("Track audio build error:", error);
      }
      res.status(formatted.status).json({
        error: formatted.message,
        quotaExceeded: formatted.quotaExceeded,
      });
    }
  });

  app.post("/api/tts/full-book/start", (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: "مفتاح الخدمة الصوتية غير مهيأ على الخادم." });
        return;
      }

      const rawTracks = Array.isArray(req.body?.tracks) ? req.body.tracks : [];
      const tracks: FullBookTrackInput[] = rawTracks
        .map((t: unknown) => {
          const obj = t as { id?: unknown; title?: unknown; segments?: unknown };
          const segments = Array.isArray(obj?.segments)
            ? obj.segments.filter(
                (s: unknown): s is string => typeof s === "string" && s.trim().length > 0
              )
            : [];
          return {
            id: typeof obj?.id === "string" ? obj.id : "track",
            title: typeof obj?.title === "string" ? obj.title : "مسار",
            segments,
          };
        })
        .filter((t: FullBookTrackInput) => t.segments.length > 0);

      if (tracks.length === 0) {
        res.status(400).json({ error: "بيانات فصول الكتاب غير صالحة." });
        return;
      }

      const totalSegments = tracks.reduce((acc, t) => acc + t.segments.length, 0);
      const contentHash = crypto
        .createHash("sha256")
        .update(`${SINGLE_SHAIGIYA_VOICE}::full-mp3-v1::${JSON.stringify(tracks)}`)
        .digest("hex")
        .slice(0, 16);

      ensureCacheDir();
      const mp3Path = path.join(CACHE_DIR, `full-book-${contentHash}.mp3`);

      const existingJobId = hashToJobId.get(contentHash);
      if (existingJobId) {
        const existing = fullBookJobs.get(existingJobId);
        if (existing && existing.status !== "error") {
          res.json(existing);
          return;
        }
      }

      const jobId = crypto.randomUUID();
      if (fs.existsSync(mp3Path)) {
        const stats = fs.statSync(mp3Path);
        const readyJob: FullBookJob = {
          jobId,
          contentHash,
          status: "ready",
          totalSegments,
          completedSegments: totalSegments,
          currentTrackTitle: "الكتاب الصوتي الكامل جاهز للتحميل",
          mp3Path,
          fileSizeBytes: stats.size,
        };
        fullBookJobs.set(jobId, readyJob);
        hashToJobId.set(contentHash, jobId);
        res.json(readyJob);
        return;
      }

      const job: FullBookJob = {
        jobId,
        contentHash,
        status: "processing",
        totalSegments,
        completedSegments: 0,
        currentTrackTitle: tracks[0].title,
        mp3Path,
        fileSizeBytes: 0,
      };
      fullBookJobs.set(jobId, job);
      hashToJobId.set(contentHash, jobId);

      // Run asynchronously without blocking HTTP response
      void runFullBookJob(job, tracks);

      res.json(job);
    } catch (error) {
      console.error("Full-book start error:", error);
      res.status(500).json({ error: "تعذر بدء تجهيز الكتاب الصوتي الكامل." });
    }
  });

  app.get("/api/tts/full-book/status/:jobId", (req, res) => {
    const job = fullBookJobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: "لم يتم العثور على طلب التحويل." });
      return;
    }
    res.json(job);
  });

  app.get("/api/tts/full-book/download/:jobId", (req, res) => {
    const job = fullBookJobs.get(req.params.jobId);
    if (!job || job.status !== "ready" || !fs.existsSync(job.mp3Path)) {
      res.status(404).json({ error: "الملف الصوتي الكامل غير جاهز بعد." });
      return;
    }
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="shatharat-almaqal-walhijeer-full.mp3"; filename*=UTF-8''${encodeURIComponent(
        "شذرات-من-تاريخ-وتراث-المقل-والحجير-كامل.mp3"
      )}`
    );
    res.sendFile(job.mp3Path);
  });

  app.post("/api/tts/cached-mp3", async (req, res) => {
    try {
      const rawTracks = Array.isArray(req.body?.tracks) ? req.body.tracks : [];
      const tracks: FullBookTrackInput[] = rawTracks
        .map((t: unknown) => {
          const obj = t as { id?: unknown; title?: unknown; segments?: unknown };
          const segments = Array.isArray(obj?.segments)
            ? obj.segments.filter(
                (s: unknown): s is string => typeof s === "string" && s.trim().length > 0
              )
            : [];
          return {
            id: typeof obj?.id === "string" ? obj.id : "track",
            title: typeof obj?.title === "string" ? obj.title : "مسار",
            segments,
          };
        })
        .filter((t: FullBookTrackInput) => t.segments.length > 0);

      const orderedBuffers: Buffer[] = [];
      let totalSegments = 0;

      for (const track of tracks) {
        for (const seg of track.segments) {
          totalSegments += 1;
          const cached = readCachedWav(getCacheKey(seg.trim()));
          if (cached) {
            orderedBuffers.push(cached);
          }
        }
      }

      if (orderedBuffers.length === 0) {
        res.status(404).json({
          error: "لا توجد مقاطع مولَّدة محفوظة بعد؛ يرجى بدء التشغيل أو التحويل أولاً.",
        });
        return;
      }

      ensureCacheDir();
      const tempPcm = path.join(CACHE_DIR, `partial-${Date.now()}.pcm`);
      const tempMp3 = path.join(CACHE_DIR, `partial-${Date.now()}.mp3`);

      try {
        const extracted0 = extractPcmPayload(orderedBuffers[0]);
        const sampleRate = extracted0.sampleRate || 24000;
        const channels = extracted0.channels || 1;
        const bytesPerSample = (extracted0.bitsPerSample || 16) / 8;
        const pause = Buffer.alloc(
          Math.floor(sampleRate * 0.35) * channels * bytesPerSample
        );

        const ws = fs.createWriteStream(tempPcm);
        for (let i = 0; i < orderedBuffers.length; i++) {
          ws.write(extractPcmPayload(orderedBuffers[i]).pcm);
          if (i < orderedBuffers.length - 1) ws.write(pause);
        }
        await new Promise<void>((resolve, reject) => {
          ws.on("finish", () => resolve());
          ws.on("error", reject);
          ws.end();
        });

        await encodePcmFileToMp3File(tempPcm, tempMp3, sampleRate, channels);
        const mp3Buf = fs.readFileSync(tempMp3);

        res.setHeader("Content-Type", "audio/mpeg");
        res.setHeader("Content-Length", String(mp3Buf.length));
        res.setHeader("X-Cached-Segments", String(orderedBuffers.length));
        res.setHeader("X-Total-Segments", String(totalSegments));
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="shatharat-almaqal-walhijeer-available.mp3"; filename*=UTF-8''${encodeURIComponent(
            "شذرات-المقل-والحجير-الأجزاء-الجاهزة.mp3"
          )}`
        );
        res.send(mp3Buf);
      } finally {
        fs.unlink(tempPcm, () => {});
        fs.unlink(tempMp3, () => {});
      }
    } catch (error) {
      console.error("Cached MP3 export error:", error);
      res.status(500).json({ error: "تعذر تجميع الأجزاء المحفوظة بصيغة MP3." });
    }
  });

  app.post("/api/dialect-polish", async (req, res) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      if (!text) {
        res.status(400).json({ error: "الرجاء إدخال نص للتدقيق اللغوي الشايقي." });
        return;
      }
      if (text.length > 5000) {
        res.status(400).json({ error: "النص طويل جداً، يرجى تقسيمه لأقل من ٥٠٠٠ حرف." });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: "مفتاح المعالجة اللغوية غير مهيأ على الخادم." });
        return;
      }

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `أنت مُدقِّق لغوي وخبير في اللهجة السودانية الشايقية وتراث منطقة المَقَل والحِجِير.
المطلوب:
1. حوِّل النص التالي وصَحِّحه لغوياً ليكون مكتوباً بلهجة سودانية شايقية أصيلة، سليمة الإملاء، واضحة التشكيل في الكلمات التراثية والشعبية لتُقرأ بصوت راوٍ شايقي واحد وقور.
2. حافظ بدقة تامة على الأسماء التاريخية، أسماء الأسر والقرى، التواريخ، المصطلحات الشايقية الأصيلة (مثل: الساقية، الجبادة، القيردون، النوريق، الأروتي، القرّاع، التقاة، البرازي، المَغَر، الجالوص)، ونصوص الأشعار والأغاني كما وردت مع ضبط تشكيلها فقط.
3. عالج أي أخطاء طباعية أو التباسات إملائية، وأخرج النتيجة بصيغة JSON صالحة فقط بدون أي نص إضافي خارج JSON:
{"correctedText": "...", "linguisticNotes": ["ملاحظة ١", "ملاحظة ٢"]}

النص:
${text}`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
        },
      });

      const raw = response.text?.trim() || "";
      let parsed: { correctedText?: string; linguisticNotes?: string[] } = {};
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = { correctedText: raw || text, linguisticNotes: [] };
      }

      res.json({
        correctedText: parsed.correctedText || text,
        linguisticNotes: Array.isArray(parsed.linguisticNotes)
          ? parsed.linguisticNotes
          : [],
      });
    } catch (error) {
      console.error("Dialect polish error:", error);
      res.status(500).json({ error: "تعذر تدقيق النص باللهجة الشايقية حالياً." });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Shaigiya Audiobook server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
