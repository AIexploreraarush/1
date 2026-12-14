import { useState, type ClipboardEvent, type FormEvent, type RefObject } from 'react';
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Download,
  Film,
  Loader2,
  Music,
  Shrink,
  X,
} from 'lucide-react';
import type {
  CompressionJobState,
  CompressionLevel,
  FormatKind,
  VideoMetadata,
} from '../types';
import { formatBytes, formatDuration, looksLikeYouTubeUrl } from '../utils/formatters';

interface ConverterWorkbenchProps {
  urlInput: string;
  onUrlInputChange: (value: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  isLoadingInfo: boolean;
  infoError: string | null;
  videoInfo: VideoMetadata | null;
  format: FormatKind;
  selectedVersion: string;
  compressionLevel: CompressionLevel;
  job: CompressionJobState | null;
  onLoadVideo: (urlToLoad?: string) => void;
  onFormatChange: (fmt: FormatKind) => void;
  onVersionChange: (versionId: string) => void;
  onCompressionLevelChange: (level: CompressionLevel) => void;
  onCompress: () => void;
  onClearUrl: () => void;
}

const SAMPLE_VIDEOS = [
  {
    label: 'Me at the zoo (0:19)',
    url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
  },
  {
    label: 'Big Buck Bunny 4K (10:34)',
    url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
  },
];

export function ConverterWorkbench({
  urlInput,
  onUrlInputChange,
  inputRef,
  isLoadingInfo,
  infoError,
  videoInfo,
  format,
  selectedVersion,
  compressionLevel,
  job,
  onLoadVideo,
  onFormatChange,
  onVersionChange,
  onCompressionLevelChange,
  onCompress,
  onClearUrl,
}: ConverterWorkbenchProps) {
  const [imgError, setImgError] = useState(false);
  const [useFallbackImg, setUseFallbackImg] = useState(false);
  const [clipboardNotice, setClipboardNotice] = useState<string | null>(null);

  const isCompressing =
    job !== null &&
    (job.status === 'queued' || job.status === 'fetching' || job.status === 'compressing');
  const isReadyToDownload = job !== null && job.status === 'ready';

  const currentStep = isReadyToDownload ? 3 : videoInfo ? 2 : 1;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setImgError(false);
    setUseFallbackImg(false);
    onLoadVideo();
  };

