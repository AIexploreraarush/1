export type FormatKind = 'mp4' | 'mp3';
export type CompressionLevel = 'high' | 'balanced' | 'compact';
export type JobStatus = 'idle' | 'queued' | 'fetching' | 'compressing' | 'ready' | 'error';

export interface Mp4VersionOption {
  id: string;
  label: string;
  resolution: string;
  height: number;
  codec: string;
  estimatedSize: string;
  available: boolean;
}

export interface Mp3VersionOption {
  id: string;
  label: string;
  bitrateKbps: number;
  codec: string;
  sampleRate: string;
  estimatedSize: string;
}

export interface VideoMetadata {
  videoId: string;
  canonicalUrl: string;
  title: string;
  author: string;
  viewCountText: string | null;
  durationSeconds: number;
  thumbnailUrl: string;
  fallbackThumbnailUrl: string;
  mp4Versions: Mp4VersionOption[];
  mp3Versions: Mp3VersionOption[];
}

export interface CompressionJobState {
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
  originalSizeBytes: number | null;
  compressedSizeBytes: number | null;
  downloadFilename: string;
  error: string | null;
  errorCode: string | null;
}

export interface HistoryItem {
  id: string;
  jobId: string;
  videoId: string;
  canonicalUrl: string;
  title: string;
  author: string;
  format: FormatKind;
  version: string;
  compressedSizeBytes: number | null;
  createdAt: string;
}
