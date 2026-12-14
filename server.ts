import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { Innertube } from 'youtubei.js';

dotenv.config();

const PORT = 3000;
const TEMP_ROOT = path.resolve(os.tmpdir(), 'streampress');
const JOB_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_ACTIVE_JOBS = 4;

const ALLOWED_YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MP4_VERSIONS = [
  { id: '2160p', label: '2160p 4K UHD', resolution: '3840x2160', height: 2160, codec: 'H.264 / AAC', mbPerMin: 185 },
  { id: '1440p', label: '1440p QHD', resolution: '2560x1440', height: 1440, codec: 'H.264 / AAC', mbPerMin: 95 },
  { id: '1080p', label: '1080p Full HD', resolution: '1920x1080', height: 1080, codec: 'H.264 / AAC', mbPerMin: 48 },
  { id: '720p', label: '720p HD', resolution: '1280x720', height: 720, codec: 'H.264 / AAC', mbPerMin: 24 },
  { id: '480p', label: '480p Standard', resolution: '854x480', height: 480, codec: 'H.264 / AAC', mbPerMin: 13 },
  { id: '360p', label: '360p Compact', resolution: '640x360', height: 360, codec: 'H.264 / AAC', mbPerMin: 7 },
] as const;

const MP3_VERSIONS = [
  { id: '320k', label: '320 kbps Studio', bitrateKbps: 320, codec: 'MP3 CBR', sampleRate: '44.1 kHz', mbPerMin: 2.4 },
  { id: '256k', label: '256 kbps High', bitrateKbps: 256, codec: 'MP3 CBR', sampleRate: '44.1 kHz', mbPerMin: 1.92 },
  { id: '192k', label: '192 kbps Standard', bitrateKbps: 192, codec: 'MP3 CBR', sampleRate: '44.1 kHz', mbPerMin: 1.44 },
  { id: '128k', label: '128 kbps Compact', bitrateKbps: 128, codec: 'MP3 CBR', sampleRate: '44.1 kHz', mbPerMin: 0.96 },
  { id: '96k', label: '96 kbps Voice Lite', bitrateKbps: 96, codec: 'MP3 CBR', sampleRate: '44.1 kHz', mbPerMin: 0.72 },
] as const;

type FormatKind = 'mp4' | 'mp3';
type CompressionLevel = 'high' | 'balanced' | 'compact';
type JobStatus = 'queued' | 'fetching' | 'compressing' | 'ready' | 'error';

interface CompressionJob {
  id: string;
  videoId: string;
  title: string;
  author: string;
  format: FormatKind;
  version: string;
  compressionLevel: CompressionLevel;
  status: JobStatus;
  stageLabel: string;
  progress: number;
  durationSeconds: number;
  originalSizeBytes: number | null;
  compressedSizeBytes: number | null;
  downloadFilename: string;
  mimeType: string;
  outputPath: string | null;
  error: string | null;
  errorCode: string | null;
  createdAt: number;
}

const jobs = new Map<string, CompressionJob>();

if (!fs.existsSync(TEMP_ROOT)) {
  fs.mkdirSync(TEMP_ROOT, { recursive: true });
}

let innertubePromise: Promise<Innertube> | null = null;
function getInnertube(): Promise<Innertube> {
  if (!innertubePromise) {
    innertubePromise = Innertube.create().catch((err) => {
      innertubePromise = null;
      throw err;
    });
  }
  return innertubePromise;
}

function getYtDlpBinaryPath(): string {
  const localBin = path.resolve(process.cwd(), 'node_modules/yt-dlp-exec/bin/yt-dlp');
  if (fs.existsSync(localBin)) {
    return localBin;
  }
  return 'yt-dlp';
}

async function ensureYtDlpBinary(): Promise<string> {
  const localBin = path.resolve(process.cwd(), 'node_modules/yt-dlp-exec/bin/yt-dlp');
  if (fs.existsSync(localBin)) {
    return localBin;
  }
  const postinstall = path.resolve(process.cwd(), 'node_modules/yt-dlp-exec/scripts/postinstall.js');
  if (fs.existsSync(postinstall)) {
    await new Promise<void>((resolve) => {
      const child = spawn(process.execPath, [postinstall], { shell: false, stdio: 'ignore' });
      child.on('close', () => resolve());
      child.on('error', () => resolve());
    });
    if (fs.existsSync(localBin)) {
      return localBin;
    }
  }
  return 'yt-dlp';
}

