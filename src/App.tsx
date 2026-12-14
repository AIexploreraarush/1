import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from './components/Header';
import { ConverterWorkbench } from './components/ConverterWorkbench';
import { FormatSpecsSection } from './components/FormatSpecsSection';
import { RecentQueueSection } from './components/RecentQueueSection';
import type {
  CompressionJobState,
  CompressionLevel,
  FormatKind,
  HistoryItem,
  VideoMetadata,
} from './types';

const HISTORY_STORAGE_KEY = 'streampress_recent_history_v1';

export default function App() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [isLoadingInfo, setIsLoadingInfo] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [videoInfo, setVideoInfo] = useState<VideoMetadata | null>(null);

  const [format, setFormat] = useState<FormatKind>('mp4');
  const [mp4Version, setMp4Version] = useState<string>('1080p');
  const [mp3Version, setMp3Version] = useState<string>('192k');
  const [compressionLevel, setCompressionLevel] = useState<CompressionLevel>('balanced');

  const [job, setJob] = useState<CompressionJobState | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
    } catch {
      return [];
    }
  });

  const selectedVersion = format === 'mp4' ? mp4Version : mp3Version;

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const handleLoadVideo = useCallback(async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? urlInput).trim();
    if (!targetUrl) return;

    setIsLoadingInfo(true);
    setInfoError(null);
    setJob(null);

    try {
      const res = await fetch('/api/video-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVideoInfo(null);
        setInfoError(data.error || 'Could not load YouTube video details.');
        return;
      }
      setVideoInfo(data as VideoMetadata);
    } catch {
      setVideoInfo(null);
      setInfoError('Network error while connecting to YouTube metadata service.');
    } finally {
      setIsLoadingInfo(false);
    }
  }, [urlInput]);

  const handleFormatChange = (nextFormat: FormatKind) => {
    if (nextFormat === format) return;
    setFormat(nextFormat);
    setJob(null);
  };

  const handleVersionChange = (nextVersion: string) => {
    if (format === 'mp4') {
      setMp4Version(nextVersion);
    } else {
      setMp3Version(nextVersion);
    }
    setJob(null);
  };

  const handleCompressionLevelChange = (nextLevel: CompressionLevel) => {
    setCompressionLevel(nextLevel);
    setJob(null);
  };

  const handleSelectFromMatrix = (nextFormat: FormatKind, versionId: string) => {
    setFormat(nextFormat);
    if (nextFormat === 'mp4') {
      setMp4Version(versionId);
    } else {
      setMp3Version(versionId);
    }
    setJob(null);
    document.getElementById('converter')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCompress = async () => {
    if (!videoInfo) return;

    setJob({
      id: '',
      videoId: videoInfo.videoId,
      title: videoInfo.title,
      author: videoInfo.author,
      format,
      version: selectedVersion,
      compressionLevel,
      status: 'queued',
      stageLabel: 'Starting compression job...',
      progress: 2,
      originalSizeBytes: null,
      compressedSizeBytes: null,
      downloadFilename: '',
      error: null,
      errorCode: null,
    });

    try {
      const res = await fetch('/api/compress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: videoInfo.canonicalUrl,
          format,
          version: selectedVersion,
          compressionLevel,
          title: videoInfo.title,
          author: videoInfo.author,
          durationSeconds: videoInfo.durationSeconds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setJob((prev) =>
          prev
            ? {
                ...prev,
                status: 'error',
                stageLabel: 'Could not start compression',
                error: data.error || 'Server rejected compression request.',
              }
            : null
        );
        return;
      }

      setJob((prev) =>
        prev
          ? {
              ...prev,
              id: data.jobId,
              status: data.status,
              progress: data.progress,
              stageLabel: data.stageLabel,
            }
          : null
      );
    } catch {
      setJob((prev) =>
        prev
          ? {
              ...prev,
              status: 'error',
              stageLabel: 'Connection error',
              error: 'Failed to reach the compression server.',
            }
          : null
      );
    }
  };

  // Poll active job progress
  useEffect(() => {
    if (!job?.id) return;
    if (job.status === 'ready' || job.status === 'error' || job.status === 'idle') {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/jobs/${job.id}`);
        if (!res.ok) return;
        const updated = (await res.json()) as CompressionJobState;
        if (cancelled) return;
        setJob(updated);

        if (updated.status === 'ready') {
          setHistory((prev) => {
            if (prev.some((item) => item.jobId === updated.id)) return prev;
            const entry: HistoryItem = {
              id: `${updated.id}-${Date.now()}`,
              jobId: updated.id,
              videoId: updated.videoId,
              canonicalUrl: `https://www.youtube.com/watch?v=${updated.videoId}`,
              title: updated.title,
              author: updated.author,
              format: updated.format,
              version: updated.version,
              compressedSizeBytes: updated.compressedSizeBytes,
              createdAt: new Date().toISOString(),
            };
            return [entry, ...prev].slice(0, 12);
          });
        }
      } catch {
        // Keep polling on transient network blip
      }
    };

    const timer = setInterval(() => {
      void poll();
    }, 650);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [job?.id, job?.status]);

  const handleClearOrNew = () => {
    setUrlInput('');
    setVideoInfo(null);
    setInfoError(null);
    setJob(null);
    inputRef.current?.focus();
    document.getElementById('converter')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header onNewVideo={handleClearOrNew} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-6">
        <ConverterWorkbench
          urlInput={urlInput}
          onUrlInputChange={setUrlInput}
          inputRef={inputRef}
          isLoadingInfo={isLoadingInfo}
          infoError={infoError}
          videoInfo={videoInfo}
          format={format}
          selectedVersion={selectedVersion}
          compressionLevel={compressionLevel}
          job={job}
          onLoadVideo={handleLoadVideo}
          onFormatChange={handleFormatChange}
          onVersionChange={handleVersionChange}
          onCompressionLevelChange={handleCompressionLevelChange}
          onCompress={handleCompress}
          onClearUrl={handleClearOrNew}
        />

        <FormatSpecsSection
          activeFormat={format}
          activeVersion={selectedVersion}
          onSelectFormatVersion={handleSelectFromMatrix}
        />

        <RecentQueueSection
          items={history}
          onLoadUrl={(url) => {
            setUrlInput(url);
            void handleLoadVideo(url);
            document.getElementById('converter')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onClearHistory={() => setHistory([])}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>StreamPress · YouTube MP4 &amp; MP3 Media Compressor</span>
          <span>Download content only with permission or under applicable copyright licenses.</span>
        </div>
      </footer>
    </div>
  );
}
