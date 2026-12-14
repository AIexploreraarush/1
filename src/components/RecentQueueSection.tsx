import { Download, RotateCcw, Trash2 } from 'lucide-react';
import type { HistoryItem } from '../types';
import { formatBytes } from '../utils/formatters';

interface RecentQueueSectionProps {
  items: HistoryItem[];
  onLoadUrl: (url: string) => void;
  onClearHistory: () => void;
}

export function RecentQueueSection({
  items,
  onLoadUrl,
  onClearHistory,
}: RecentQueueSectionProps) {
  return (
    <section id="queue" className="py-12 border-t border-slate-200">
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Recent Compressed Downloads
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Files compressed in this browser session stay ready for quick re-download for up to 30 minutes.
          </p>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear List</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            No compressed files yet
          </p>
          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
            Paste a YouTube link above, select an MP4 or MP3 version, and press Compress to see your completed downloads here.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Video</th>
                  <th className="py-3 px-4">Version</th>
                  <th className="py-3 px-4 text-right">Compressed Size</th>
                  <th className="py-3 px-4">Completed</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 truncate max-w-xs sm:max-w-sm">
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 truncate max-w-xs">
                        {item.author}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {item.format.toUpperCase()} · {item.version}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 text-right whitespace-nowrap">
                      {formatBytes(item.compressedSizeBytes)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onLoadUrl(item.canonicalUrl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Load</span>
                        </button>
                        <a
                          href={`/api/download/${item.jobId}`}
                          download
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3 h-3" aria-hidden="true" />
                          <span>Download</span>
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