function extractYouTubeVideoId(rawInput: string): string | null {
  if (typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 500) return null;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(host)) {
    return null;
  }

  let videoId: string | null = null;

  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    if (VIDEO_ID_REGEX.test(seg)) videoId = seg;
  } else {
    const vParam = parsed.searchParams.get('v');
    if (vParam && VIDEO_ID_REGEX.test(vParam)) {
      videoId = vParam;
    } else {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(segments[0])) {
        if (VIDEO_ID_REGEX.test(segments[1])) {
          videoId = segments[1];
        }
      }
    }
  }

  return videoId;
}

function sanitizeFilename(name: string, ext: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const base = cleaned || 'youtube-media';
  return `${base}.${ext}`;
}

function formatEstimatedSize(mbPerMin: number, durationSeconds: number, compressionMultiplier = 1): string {
  const mins = Math.max(durationSeconds, 60) / 60;
  const mb = mbPerMin * mins * compressionMultiplier;
  if (mb < 1) {
    return `~${Math.max(100, Math.round(mb * 1024))} KB`;
  }
  if (mb >= 1024) {
    return `~${(mb / 1024).toFixed(2)} GB`;
  }
  return `~${mb.toFixed(1)} MB`;
}

function getOptionalCookiesFile(jobDir: string): string | null {
  const raw = process.env.YOUTUBE_COOKIES;
  if (!raw || !raw.trim()) return null;
  const cookiePath = path.resolve(jobDir, 'cookies.txt');
  if (!cookiePath.startsWith(path.resolve(TEMP_ROOT) + path.sep)) {
    return null;
  }
  fs.writeFileSync(cookiePath, raw.replace(/\\n/g, '\n'), { mode: 0o600 });
  return cookiePath;
}