  const handlePasteEvent = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (pasted && looksLikeYouTubeUrl(pasted)) {
      e.preventDefault();
      onUrlInputChange(pasted.trim());
      setImgError(false);
      setUseFallbackImg(false);
      onLoadVideo(pasted.trim());
    }
  };

  const handleClipboardButton = async () => {
    setClipboardNotice(null);
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setClipboardNotice('Clipboard is empty. Copy a YouTube link first.');
        return;
      }
      onUrlInputChange(text.trim());
      setImgError(false);
      setUseFallbackImg(false);
      if (looksLikeYouTubeUrl(text)) {
        onLoadVideo(text.trim());
      }
    } catch {
      setClipboardNotice('Clipboard access blocked by browser. Paste directly into the box with Ctrl+V / Cmd+V.');
      inputRef.current?.focus();
    }
  };

  const compressionSavingsPct =
    job?.originalSizeBytes && job?.compressedSizeBytes && job.originalSizeBytes > job.compressedSizeBytes
      ? Math.round(((job.originalSizeBytes - job.compressedSizeBytes) / job.originalSizeBytes) * 100)
      : null;

  return (
    <section id="converter" className="pt-8 pb-12">
      <div className="max-w-3xl mb-8">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 text-balance">
          YouTube MP4 &amp; MP3 Compressor
        </h1>
        <p className="mt-2.5 text-base text-slate-600 leading-relaxed max-w-2xl">
          Paste any YouTube video link, switch between MP4 video resolutions or MP3 audio bitrates, press compress, and download your ready file.
        </p>
      </div>

      {/* Three-Step Workflow Strip */}
      <div id="workflow" className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div
          className={`p-4 rounded-xl border transition-colors ${
            currentStep === 1
              ? 'bg-white border-rose-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              01. Paste YouTube Link
            </span>
            {videoInfo && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Loaded</span>
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Insert any watch, shorts, or youtu.be URL.
          </p>
        </div>

        <div
          className={`p-4 rounded-xl border transition-colors ${
            currentStep === 2
              ? 'bg-white border-rose-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              02. Select Version &amp; Compress
            </span>
            {isReadyToDownload && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Compressed</span>
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Choose MP4 or MP3 quality and press Compress.
          </p>
        </div>

        <div
          className={`p-4 rounded-xl border transition-colors ${
            currentStep === 3
              ? 'bg-white border-emerald-400'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              03. Download Ready File
            </span>
            {isReadyToDownload && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ready</span>
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Save the compressed MP4 or MP3 to your device.
          </p>
        </div>
      </div>

      {/* Step 1: URL Input Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 mb-6">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="youtube-url-input" className="sr-only">
              YouTube video link
            </label>
            <input
              ref={inputRef}
              id="youtube-url-input"
              type="url"
              value={urlInput}
              onChange={(e) => onUrlInputChange(e.target.value)}
              onPaste={handlePasteEvent}
              placeholder="https://www.youtube.com/watch?v=..."
              autoComplete="off"
              className="w-full h-12 pl-4 pr-24 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900 focus:ring-1 focus:ring-slate-900 transition-colors"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {urlInput && (
                <button
                  type="button"
                  onClick={onClearUrl}
                  aria-label="Clear link"
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleClipboardButton}
                title="Paste from clipboard"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Paste</span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoadingInfo || !urlInput.trim()}
            className="h-12 px-6 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            {isLoadingInfo ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Loading Video...</span>
              </>
            ) : (
              <span>Load Video</span>
            )}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>Try sample link:</span>
          {SAMPLE_VIDEOS.map((sample, idx) => (
            <span key={sample.url} className="inline-flex items-center gap-3">
              {idx > 0 && <span aria-hidden="true">·</span>}
              <button
                type="button"
                onClick={() => {
                  onUrlInputChange(sample.url);
                  setImgError(false);
                  setUseFallbackImg(false);
                  onLoadVideo(sample.url);
                }}
                className="font-medium text-slate-700 hover:text-rose-600 underline underline-offset-2 transition-colors"
              >
                {sample.label}
              </button>
            </span>
          ))}
        </div>

        {clipboardNotice && (
          <p className="mt-3 text-xs text-amber-700" role="status">
            {clipboardNotice}
          </p>
        )}

        {infoError && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-sm text-rose-900 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{infoError}</span>
          </div>
        )}
      </div>

      {/* Main 2-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column: Video Preview */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          {isLoadingInfo ? (
            <div className="animate-pulse flex flex-col gap-4">
              <div className="aspect-video w-full rounded-lg bg-slate-200" />
              <div className="h-5 w-4/5 rounded bg-slate-200" />
              <div className="h-4 w-1/2 rounded bg-slate-100" />
            </div>
          ) : videoInfo ? (
            <div className="flex flex-col h-full">
              <div className="relative aspect-video w-full rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                {!imgError ? (
                  <img
                    src={useFallbackImg ? videoInfo.fallbackThumbnailUrl : videoInfo.thumbnailUrl}
                    alt={`Thumbnail for ${videoInfo.title}`}
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (!useFallbackImg) {
                        setUseFallbackImg(true);
                      } else {
                        setImgError(true);
                      }
                    }}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-500 p-4 text-center">
                    <Film className="w-8 h-8 mb-2 text-slate-400" aria-hidden="true" />
                    <span className="text-xs font-medium text-slate-600 line-clamp-2">
                      {videoInfo.title}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-4 flex-1 flex flex-col justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 leading-snug text-balance">
                    {videoInfo.title}
                  </h2>

                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                    <span className="font-medium text-slate-800">{videoInfo.author}</span>
                    {videoInfo.durationSeconds > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatDuration(videoInfo.durationSeconds)}
                        </span>
                      </>
                    )}
                    {videoInfo.viewCountText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{videoInfo.viewCountText}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Selected output</span>
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {format.toUpperCase()} · {selectedVersion}
                    {format === 'mp4' ? ` · ${compressionLevel}` : ''}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between">
              <div className="aspect-video w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
                <Film className="w-8 h-8 text-slate-400 mb-2.5" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-800">
                  Video Preview
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-xs">
                  Paste a YouTube video link above to load its thumbnail, title, duration, and downloadable MP4 &amp; MP3 versions.
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Ready for URL input</span>
                <span className="font-mono">MP4 + MP3</span>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Format Switcher, Version Picker, Compress & Download */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            {/* Format Switcher: MP4 vs MP3 */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Format &amp; Version Selection
                </h3>
                <p className="text-xs text-slate-500">
                  Switch between MP4 video and MP3 audio, then pick any version.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Output format"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg self-start"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={format === 'mp4'}
                  onClick={() => onFormatChange('mp4')}
                  disabled={isCompressing}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 ${
                    format === 'mp4'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  } disabled:opacity-60`}
                >
                  <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>MP4 Video</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={format === 'mp3'}
                  onClick={() => onFormatChange('mp3')}
                  disabled={isCompressing}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 ${
                    format === 'mp3'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  } disabled:opacity-60`}
                >
                  <Music className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>MP3 Audio</span>
                </button>
              </div>
            </div>

            {/* Version Grid */}
            {format === 'mp4' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(videoInfo?.mp4Versions ?? [
                    { id: '2160p', label: '2160p 4K UHD', resolution: '3840x2160', height: 2160, codec: 'H.264 / AAC', estimatedSize: '~399 MB', available: true },
                    { id: '1440p', label: '1440p QHD', resolution: '2560x1440', height: 1440, codec: 'H.264 / AAC', estimatedSize: '~205 MB', available: true },
                    { id: '1080p', label: '1080p Full HD', resolution: '1920x1080', height: 1080, codec: 'H.264 / AAC', estimatedSize: '~103 MB', available: true },
                    { id: '720p', label: '720p HD', resolution: '1280x720', height: 720, codec: 'H.264 / AAC', estimatedSize: '~52 MB', available: true },
                    { id: '480p', label: '480p Standard', resolution: '854x480', height: 480, codec: 'H.264 / AAC', estimatedSize: '~28 MB', available: true },
                    { id: '360p', label: '360p Compact', resolution: '640x360', height: 360, codec: 'H.264 / AAC', estimatedSize: '~15 MB', available: true },
                  ]).map((v) => {
                    const active = selectedVersion === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={isCompressing}
                        onClick={() => onVersionChange(v.id)}
                        className={`p-3 rounded-lg border text-left transition-all ${
                          active
                            ? 'border-rose-600 bg-rose-50/60'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                        } disabled:opacity-60`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
                            {v.id}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                            {v.estimatedSize}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-slate-600 truncate">
                          {v.resolution}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Compression Profile */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-medium text-slate-700">
                    Compression Strength
                  </span>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg self-start">
                    {(
                      [
                        { id: 'high', label: 'High Quality' },
                        { id: 'balanced', label: 'Balanced' },
                        { id: 'compact', label: 'Max Compression' },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isCompressing}
                        onClick={() => onCompressionLevelChange(preset.id)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          compressionLevel === preset.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        } disabled:opacity-60`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(videoInfo?.mp3Versions ?? [
                  { id: '320k', label: '320 kbps Studio', bitrateKbps: 320, codec: 'MP3 CBR', sampleRate: '44.1 kHz', estimatedSize: '~7.2 MB' },
                  { id: '256k', label: '256 kbps High', bitrateKbps: 256, codec: 'MP3 CBR', sampleRate: '44.1 kHz', estimatedSize: '~5.8 MB' },
                  { id: '192k', label: '192 kbps Standard', bitrateKbps: 192, codec: 'MP3 CBR', sampleRate: '44.1 kHz', estimatedSize: '~4.3 MB' },
                  { id: '128k', label: '128 kbps Compact', bitrateKbps: 128, codec: 'MP3 CBR', sampleRate: '44.1 kHz', estimatedSize: '~2.9 MB' },
                  { id: '96k', label: '96 kbps Voice Lite', bitrateKbps: 96, codec: 'MP3 CBR', sampleRate: '44.1 kHz', estimatedSize: '~2.2 MB' },
                ]).map((v) => {
                  const active = selectedVersion === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={isCompressing}
                      onClick={() => onVersionChange(v.id)}
                      className={`p-3 rounded-lg border text-left transition-all ${
                        active
                          ? 'border-rose-600 bg-rose-50/60'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      } disabled:opacity-60`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
                          {v.label}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                          {v.estimatedSize}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        {v.codec} · {v.sampleRate}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Step 2 (Compress) & Step 3 (Download) Controls */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            {/* Progress / Status Area */}
            {job && job.status !== 'idle' && (
              <div className="space-y-2">
                {job.status === 'error' ? (
                  <div
                    role="alert"
                    className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-900 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-semibold">{job.stageLabel}</p>
                      <p className="text-rose-800 leading-relaxed">{job.error}</p>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-medium text-slate-800 truncate">
                        {job.stageLabel}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 shrink-0">
                        {job.progress}%
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${
                          job.status === 'ready' ? 'bg-emerald-600' : 'bg-rose-600'
                        }`}
                        style={{ width: `${job.progress}%` }}
                      />
                    </div>
                    {job.status === 'ready' && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                        {job.originalSizeBytes && (
                          <span>
                            Source: <strong className="font-mono text-slate-800">{formatBytes(job.originalSizeBytes)}</strong>
                          </span>
                        )}
                        {job.compressedSizeBytes && (
                          <span>
                            Compressed: <strong className="font-mono text-emerald-700">{formatBytes(job.compressedSizeBytes)}</strong>
                          </span>
                        )}
                        {compressionSavingsPct !== null && compressionSavingsPct > 0 && (
                          <span className="font-medium text-emerald-700">
                            {compressionSavingsPct}% smaller
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Step 2 Button: Press Compress */}
              <button
                type="button"
                onClick={onCompress}
                disabled={!videoInfo || isCompressing}
                className="h-12 px-5 rounded-lg text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
              >
                {isCompressing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Compressing {format.toUpperCase()}...</span>
                  </>
                ) : (
                  <>
                    <Shrink className="w-4 h-4" aria-hidden="true" />
                    <span>
                      Compress {format.toUpperCase()} ({selectedVersion})
                    </span>
                  </>
                )}
              </button>

              {/* Step 3 Button: Press Download */}
              {isReadyToDownload && job ? (
                <a
                  href={`/api/download/${job.id}`}
                  download={job.downloadFilename}
                  className="h-12 px-5 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download {format.toUpperCase()}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="h-12 px-5 rounded-lg text-sm font-semibold text-slate-400 bg-slate-100 border border-slate-200 cursor-not-allowed inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download (Compress First)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
