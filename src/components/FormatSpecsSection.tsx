import { useState } from 'react';
import type { FormatKind } from '../types';

interface FormatSpecRow {
  format: FormatKind;
  versionId: string;
  label: string;
  spec: string;
  codec: string;
  estPer3Min: string;
  recommendedFor: string;
}

const FORMAT_SPEC_ROWS: FormatSpecRow[] = [
  {
    format: 'mp4',
    versionId: '2160p',
    label: '2160p 4K UHD',
    spec: '3840 x 2160 px',
    codec: 'H.264 + AAC 192k',
    estPer3Min: '~399 MB',
    recommendedFor: 'Large displays & archival masters',
  },
  {
    format: 'mp4',
    versionId: '1440p',
    label: '1440p QHD',
    spec: '2560 x 1440 px',
    codec: 'H.264 + AAC 128k',
    estPer3Min: '~205 MB',
    recommendedFor: 'Desktop editing & sharp screen recordings',
  },
  {
    format: 'mp4',
    versionId: '1080p',
    label: '1080p Full HD',
    spec: '1920 x 1080 px',
    codec: 'H.264 + AAC 128k',
    estPer3Min: '~103 MB',
    recommendedFor: 'Standard HD playback & presentations',
  },
  {
    format: 'mp4',
    versionId: '720p',
    label: '720p HD',
    spec: '1280 x 720 px',
    codec: 'H.264 + AAC 128k',
    estPer3Min: '~52 MB',
    recommendedFor: 'Fast sharing & mobile viewing',
  },
  {
    format: 'mp4',
    versionId: '480p',
    label: '480p Standard',
    spec: '854 x 480 px',
    codec: 'H.264 + AAC 96k',
    estPer3Min: '~28 MB',
    recommendedFor: 'Bandwidth-saving video playback',
  },
  {
    format: 'mp4',
    versionId: '360p',
    label: '360p Compact',
    spec: '640 x 360 px',
    codec: 'H.264 + AAC 96k',
    estPer3Min: '~15 MB',
    recommendedFor: 'Minimal file size & quick messaging',
  },
  {
    format: 'mp3',
    versionId: '320k',
    label: '320 kbps Studio',
    spec: '320 kbps · 44.1 kHz',
    codec: 'LAME MP3 CBR',
    estPer3Min: '~7.2 MB',
    recommendedFor: 'Studio listening & high-fidelity music',
  },
  {
    format: 'mp3',
    versionId: '256k',
    label: '256 kbps High',
    spec: '256 kbps · 44.1 kHz',
    codec: 'LAME MP3 CBR',
    estPer3Min: '~5.8 MB',
    recommendedFor: 'Music libraries & clean vocal clarity',
  },
  {
    format: 'mp3',
    versionId: '192k',
    label: '192 kbps Standard',
    spec: '192 kbps · 44.1 kHz',
    codec: 'LAME MP3 CBR',
    estPer3Min: '~4.3 MB',
    recommendedFor: 'Balanced music & everyday listening',
  },
  {
    format: 'mp3',
    versionId: '128k',
    label: '128 kbps Compact',
    spec: '128 kbps · 44.1 kHz',
    codec: 'LAME MP3 CBR',
    estPer3Min: '~2.9 MB',
    recommendedFor: 'Lectures, interviews & portable storage',
  },
  {
    format: 'mp3',
    versionId: '96k',
    label: '96 kbps Voice Lite',
    spec: '96 kbps · 44.1 kHz',
    codec: 'LAME MP3 CBR',
    estPer3Min: '~2.2 MB',
    recommendedFor: 'Podcasts, speech & ultra-light downloads',
  },
];

interface FormatSpecsSectionProps {
  activeFormat: FormatKind;
  activeVersion: string;
  onSelectFormatVersion: (format: FormatKind, versionId: string) => void;
}

export function FormatSpecsSection({
  activeFormat,
  activeVersion,
  onSelectFormatVersion,
}: FormatSpecsSectionProps) {
  const [filter, setFilter] = useState<'all' | FormatKind>('all');

  const rows =
    filter === 'all'
      ? FORMAT_SPEC_ROWS
      : FORMAT_SPEC_ROWS.filter((r) => r.format === filter);

  return (
    <section id="formats" className="py-12 border-t border-slate-200">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Supported MP4 &amp; MP3 Versions
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Select any video resolution or audio bitrate before compressing. Click a row to apply it to the converter.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Versions
          </button>
          <button
            type="button"
            onClick={() => setFilter('mp4')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filter === 'mp4'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            MP4 Video
          </button>
          <button
            type="button"
            onClick={() => setFilter('mp3')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filter === 'mp3'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            MP3 Audio
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4">Version</th>
                <th className="py-3 px-4">Resolution / Bitrate</th>
                <th className="py-3 px-4">Codec Profile</th>
                <th className="py-3 px-4 text-right">Est. Size (3 min)</th>
                <th className="py-3 px-4">Best For</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rows.map((row) => {
                const isSelected = activeFormat === row.format && activeVersion === row.versionId;
                return (
                  <tr
                    key={`${row.format}-${row.versionId}`}
                    className={`transition-colors ${
                      isSelected ? 'bg-rose-50/50' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700">
                      {row.format.toUpperCase()}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {row.spec}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {row.codec}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 text-right whitespace-nowrap">
                      {row.estPer3Min}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {row.recommendedFor}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectFormatVersion(row.format, row.versionId)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        {isSelected ? 'Selected' : 'Use Version'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