async function fetchYouTubeMetadata(videoId: string) {
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  const oembedPromise = fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
    { signal: AbortSignal.timeout(5000) }
  )
    .then(async (r) => (r.ok ? ((await r.json()) as Record<string, unknown>) : null))
    .catch(() => null);

  const innertubeInfoPromise = getInnertube()
    .then((yt) => Promise.race([
      yt.getInfo(videoId),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]))
    .catch(() => null);

  const ytDlpInfoPromise = (async () => {
    const bin = await ensureYtDlpBinary();
    const args = ['--dump-single-json', '--no-warnings', '--no-playlist', '--skip-download'];
    let tempCookieDir: string | null = null;
    try {
      if (process.env.YOUTUBE_COOKIES?.trim()) {
        tempCookieDir = fs.mkdtempSync(path.join(TEMP_ROOT, 'meta-'));
        const cookieFile = getOptionalCookiesFile(tempCookieDir);
        if (cookieFile) {
          args.push('--cookies', cookieFile);
        }
      }
      args.push(canonicalUrl);
      const output = await new Promise<string | null>((resolve) => {
        const child = spawn(bin, args, { shell: false });
        let stdout = '';
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          resolve(null);
        }, 7000);
        child.stdout.on('data', (chunk) => {
          if (stdout.length < 2_000_000) stdout += chunk.toString();
        });
        child.on('close', (code) => {
          clearTimeout(timer);
          resolve(code === 0 ? stdout : null);
        });
        child.on('error', () => {
          clearTimeout(timer);
          resolve(null);
        });
      });
      if (!output) return null;
      return JSON.parse(output) as Record<string, unknown>;
    } catch {
      return null;
    } finally {
      if (tempCookieDir) {
        fs.rmSync(tempCookieDir, { recursive: true, force: true });
      }
    }
  })();

  const [oembed, ytInfo, ytDlpJson] = await Promise.all([
    oembedPromise,
    innertubeInfoPromise,
    ytDlpInfoPromise,
  ]);

  if (!oembed && !ytInfo && !ytDlpJson) {
    return null;
  }

  const ytPrimary = (ytInfo as { primary_info?: { title?: { text?: string }; view_count?: { view_count?: { text?: string } } } } | null)?.primary_info;
  const ytSecondary = (ytInfo as { secondary_info?: { owner?: { author?: { name?: string } } } } | null)?.secondary_info;
  const ytBasic = (ytInfo as { basic_info?: { title?: string; author?: string; duration?: number } } | null)?.basic_info;

  const title =
    (typeof ytDlpJson?.title === 'string' && ytDlpJson.title) ||
    ytPrimary?.title?.text ||
    ytBasic?.title ||
    (typeof oembed?.title === 'string' && oembed.title) ||
    `YouTube Video (${videoId})`;

  const author =
    (typeof ytDlpJson?.uploader === 'string' && ytDlpJson.uploader) ||
    (typeof ytDlpJson?.channel === 'string' && ytDlpJson.channel) ||
    ytSecondary?.owner?.author?.name ||
    ytBasic?.author ||
    (typeof oembed?.author_name === 'string' && oembed.author_name) ||
    'YouTube Creator';

  const durationSeconds =
    (typeof ytDlpJson?.duration === 'number' && ytDlpJson.duration) ||
    (typeof ytBasic?.duration === 'number' && ytBasic.duration) ||
    0;

  const viewCountText = ytPrimary?.view_count?.view_count?.text || null;

  let maxAvailableHeight = 1080;
  const availableHeights = new Set<number>();
  if (Array.isArray(ytDlpJson?.formats)) {
    for (const f of ytDlpJson.formats as Array<{ height?: number; vcodec?: string }>) {
      if (typeof f.height === 'number' && f.height > 0 && f.vcodec && f.vcodec !== 'none') {
        availableHeights.add(f.height);
        if (f.height > maxAvailableHeight) maxAvailableHeight = f.height;
      }
    }
  }

  const thumbnailUrl =
    (typeof oembed?.thumbnail_url === 'string' && oembed.thumbnail_url) ||
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const mp4Versions = MP4_VERSIONS.map((v) => ({
    id: v.id,
    label: v.label,
    resolution: v.resolution,
    height: v.height,
    codec: v.codec,
    estimatedSize: formatEstimatedSize(v.mbPerMin, durationSeconds || 180, 0.72),
    available: availableHeights.size === 0 ? v.height <= 1080 : v.height <= maxAvailableHeight,
  }));

  const mp3Versions = MP3_VERSIONS.map((v) => ({
    id: v.id,
    label: v.label,
    bitrateKbps: v.bitrateKbps,
    codec: v.codec,
    sampleRate: v.sampleRate,
    estimatedSize: formatEstimatedSize(v.mbPerMin, durationSeconds || 180, 1),
  }));

  return {
    videoId,
    canonicalUrl,
    title,
    author,
    viewCountText,
    durationSeconds,
    thumbnailUrl,
    fallbackThumbnailUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    mp4Versions,
    mp3Versions,
  };
}

async function runCompressionPipeline(job: CompressionJob): Promise<void> {
  const jobDir = path.resolve(TEMP_ROOT, job.id);
  if (!jobDir.startsWith(path.resolve(TEMP_ROOT) + path.sep)) {
    job.status = 'error';
    job.error = 'Invalid workspace directory path.';
    return;
  }
  fs.mkdirSync(jobDir, { recursive: true });

  const canonicalUrl = `https://www.youtube.com/watch?v=${job.videoId}`;
  const rawBasePath = path.resolve(jobDir, 'source');
  const ext = job.format === 'mp4' ? 'mp4' : 'mp3';
  const outputPath = path.resolve(jobDir, `compressed.${ext}`);
  let cookieFile: string | null = null;

  try {
    job.status = 'fetching';
    job.stageLabel = 'Connecting to YouTube & fetching media stream...';
    job.progress = 8;

    const ytDlpBin = await ensureYtDlpBinary();
    cookieFile = getOptionalCookiesFile(jobDir);

    const ytArgs: string[] = [
      '--no-playlist',
      '--no-warnings',
      '--newline',
      '--progress',
      '-o',
      `${rawBasePath}.%(ext)s`,
    ];

    if (cookieFile) {
      ytArgs.push('--cookies', cookieFile);
    }

    if (job.format === 'mp4') {
      const targetMeta = MP4_VERSIONS.find((v) => v.id === job.version) ?? MP4_VERSIONS[2];
      ytArgs.push(
        '-f',
        `bestvideo[height<=${targetMeta.height}]+bestaudio/best[height<=${targetMeta.height}]/best`,
        '--merge-output-format',
        'mp4'
      );
    } else {
      ytArgs.push('-f', 'bestaudio/best');
    }

    ytArgs.push(canonicalUrl);

    let ytStderr = '';
    const ytExitCode = await new Promise<number>((resolve) => {
      const child = spawn(ytDlpBin, ytArgs, { shell: false });
      child.stdout.on('data', (chunk) => {
        const line = chunk.toString();
        const match = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
        if (match) {
          const pct = Math.min(100, Math.max(0, Number(match[1])));
          job.progress = Math.round(8 + pct * 0.42);
        }
      });
      child.stderr.on('data', (chunk) => {
        if (ytStderr.length < 4000) ytStderr += chunk.toString();
      });
      child.on('close', (code) => resolve(code ?? 1));
      child.on('error', (err) => {
        ytStderr += err.message;
        resolve(1);
      });
    });

    if (ytExitCode !== 0) {
      const isBotCheck =
        ytStderr.includes('Sign in to confirm') ||
        ytStderr.includes('LOGIN_REQUIRED') ||
        ytStderr.includes('cookies');

      if (isBotCheck) {
        job.status = 'error';
        job.errorCode = 'YOUTUBE_AUTH_REQUIRED';
        job.stageLabel = 'YouTube verification required on server IP';
        job.error =
          'YouTube blocked automated stream extraction from this cloud server IP ("Sign in to confirm you are not a bot"). Add valid YouTube cookies to the server YOUTUBE_COOKIES secret in Settings -> Secrets, or run locally to download live YouTube streams.';
        return;
      }

      job.status = 'error';
      job.errorCode = 'FETCH_FAILED';
      job.stageLabel = 'Failed to fetch YouTube stream';
      job.error = ytStderr.trim().split('\n')[0] || 'Could not extract stream from YouTube.';
      return;
    }

    const filesInDir = fs.readdirSync(jobDir).filter((f) => f.startsWith('source.'));
    if (filesInDir.length === 0) {
      job.status = 'error';
      job.errorCode = 'SOURCE_MISSING';
      job.stageLabel = 'Downloaded source stream not found';
      job.error = 'The YouTube stream download finished without producing a media file.';
      return;
    }

    const sourcePath = path.resolve(jobDir, filesInDir[0]);
    if (!sourcePath.startsWith(jobDir + path.sep)) {
      throw new Error('Unsafe source path');
    }

    const sourceStat = fs.statSync(sourcePath);
    job.originalSizeBytes = sourceStat.size;

    job.status = 'compressing';
    job.progress = 52;
    job.stageLabel =
      job.format === 'mp4'
        ? `Compressing MP4 (${job.version}, ${job.compressionLevel})...`
        : `Compressing MP3 (${job.version})...`;

    // Probe duration with ffprobe so FFmpeg progress % is accurate
    const probedDuration = await new Promise<number>((resolve) => {
      const ffprobe = spawn(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', sourcePath],
        { shell: false }
      );
      let out = '';
      ffprobe.stdout.on('data', (d) => (out += d.toString()));
      ffprobe.on('close', () => {
        const parsed = parseFloat(out.trim());
        resolve(Number.isFinite(parsed) && parsed > 0 ? parsed : job.durationSeconds || 60);
      });
      ffprobe.on('error', () => resolve(job.durationSeconds || 60));
    });

    const ffmpegArgs: string[] = ['-y', '-i', sourcePath];

    if (job.format === 'mp4') {
      const targetMeta = MP4_VERSIONS.find((v) => v.id === job.version) ?? MP4_VERSIONS[2];
      const crf = job.compressionLevel === 'high' ? '20' : job.compressionLevel === 'compact' ? '29' : '24';
      const audioBitrate = job.compressionLevel === 'high' ? '192k' : job.compressionLevel === 'compact' ? '96k' : '128k';

      ffmpegArgs.push(
        '-vf',
        `scale=-2:'min(ih,${targetMeta.height})'`,
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        crf,
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        audioBitrate,
        '-movflags',
        '+faststart',
        '-progress',
        'pipe:1',
        outputPath
      );
    } else {
      const targetMeta = MP3_VERSIONS.find((v) => v.id === job.version) ?? MP3_VERSIONS[2];
      ffmpegArgs.push(
        '-vn',
        '-c:a',
        'libmp3lame',
        '-b:a',
        `${targetMeta.bitrateKbps}k`,
        '-ar',
        '44100',
        '-id3v2_version',
        '3',
        '-metadata',
        `title=${job.title.slice(0, 100)}`,
        '-metadata',
        `artist=${job.author.slice(0, 100)}`,
        '-progress',
        'pipe:1',
        outputPath
      );
    }

    let ffStderr = '';
    const ffExitCode = await new Promise<number>((resolve) => {
      const ff = spawn('ffmpeg', ffmpegArgs, { shell: false });
      ff.stdout.on('data', (chunk) => {
        const text = chunk.toString();
        const match = text.match(/out_time_ms=(\d+)/);
        if (match) {
          const outSeconds = Number(match[1]) / 1_000_000;
          const ratio = Math.min(1, Math.max(0, outSeconds / probedDuration));
          job.progress = Math.min(99, Math.round(52 + ratio * 47));
        }
      });
      ff.stderr.on('data', (chunk) => {
        if (ffStderr.length < 3000) ffStderr += chunk.toString();
      });
      ff.on('close', (code) => resolve(code ?? 1));
      ff.on('error', (err) => {
        ffStderr += err.message;
        resolve(1);
      });
    });

    // Clean up raw source file and cookie file immediately
    fs.rmSync(sourcePath, { force: true });
    if (cookieFile) fs.rmSync(cookieFile, { force: true });

    if (ffExitCode !== 0 || !fs.existsSync(outputPath)) {
      job.status = 'error';
      job.errorCode = 'COMPRESS_FAILED';
      job.stageLabel = 'Compression failed';
      job.error = ffStderr.trim().split('\n').slice(-2).join(' ') || 'FFmpeg could not encode the requested format.';
      return;
    }

    const outStat = fs.statSync(outputPath);
    job.compressedSizeBytes = outStat.size;
    job.outputPath = outputPath;
    job.progress = 100;
    job.status = 'ready';
    job.stageLabel = 'Compressed & ready to download';
  } catch (err) {
    if (cookieFile) fs.rmSync(cookieFile, { force: true });
    job.status = 'error';
    job.errorCode = 'INTERNAL_ERROR';
    job.stageLabel = 'Compression failed';
    job.error = err instanceof Error ? err.message : 'Unexpected server error during compression.';
  }
}

// Periodic temp cleanup every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    if (now - job.createdAt > JOB_TTL_MS) {
      const dir = path.resolve(TEMP_ROOT, id);
      if (dir.startsWith(path.resolve(TEMP_ROOT) + path.sep)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
      jobs.delete(id);
    }
  }
}, 5 * 60 * 1000).unref();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', hasCookies: Boolean(process.env.YOUTUBE_COOKIES?.trim()) });
  });

  app.post('/api/video-info', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const videoId = extractYouTubeVideoId(rawUrl);
    if (!videoId) {
      res.status(400).json({
        error: 'Please paste a valid YouTube video link (e.g. youtube.com/watch?v=... or youtu.be/...).',
      });
      return;
    }

    const info = await fetchYouTubeMetadata(videoId);
    if (!info) {
      res.status(404).json({
        error: 'Could not load video details from YouTube. Check that the video exists and is public.',
      });
      return;
    }

    res.json(info);
  });

  app.post('/api/compress', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const format = req.body?.format;
    const version = req.body?.version;
    const compressionLevel: CompressionLevel =
      req.body?.compressionLevel === 'high' || req.body?.compressionLevel === 'compact'
        ? req.body.compressionLevel
        : 'balanced';

    const videoId = extractYouTubeVideoId(rawUrl);
    if (!videoId) {
      res.status(400).json({ error: 'Invalid YouTube video URL.' });
      return;
    }

    if (format !== 'mp4' && format !== 'mp3') {
      res.status(400).json({ error: 'Format must be either mp4 or mp3.' });
      return;
    }

    const validVersion =
      format === 'mp4'
        ? MP4_VERSIONS.some((v) => v.id === version)
        : MP3_VERSIONS.some((v) => v.id === version);

    if (!validVersion) {
      res.status(400).json({ error: `Unsupported ${format.toUpperCase()} version selected.` });
      return;
    }

    const activeCount = Array.from(jobs.values()).filter(
      (j) => j.status === 'queued' || j.status === 'fetching' || j.status === 'compressing'
    ).length;

    if (activeCount >= MAX_ACTIVE_JOBS) {
      res.status(429).json({ error: 'Too many active compression jobs. Please wait for one to finish.' });
      return;
    }

    const titleFromClient = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const authorFromClient = typeof req.body?.author === 'string' ? req.body.author.trim().slice(0, 80) : '';
    const durationFromClient = typeof req.body?.durationSeconds === 'number' ? req.body.durationSeconds : 0;

    const jobId = crypto.randomUUID();
    const safeTitle = titleFromClient || `YouTube_${videoId}`;
    const ext = format === 'mp4' ? 'mp4' : 'mp3';

    const job: CompressionJob = {
      id: jobId,
      videoId,
      title: safeTitle,
      author: authorFromClient || 'YouTube Creator',
      format,
      version,
      compressionLevel,
      status: 'queued',
      stageLabel: 'Initializing compression job...',
      progress: 2,
      durationSeconds: durationFromClient,
      originalSizeBytes: null,
      compressedSizeBytes: null,
      downloadFilename: sanitizeFilename(`${safeTitle} (${version})`, ext),
      mimeType: format === 'mp4' ? 'video/mp4' : 'audio/mpeg',
      outputPath: null,
      error: null,
      errorCode: null,
      createdAt: Date.now(),
    };

    jobs.set(jobId, job);

    // Start async compression pipeline
    void runCompressionPipeline(job);

    res.status(202).json({
      jobId: job.id,
      status: job.status,
      progress: job.progress,
      stageLabel: job.stageLabel,
    });
  });

  app.get('/api/jobs/:jobId', (req, res) => {
    const { jobId } = req.params;
    if (!UUID_REGEX.test(jobId)) {
      res.status(400).json({ error: 'Invalid job identifier.' });
      return;
    }

    const job = jobs.get(jobId);
    if (!job) {
      res.status(404).json({ error: 'Compression job not found or expired.' });
      return;
    }

    res.json({
      id: job.id,
      videoId: job.videoId,
      title: job.title,
      author: job.author,
      format: job.format,
      version: job.version,
      compressionLevel: job.compressionLevel,
      status: job.status,
      stageLabel: job.stageLabel,
      progress: job.progress,
      originalSizeBytes: job.originalSizeBytes,
      compressedSizeBytes: job.compressedSizeBytes,
      downloadFilename: job.downloadFilename,
      error: job.error,
      errorCode: job.errorCode,
    });
  });

  app.get('/api/download/:jobId', (req, res) => {
    const { jobId } = req.params;
    if (!UUID_REGEX.test(jobId)) {
      res.status(400).json({ error: 'Invalid download identifier.' });
      return;
    }

    const job = jobs.get(jobId);
    if (!job || job.status !== 'ready' || !job.outputPath) {
      res.status(404).json({ error: 'Compressed file is not ready or has expired.' });
      return;
    }

    const resolvedOutput = path.resolve(job.outputPath);
    const resolvedBase = path.resolve(TEMP_ROOT);
    if (!resolvedOutput.startsWith(resolvedBase + path.sep) || !fs.existsSync(resolvedOutput)) {
      res.status(404).json({ error: 'Compressed file is unavailable.' });
      return;
    }

    const asciiFallback = job.downloadFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', job.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${asciiFallback}"`);
    res.sendFile(resolvedOutput);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StreamPress server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
