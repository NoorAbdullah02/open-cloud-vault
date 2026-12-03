'use client';

import { useEffect, useState, useRef, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  HardDrive,
  Folder as FolderIcon,
  FileText,
  Image as ImageIcon,
  Camera,
  Video,
  Music,
  Archive,
  Star,
  Trash2,
  Clock,
  Search,
  Upload,
  FolderPlus,
  LayoutGrid,
  List,
  Sun,
  Moon,
  LogOut,
  Shield,
  Database,
  Download,
  Eye,
  Edit3,
  RotateCcw,
  Command,
  X,
  Check,
  Loader2,
  Menu,
  ChevronRight,
  ChevronLeft,
  Send,
  Smartphone,
  Cloud,
  Sparkles,
  Lock,
  Unlock,
  History,
  Share2,
  Copy,
  Link2,
  ArrowLeft,
  ArrowUpDown,
  Info,
  Keyboard,
  Filter,
  Presentation,
  FileSpreadsheet,
  AlertCircle,
  AlertTriangle,
  Layers,
  CheckSquare,
  MinusSquare,
  Square,
  MoreVertical,
  MessageCircle,
  Mail,
  Play,
  QrCode,
  Printer,
  Music2,
  Apple,
  RefreshCw,
  Laptop,
  Terminal,
  ExternalLink,
  Globe,
  PanelLeft,
  PanelLeftClose,
  Columns2,
} from 'lucide-react';
import {
  apiFetch,
  clearStoredTokens,
  fetchAuthorizedBlobUrl,
  fetchPosterBlobUrl,
  getApiUrl,
  getStoredTokens,
  uploadFileWithProgress,
  UploadProgressInfo,
} from '@/lib/api';
import PdfViewer from '@/components/PdfViewer';
import DocxViewer from '@/components/DocxViewer';
import PptxViewer from '@/components/PptxViewer';
import ZoomableImage from '@/components/ZoomableImage';
import CustomVideoPlayer from '@/components/CustomVideoPlayer';
import AudioPlayerBar, { AudioTrack } from '@/components/AudioPlayerBar';
import ZipViewer from '@/components/ZipViewer';
import CodeViewer from '@/components/CodeViewer';
import TextEditorViewer from '@/components/TextEditorViewer';
import SpotlightPalette from '@/components/SpotlightPalette';
import ThreeConstellationBackground from '@/components/ThreeConstellationBackground';
import VaultHealthBanner from '@/components/VaultHealthBanner';
import {
  savePendingUpload,
  removePendingUpload,
  getPendingUploads,
  clearPendingUploads,
  PendingUploadItem,
} from '@/lib/upload-queue';

type ViewMode = 'my-drive' | 'recent' | 'starred' | 'photos' | 'videos' | 'documents' | 'trash' | 'vault' | 'camera' | 'camera-uploads';

function formatBytes(bytesStr: string | number) {
  const bytes = Number(bytesStr || 0);
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

function formatDateTime(iso?: string) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function isPrintableFile(file: any): boolean {
  if (!file) return false;
  const mime = (file.mimeType || '').toLowerCase();
  const ext = (file.extension || file.name?.split('.').pop() || '').toLowerCase().replace(/^\./, '').trim();
  if (
    mime.startsWith('video/') ||
    mime.startsWith('audio/') ||
    mime.includes('zip') ||
    mime.includes('tar') ||
    mime.includes('compressed') ||
    mime.includes('archive') ||
    ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', '3gp', 'flv', 'wmv', 'ts', 'ogv', 'mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'opus', 'wma', 'zip', 'rar', '7z', 'tar', 'gz', 'iso'].includes(ext)
  ) {
    return false;
  }
  return true;
}

function getFileVisual(mime: string, extension?: string, name?: string) {
  const ext = (extension || name?.split('.').pop() || '').toLowerCase().replace(/^\./, '').trim();
  const m = (mime || '').toLowerCase();
  const isVideo = m.startsWith('video/') || ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv', '3gp', 'wmv', 'flv', 'ts'].includes(ext);
  const isAudio = m.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'wma'].includes(ext);
  const isImage = m.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico', 'tiff'].includes(ext);

  if (isImage) {
    return {
      icon: <ImageIcon className="w-6 h-6 text-sky-600 dark:text-sky-400" />,
      bg: 'bg-sky-50 dark:bg-sky-500/10',
      badge: 'Image',
    };
  }
  if (isVideo) {
    return {
      icon: <Video className="w-6 h-6 text-purple-600 dark:text-purple-400" />,
      bg: 'bg-purple-50 dark:bg-purple-500/10',
      badge: 'Video',
    };
  }
  if (isAudio) {
    return {
      icon: <Music className="w-6 h-6 text-pink-600 dark:text-pink-400" />,
      bg: 'bg-pink-50 dark:bg-pink-500/10',
      badge: 'Audio',
    };
  }
  if (
    m.includes('presentation') ||
    m.includes('powerpoint') ||
    ext === 'pptx' ||
    ext === 'ppt'
  ) {
    return {
      icon: <Presentation className="w-6 h-6 text-orange-600 dark:text-orange-400" />,
      bg: 'bg-orange-50 dark:bg-orange-500/10',
      badge: 'Presentation',
    };
  }
  if (
    m.includes('word') ||
    m.includes('wordprocessingml') ||
    ext === 'docx' ||
    ext === 'doc'
  ) {
    return {
      icon: <FileText className="w-6 h-6 text-blue-600 dark:text-blue-400" />,
      bg: 'bg-blue-50 dark:bg-blue-500/10',
      badge: 'Word Document',
    };
  }
  if (
    m.includes('spreadsheet') ||
    m.includes('excel') ||
    ext === 'xlsx' ||
    ext === 'xls' ||
    ext === 'csv'
  ) {
    return {
      icon: <FileSpreadsheet className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />,
      bg: 'bg-emerald-50 dark:bg-emerald-500/10',
      badge: 'Spreadsheet',
    };
  }
  if (
    m.includes('zip') ||
    m.includes('tar') ||
    m.includes('rar') ||
    m.includes('7z') ||
    ext === 'zip' ||
    ext === 'rar' ||
    ext === 'tar' ||
    ext === 'gz'
  ) {
    return {
      icon: <Archive className="w-6 h-6 text-amber-600 dark:text-amber-400" />,
      bg: 'bg-amber-50 dark:bg-amber-500/10',
      badge: 'Archive',
    };
  }
  if (m.includes('pdf') || ext === 'pdf') {
    return {
      icon: <FileText className="w-6 h-6 text-rose-600 dark:text-rose-400" />,
      bg: 'bg-rose-50 dark:bg-rose-500/10',
      badge: 'PDF',
    };
  }
  return {
    icon: <FileText className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />,
    bg: 'bg-indigo-50 dark:bg-indigo-500/10',
    badge: 'Document',
  };
}

interface DocCardPreview {
  type: 'pptx' | 'docx';
  thumbUrl?: string;
  title?: string;
  snippet?: string;
}

function extractParagraphs(xml: string): string[] {
  const pBlocks = xml.split(/<\/?(?:[a-zA-Z0-9]+:)?p[ >]/i);
  const result: string[] = [];
  for (const block of pBlocks) {
    const matches = [
      ...block.matchAll(/<(?:[a-zA-Z0-9]+:)?t[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9]+:)?t>/gi),
    ];
    if (matches.length > 0) {
      const text = matches
        .map((m) =>
          m[1]
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/&apos;/g, "'"),
        )
        .join('')
        .trim();
      if (text) result.push(text);
    }
  }
  return result;
}

const thumbnailCache = new Map<string, string>();
const posterCache = new Map<string, string>();
const textSnippetCache = new Map<string, string>();
const docPreviewCache = new Map<string, DocCardPreview>();
const driveViewCache = new Map<string, { folders: any[]; files: any[]; breadcrumbs: any[] }>();

function cleanTitleFromFileName(name?: string): string {
  if (!name) return '';
  const withoutExt = name.replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt.replace(/[_-]+/g, ' ').trim();
  // Capitalize words cleanly
  return cleaned
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function playUploadSuccessChime() {
  try {
    if (typeof window === 'undefined') return;
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    // Tone 1: C5 (523.25 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(523.25, now);
    gain1.gain.setValueAtTime(0.12, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.3);

    // Tone 2: G5 (783.99 Hz) for an uplifting completion chime
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(783.99, now + 0.09);
    gain2.gain.setValueAtTime(0.14, now + 0.09);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.09);
    osc2.stop(now + 0.45);
  } catch {}
}

function notifyUploadComplete(fileName: string, isDeduplicated?: boolean) {
  playUploadSuccessChime();
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') {
      try {
        new Notification('NOOR DRIVE', {
          body: isDeduplicated
            ? `⚡ Instant upload: "${fileName}" (deduplicated)!`
            : `✅ Upload complete: "${fileName}" saved to NOOR DRIVE!`,
          icon: '/favicon.ico',
        });
      } catch {}
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }
}

function FileThumbnail({
  fileId,
  mimeType,
  extension,
  fileName,
  fallbackIcon,
  hasPoster,
}: {
  fileId: string;
  mimeType: string;
  extension?: string;
  fileName?: string;
  fallbackIcon: React.ReactNode;
  hasPoster?: boolean;
}) {
  const [src, setSrc] = useState<string | null>(thumbnailCache.get(fileId) || null);
  const [poster, setPoster] = useState<string | null>(posterCache.get(fileId) || null);
  const [snippet, setSnippet] = useState<string | null>(textSnippetCache.get(fileId) || null);
  const [docPreview, setDocPreview] = useState<DocCardPreview | null>(
    docPreviewCache.get(fileId) || null,
  );
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfReady, setPdfReady] = useState(false);

  const ext = (extension || fileName?.split('.').pop() || '').toLowerCase().replace(/^\./, '').trim();
  const m = (mimeType || '').toLowerCase();
  const isText =
    m.startsWith('text/') ||
    ['md', 'txt', 'json', 'csv', 'log', 'ts', 'js', 'py', 'html', 'css', 'sql', 'xml', 'yaml', 'yml'].includes(ext);
  const isPdf = m.includes('pdf') || ext === 'pdf';
  const isPptx =
    m.includes('presentation') ||
    m.includes('powerpoint') ||
    ext === 'pptx' ||
    ext === 'ppt';
  const isDocx =
    m.includes('word') ||
    m.includes('wordprocessingml') ||
    ext === 'docx' ||
    ext === 'doc';
  const isSpreadsheet =
    m.includes('spreadsheet') ||
    m.includes('excel') ||
    ext === 'xlsx' ||
    ext === 'xls' ||
    ext === 'csv';
  const isVideo = m.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', 'ogv', '3gp', 'wmv', 'flv', 'ts'].includes(ext);
  const isAudio = m.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'flac', 'aac', 'ogg', 'opus', 'wma'].includes(ext);

  // Video poster frame (extracted server-side on upload).
  useEffect(() => {
    if (!isVideo || !hasPoster) return;
    if (posterCache.has(fileId)) {
      setPoster(posterCache.get(fileId)!);
      return;
    }
    let cancelled = false;
    fetchPosterBlobUrl(fileId)
      .then((url) => {
        if (!url) return;
        posterCache.set(fileId, url);
        if (!cancelled) setPoster(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [fileId, isVideo, hasPoster]);

  useEffect(() => {
    if (!mimeType.startsWith('image/') && !isText && !isPdf && !isPptx && !isDocx) return;

    if (thumbnailCache.has(fileId)) {
      setSrc(thumbnailCache.get(fileId)!);
      return;
    }
    if (textSnippetCache.has(fileId)) {
      setSnippet(textSnippetCache.get(fileId)!);
      return;
    }
    if (docPreviewCache.has(fileId)) {
      setDocPreview(docPreviewCache.get(fileId)!);
      return;
    }

    let cancelled = false;
    fetchAuthorizedBlobUrl(fileId)
      .then(async (url) => {
        if (isText) {
          const res = await fetch(url);
          const txt = (await res.text()).slice(0, 320);
          URL.revokeObjectURL(url);
          textSnippetCache.set(fileId, txt);
          if (!cancelled) setSnippet(txt);
        } else if (isPptx) {
          try {
            const buf = await (await fetch(url)).arrayBuffer();
            const JSZip = (await import('jszip')).default;
            const zip = await JSZip.loadAsync(buf);
            const thumb = zip.file('docProps/thumbnail.jpeg') || zip.file('docProps/thumbnail.png');
            if (thumb) {
              const b = await thumb.async('blob');
              const tUrl = URL.createObjectURL(b);
              const data: DocCardPreview = { type: 'pptx', thumbUrl: tUrl };
              docPreviewCache.set(fileId, data);
              if (!cancelled) setDocPreview(data);
            } else if (zip.file('ppt/slides/slide1.xml')) {
              const xml = await zip.files['ppt/slides/slide1.xml'].async('string');
              const lines = extractParagraphs(xml);
              const title = lines.length > 0 ? lines[0] : 'Slide 1';
              const snippet = lines.length > 1 ? lines.slice(1).join(' • ') : '';
              const data: DocCardPreview = { type: 'pptx', title, snippet };
              docPreviewCache.set(fileId, data);
              if (!cancelled) setDocPreview(data);
            }
          } catch {}
          URL.revokeObjectURL(url);
        } else if (isDocx) {
          try {
            const buf = await (await fetch(url)).arrayBuffer();
            const JSZip = (await import('jszip')).default;
            const zip = await JSZip.loadAsync(buf);
            const thumb = zip.file('docProps/thumbnail.jpeg') || zip.file('docProps/thumbnail.png');
            if (thumb) {
              const b = await thumb.async('blob');
              const tUrl = URL.createObjectURL(b);
              const data: DocCardPreview = { type: 'docx', thumbUrl: tUrl };
              docPreviewCache.set(fileId, data);
              if (!cancelled) setDocPreview(data);
            } else if (zip.file('word/document.xml')) {
              const xml = await zip.files['word/document.xml'].async('string');
              const lines = extractParagraphs(xml);
              const title = lines.length > 0 ? lines[0] : 'Word Document';
              const snippet = lines.length > 1 ? lines.slice(1).join(' • ') : '';
              const data: DocCardPreview = { type: 'docx', title, snippet };
              docPreviewCache.set(fileId, data);
              if (!cancelled) setDocPreview(data);
            }
          } catch {}
          URL.revokeObjectURL(url);
        } else {
          thumbnailCache.set(fileId, url);
          if (!cancelled) setSrc(url);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [fileId, mimeType, extension, isText, isPdf, isPptx, isDocx]);

  useEffect(() => {
    if (!isPdf || !src || !pdfCanvasRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
        const buf = await (await fetch(src)).arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
        if (cancelled || !pdfCanvasRef.current) return;
        const page = await pdf.getPage(1);
        const vp1 = page.getViewport({ scale: 1 });
        const scale = 320 / vp1.width;
        const viewport = page.getViewport({ scale });
        const canvas = pdfCanvasRef.current;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await page.render({ canvasContext: ctx, viewport }).promise;
          if (!cancelled) setPdfReady(true);
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [isPdf, src]);

  if (src && mimeType.startsWith('image/')) {
    return (
      <img
        src={src}
        alt=""
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
      />
    );
  }

  if (docPreview?.thumbUrl) {
    return (
      <img
        src={docPreview.thumbUrl}
        alt=""
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
      />
    );
  }

  // 1. PowerPoint / Presentation Preview Card
  if (isPptx) {
    const title = cleanTitleFromFileName(fileName) || docPreview?.title || 'PowerPoint Presentation';
    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950/40 text-white p-3 flex flex-col justify-between overflow-hidden select-none border-b-2 border-orange-500 shadow-inner">
        <div className="flex items-center justify-between">
          <span className="px-1.5 py-0.5 rounded bg-orange-500/25 text-orange-400 font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 shadow-xs border border-orange-500/30">
            <Presentation className="w-2.5 h-2.5" /> SLIDE 1
          </span>
          <span className="text-[9px] text-slate-400 font-mono font-medium">16:9 HD</span>
        </div>
        <div className="my-auto py-1 min-w-0 w-full">
          <p className="text-xs font-bold text-white truncate block w-full leading-tight">
            {title}
          </p>
          {docPreview?.snippet ? (
            <p className="text-[10px] text-slate-300 line-clamp-2 mt-1 leading-snug">
              {docPreview.snippet}
            </p>
          ) : (
            <div className="space-y-1 mt-1.5 opacity-75">
              <div className="flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
                <div className="h-1.5 w-3/4 rounded bg-white/30" />
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />
                <div className="h-1.5 w-1/2 rounded bg-white/20" />
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between text-[8px] text-slate-400 border-t border-white/10 pt-1">
          <span className="text-orange-400 font-medium">PowerPoint Slide</span>
          <span>Open</span>
        </div>
      </div>
    );
  }

  // 2. Word Document Preview Card
  if (isDocx) {
    const title = cleanTitleFromFileName(fileName) || docPreview?.title || 'Word Document';
    return (
      <div className="w-full h-full bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 p-3 flex flex-col justify-between overflow-hidden select-none border-b-2 border-blue-500 shadow-inner">
        <div className="flex items-center justify-between">
          <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400 font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 shadow-xs border border-blue-500/20">
            <FileText className="w-2.5 h-2.5" /> DOCX
          </span>
          <span className="text-[9px] text-slate-400 font-mono">Page 1</span>
        </div>
        <div className="my-auto py-1 min-w-0 w-full">
          <p className="text-xs font-bold text-slate-900 dark:text-white truncate block w-full leading-tight">
            {title}
          </p>
          {docPreview?.snippet ? (
            <p className="text-[10px] text-slate-600 dark:text-slate-400 line-clamp-2 mt-1 leading-snug">
              {docPreview.snippet}
            </p>
          ) : (
            <div className="space-y-1.5 mt-1.5 opacity-60">
              <div className="h-1.5 w-5/6 rounded bg-slate-300 dark:bg-slate-700" />
              <div className="h-1.5 w-full rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-1.5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          )}
        </div>
        <div className="flex items-center justify-between text-[8px] text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-1">
          <span className="text-blue-500 font-medium">Word Document</span>
          <span>Open</span>
        </div>
      </div>
    );
  }

  // 3. PDF Document Preview Card
  if (isPdf) {
    const title = cleanTitleFromFileName(fileName) || 'PDF Document';
    return (
      <div className="w-full h-full bg-rose-50/50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 p-3 flex flex-col justify-between overflow-hidden select-none border-b-2 border-rose-500 shadow-inner">
        <div className="flex items-center justify-between">
          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 shadow-xs border border-rose-500/20">
            <FileText className="w-2.5 h-2.5" /> PDF
          </span>
          <span className="text-[9px] text-slate-400 font-mono">Vector • A4</span>
        </div>
        <div className="my-auto py-1 min-w-0 w-full">
          <p className="text-xs font-bold text-slate-900 dark:text-white truncate block w-full leading-tight">
            {title}
          </p>
          <div className="space-y-1.5 mt-1.5 opacity-60">
            <div className="h-1.5 w-4/5 rounded bg-rose-200 dark:bg-rose-950/60" />
            <div className="h-1.5 w-full rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-1.5 w-3/5 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
        <div className="flex items-center justify-between text-[8px] text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-1">
          <span className="text-rose-500 font-medium">PDF Document</span>
          <span>Open</span>
        </div>
      </div>
    );
  }

  // 4. Excel / Spreadsheet Preview Card
  if (isSpreadsheet) {
    const title = cleanTitleFromFileName(fileName) || 'Spreadsheet';
    return (
      <div className="w-full h-full bg-emerald-50/40 dark:bg-slate-900 text-slate-800 dark:text-slate-200 p-3 flex flex-col justify-between overflow-hidden select-none border-b-2 border-emerald-500 shadow-inner">
        <div className="flex items-center justify-between">
          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 shadow-xs border border-emerald-500/20">
            <FileSpreadsheet className="w-2.5 h-2.5" /> SHEET 1
          </span>
          <span className="text-[9px] text-slate-400 font-mono">XLSX</span>
        </div>
        <div className="my-auto py-1 min-w-0 w-full">
          <p className="text-xs font-bold text-slate-900 dark:text-white truncate block w-full leading-tight">
            {title}
          </p>
          <div className="grid grid-cols-3 gap-1 mt-1.5 opacity-65">
            <div className="h-2.5 rounded bg-emerald-500/20 text-[7px] text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">A</div>
            <div className="h-2.5 rounded bg-emerald-500/20 text-[7px] text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">B</div>
            <div className="h-2.5 rounded bg-emerald-500/20 text-[7px] text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">C</div>
            <div className="h-2.5 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-2.5 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-2.5 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
        <div className="flex items-center justify-between text-[8px] text-slate-400 border-t border-slate-200 dark:border-slate-800 pt-1">
          <span className="text-emerald-600 dark:text-emerald-400 font-medium">Workbook Table</span>
          <span>Open</span>
        </div>
      </div>
    );
  }

  // 5. Video Preview Card
  if (isVideo && poster) {
    return (
      <div className="relative w-full h-full overflow-hidden">
        <img
          src={poster}
          alt=""
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="w-9 h-9 rounded-full bg-black/55 backdrop-blur-sm border border-white/25 flex items-center justify-center shadow-lg">
            <Play className="w-4 h-4 text-white fill-white ml-0.5" />
          </span>
        </div>
        <span className="absolute bottom-1.5 right-2 text-[9px] font-bold uppercase tracking-wider text-white/85">
          Video
        </span>
      </div>
    );
  }

  if (isVideo) {
    const title = cleanTitleFromFileName(fileName) || 'Video Media';
    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-950 via-slate-900 to-purple-950/40 text-white p-3 flex flex-col justify-between overflow-hidden select-none border-b-2 border-purple-500 shadow-inner">
        <div className="flex items-center justify-between">
          <span className="px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-400 font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 shadow-xs border border-purple-500/30">
            <Video className="w-2.5 h-2.5" /> VIDEO
          </span>
          <span className="text-[9px] text-slate-400 font-mono font-medium">HD</span>
        </div>
        <div className="my-auto flex flex-col items-center justify-center">
          <div className="w-8 h-8 rounded-full bg-purple-500/20 border border-purple-400/40 flex items-center justify-center text-purple-300 shadow-md">
            <Play className="w-4 h-4 fill-purple-400 text-purple-400 ml-0.5" />
          </div>
          <p className="text-[11px] font-semibold text-white/90 line-clamp-1 mt-1 text-center">
            {title}
          </p>
        </div>
        <div className="flex items-center justify-between text-[8px] text-slate-400 border-t border-white/10 pt-1">
          <span className="text-purple-400 font-medium">Media Player</span>
          <span>Play</span>
        </div>
      </div>
    );
  }

  // 6. Audio Preview Card
  if (isAudio) {
    const title = cleanTitleFromFileName(fileName) || 'Audio Track';
    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-950 via-slate-900 to-pink-950/40 text-white p-3 flex flex-col justify-between overflow-hidden select-none border-b-2 border-pink-500 shadow-inner">
        <div className="flex items-center justify-between">
          <span className="px-1.5 py-0.5 rounded bg-pink-500/25 text-pink-400 font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 shadow-xs border border-pink-500/30">
            <Music className="w-2.5 h-2.5" /> AUDIO
          </span>
          <span className="text-[9px] text-slate-400 font-mono font-medium">TRACK</span>
        </div>
        <div className="my-auto flex flex-col items-center justify-center">
          <div className="flex items-end gap-1 h-5 my-1">
            <span className="w-1 bg-pink-400 rounded-full h-2.5 animate-pulse" />
            <span className="w-1 bg-pink-300 rounded-full h-5 animate-pulse" />
            <span className="w-1 bg-pink-500 rounded-full h-3.5 animate-pulse" />
            <span className="w-1 bg-pink-400 rounded-full h-4.5 animate-pulse" />
            <span className="w-1 bg-pink-300 rounded-full h-2 animate-pulse" />
          </div>
          <p className="text-[11px] font-semibold text-white/90 line-clamp-1 text-center">
            {title}
          </p>
        </div>
        <div className="flex items-center justify-between text-[8px] text-slate-400 border-t border-white/10 pt-1">
          <span className="text-pink-400 font-medium">Sound Track</span>
          <span>Play</span>
        </div>
      </div>
    );
  }

  // 7. Text / Code Preview Card
  if (isText || snippet !== null) {
    return (
      <div className="w-full h-full p-2.5 bg-slate-900 text-slate-200 text-left overflow-hidden select-none font-mono flex flex-col justify-between border-b-2 border-slate-700">
        <div className="flex items-center justify-between border-b border-slate-800 pb-1">
          <div className="flex gap-1">
            <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          </div>
          <span className="text-[8px] text-slate-400 uppercase font-semibold">.{ext || 'txt'}</span>
        </div>
        <pre className="text-[9px] leading-relaxed text-slate-300 whitespace-pre-wrap break-words overflow-hidden my-auto line-clamp-3">
          {snippet || cleanTitleFromFileName(fileName) || '// Code snippet'}
        </pre>
        <div className="text-[8px] text-slate-500 border-t border-slate-800 pt-0.5 flex justify-between">
          <span>UTF-8 • Text</span>
          <span>Open</span>
        </div>
      </div>
    );
  }

  return <>{fallbackIcon}</>;
}

function DriveDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const view = (searchParams.get('view') as ViewMode) || 'my-drive';
  const folderId = searchParams.get('folderId') || null;

  const [navigatingFolderId, setNavigatingFolderId] = useState<string | null>(null);

  const navigateDrive = useCallback(
    (nextView: ViewMode, nextFolderId: string | null = null) => {
      setNavigatingFolderId(nextFolderId || 'root');
      const params = new URLSearchParams();
      if (nextView && nextView !== 'my-drive') params.set('view', nextView);
      if (nextFolderId) params.set('folderId', nextFolderId);
      const qs = params.toString();
      router.push(qs ? `/?${qs}` : '/');
    },
    [router],
  );

  const [user, setUser] = useState<any>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<{ id: string; name: string }[]>([]);
  const [folders, setFolders] = useState<any[]>([]);
  const [files, setFiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [darkMode, setDarkMode] = useState(false); // White / Light Mode by default
  const [accentColor, setAccentColor] = useState<string>('#18181b');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dualSideMode, setDualSideMode] = useState<boolean>(true);

  // Upload & Drag states
  const [isDragging, setIsDragging] = useState(false);
  const [dragTargetFolderId, setDragTargetFolderId] = useState<string | null>(null);
  const [selectedItems, setSelectedItems] = useState<{ type: 'file' | 'folder'; id: string }[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState<
    { id: string; name: string; progress: UploadProgressInfo; controller: AbortController }[]
  >([]);
  const [interruptedUploads, setInterruptedUploads] = useState<PendingUploadItem[]>([]);

  // Modals
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameModal, setRenameModal] = useState<{ type: 'file' | 'folder'; id: string; name: string } | null>(null);
  const [previewModal, setPreviewModal] = useState<{
    file: any;
    url?: string;
    textContent?: string;
    loading?: boolean;
    imageIndex?: number;
    allImageFiles?: any[];
    videoIndex?: number;
    allVideoFiles?: any[];
    posterUrl?: string;
  } | null>(null);
  const [activeAudioTrack, setActiveAudioTrack] = useState<AudioTrack | null>(null);
  const [storageModalOpen, setStorageModalOpen] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [appDownloadModalOpen, setAppDownloadModalOpen] = useState(false);
  const [platformTab, setPlatformTab] = useState<'windows' | 'mac' | 'linux' | 'android' | 'ios' | 'webdav'>('windows');
  const [detectedPlatform, setDetectedPlatform] = useState<'windows' | 'mac' | 'linux' | 'android' | 'ios' | 'webdav'>('windows');
  const [releasePlatforms, setReleasePlatforms] = useState<any>(null);
  const [webdavCopied, setWebdavCopied] = useState(false);
  const [apkSizeBytes, setApkSizeBytes] = useState<string | null>(null);
  const [apkVersion, setApkVersion] = useState<string | null>(null);

  const getSafeReleaseUrl = (key: string, fallback: string) => {
    if (!releasePlatforms) return fallback;
    const val = releasePlatforms[key];
    if (typeof val === 'string' && val.startsWith('http')) return val;
    if (val && typeof val === 'object' && typeof val.url === 'string') return val.url;
    return fallback;
  };
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    description: string;
    confirmText: string;
    onConfirm: () => void;
  } | null>(null);

  // File replacement (Upload new version preserving public share link)
  const replaceFileInputRef = useRef<HTMLInputElement>(null);
  const [targetReplaceFile, setTargetReplaceFile] = useState<any | null>(null);
  const [isReplacing, setIsReplacing] = useState(false);

  const triggerReplaceFile = (file: any) => {
    setTargetReplaceFile(file);
    if (replaceFileInputRef.current) {
      replaceFileInputRef.current.value = '';
      replaceFileInputRef.current.click();
    }
  };

  // Storage Cleaner & Duplicate Finder state
  const [cleanerModalOpen, setCleanerModalOpen] = useState(false);
  const [cleanerTab, setCleanerTab] = useState<'duplicates' | 'large'>('duplicates');
  const [cleanerData, setCleanerData] = useState<any>(null);
  const [largeFilesData, setLargeFilesData] = useState<any[]>([]);
  const [cleanerLoading, setCleanerLoading] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  const openStorageCleaner = async () => {
    setCleanerModalOpen(true);
    setCleanerLoading(true);
    try {
      const [dupRes, largeRes] = await Promise.all([
        apiFetch('/drive/storage/duplicates'),
        apiFetch('/drive/storage/large-files?limit=40'),
      ]);
      setCleanerData(dupRes);
      setLargeFilesData(Array.isArray(largeRes) ? largeRes : []);
    } catch (e: any) {
      showToast('Could not load storage analysis: ' + e.message, 'error');
    } finally {
      setCleanerLoading(false);
    }
  };

  // Smart Search Filters
  const [filterType, setFilterType] = useState<string>('all');

  // Secret Vault
  const [isVaultUnlocked, setIsVaultUnlocked] = useState(false);
  const [vaultPinModalOpen, setVaultPinModalOpen] = useState(false);
  const [vaultPinInput, setVaultPinInput] = useState('');
  const [vaultPinError, setVaultPinError] = useState('');
  const [vaultMode, setVaultMode] = useState<'unlock' | 'request' | 'verify'>('unlock');
  const [vaultOtpInput, setVaultOtpInput] = useState('');
  const [vaultNewPin, setVaultNewPin] = useState('');
  const [vaultConfirmPin, setVaultConfirmPin] = useState('');
  const [vaultCooldown, setVaultCooldown] = useState(0);
  const [vaultSendingOtp, setVaultSendingOtp] = useState(false);
  const [vaultMaskedEmail, setVaultMaskedEmail] = useState('sheikhnoorabdullah02@gmail.com');

  useEffect(() => {
    if (vaultCooldown <= 0) return;
    const timer = setInterval(() => {
      setVaultCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [vaultCooldown]);

  // File Version History
  const [versionModal, setVersionModal] = useState<{
    file: any;
    loading: boolean;
    versions: any[];
  } | null>(null);

  const openVersionHistory = async (file: any) => {
    setVersionModal({ file, loading: true, versions: [] });
    try {
      const data = await apiFetch(`/drive/files/${file.id}/versions`);
      setVersionModal({ file, loading: false, versions: data.versions || [] });
    } catch (err: any) {
      showToast(err.message || 'Failed to fetch version history', 'error');
      setVersionModal(null);
    }
  };

  const handleRestoreVersion = async (fileId: string, versionNumber: number) => {
    try {
      await apiFetch(`/drive/files/${fileId}/versions/${versionNumber}/restore`, { method: 'POST' });
      showToast(`Restored to Version ${versionNumber}`, 'success');
      setVersionModal(null);
      loadDrive(true);
    } catch (err: any) {
      showToast(err.message || 'Failed to restore version', 'error');
    }
  };

  const handleMoveToVault = async (type: 'file' | 'folder', id: string) => {
    try {
      await apiFetch('/drive/vault/move-in', {
        method: 'POST',
        body: JSON.stringify({ type, id }),
      });
      showToast(`Moved ${type} to Secret Vault 🔒`, 'success');
      loadDrive(true);
    } catch (err: any) {
      showToast(err.message || 'Failed to move to vault', 'error');
    }
  };

  const handleMoveFromVault = async (type: 'file' | 'folder', id: string) => {
    try {
      await apiFetch('/drive/vault/move-out', {
        method: 'POST',
        body: JSON.stringify({ type, id }),
      });
      showToast(`Moved ${type} back to My Drive 🔓`, 'success');
      loadDrive(true);
    } catch (err: any) {
      showToast(err.message || 'Failed to move from vault', 'error');
    }
  };

  // Google Drive Style Right-Click Context Menu State
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    target:
      | { type: 'blank' }
      | { type: 'file'; item: any }
      | { type: 'folder'; item: any };
  } | null>(null);

  // Sorting & Filtering State
  const [sortBy, setSortBy] = useState<'name' | 'date' | 'size'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

  // Inspector / Details Panel State
  const [infoPanelOpen, setInfoPanelOpen] = useState(false);
  const [activeDetailItem, setActiveDetailItem] = useState<{ type: 'file' | 'folder'; item: any } | null>(null);

  // Keyboard Shortcuts Modal
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);

  // Spotlight Command Palette
  const [spotlightOpen, setSpotlightOpen] = useState(false);

  // Audio Continuous Playlist Queue
  const [audioPlaylist, setAudioPlaylist] = useState<AudioTrack[]>([]);
  const [audioCurrentIndex, setAudioCurrentIndex] = useState<number>(0);

  // Color Tags for Files & Folders
  const [colorTags, setColorTags] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      const savedTags = localStorage.getItem('noor_color_tags');
      if (savedTags) setColorTags(JSON.parse(savedTags));
      const savedDual = localStorage.getItem('noor_dual_side');
      if (savedDual !== null) setDualSideMode(savedDual === 'true');
    } catch {}

    if (typeof window !== 'undefined') {
      const ua = window.navigator.userAgent.toLowerCase();
      let detected: 'windows' | 'mac' | 'linux' | 'android' | 'ios' | 'webdav' = 'windows';
      if (ua.includes('win')) detected = 'windows';
      else if (ua.includes('mac') && !ua.includes('iphone') && !ua.includes('ipad')) detected = 'mac';
      else if (ua.includes('linux') && !ua.includes('android')) detected = 'linux';
      else if (ua.includes('android')) detected = 'android';
      else if (ua.includes('iphone') || ua.includes('ipad')) detected = 'ios';
      setDetectedPlatform(detected);
      setPlatformTab(detected);
    }

    fetch(`${getApiUrl()}/shares/app-release`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.platforms) setReleasePlatforms(d.platforms);
        if (d?.sizeBytes) setApkSizeBytes(String(d.sizeBytes));
        if (d?.version) setApkVersion(d.version);
      })
      .catch(() => {});
  }, []);

  const setColorTag = (itemId: string, color: string | null) => {
    setColorTags((prev) => {
      const next = { ...prev };
      if (!color) {
        delete next[itemId];
      } else {
        next[itemId] = color;
      }
      try {
        localStorage.setItem('noor_color_tags', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Smart Folder & Batch Upload Confirmation Modal
  const [uploadConfirmBatch, setUploadConfirmBatch] = useState<{
    files: File[];
    folderName?: string;
    totalSizeBytes: number;
    filterJunk: boolean;
  } | null>(null);

  // Share Modal State
  const [shareModal, setShareModal] = useState<{
    type: 'file' | 'folder';
    id: string;
    name: string;
  } | null>(null);
  const [sharePermission, setSharePermission] = useState<'VIEWER' | 'EDITOR'>('VIEWER');
  const [shareExpiresHours, setShareExpiresHours] = useState<number>(1440);
  const [shareLinks, setShareLinks] = useState<any[]>([]);
  const [creatingShare, setCreatingShare] = useState(false);
  const [showShareQr, setShowShareQr] = useState<string | null>(null);

  // Storage Settings
  const [selectedBackend, setSelectedBackend] = useState<'LOCAL_DISK' | 'TELEGRAM_MTPROTO'>('TELEGRAM_MTPROTO');
  const [tgConsent, setTgConsent] = useState(true);
  const [tgTarget, setTgTarget] = useState('me');

  // Security Settings
  const [sessions, setSessions] = useState<any[]>([]);
  const [twoFaQr, setTwoFaQr] = useState<string | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');

  // Toast
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const saved = localStorage.getItem('noor_accent_color');
    if (saved) setAccentColor(saved);
    const savedTheme = localStorage.getItem('noor_dark_mode');
    if (savedTheme !== null) {
      setDarkMode(savedTheme === 'true');
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setDarkMode(true);
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('noor_dark_mode', String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      const handleOnline = () => {
        setIsOnline(true);
        showToast('Back online! Syncing files...', 'success');
      };
      const handleOffline = () => {
        setIsOnline(false);
        showToast('You are offline. Running in offline cache mode.', 'error');
      };
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      }

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  const loadUser = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      router.push('/login');
      return;
    }
    try {
      const me = await apiFetch('/auth/me');
      setUser(me);
      setSelectedBackend(me.preferredStorageBackend);
      setTgConsent(me.telegramConsentGiven);
    } catch (err: any) {
      if (err.message?.includes('Session') || err.message?.includes('Unauthorized')) {
        router.push('/login');
      }
    }
  }, [router]);

  const loadDrive = useCallback(
    async (silent = false) => {
      const { accessToken } = getStoredTokens();
      if (!accessToken) {
        router.push('/login');
        return;
      }

      const cacheKey = `${view}:${folderId || 'root'}:${debouncedSearch}:${filterType}`;
      const cached = driveViewCache.get(cacheKey);
      if (cached && !silent) {
        setFolders(cached.folders);
        setFiles(cached.files);
        setBreadcrumbs(cached.breadcrumbs);
        setLoading(false);
      }

      try {
        if (!silent && !cached) setLoading(true);
        const filterParam = filterType !== 'all' ? `&filterType=${filterType}` : '';
        const driveData = await apiFetch(
          `/drive?view=${view}${folderId ? `&folderId=${folderId}` : ''}${
            debouncedSearch ? `&search=${encodeURIComponent(debouncedSearch)}` : ''
          }${filterParam}`,
        );
        const normalized = {
          folders: driveData.folders || [],
          files: driveData.files || [],
          breadcrumbs: driveData.breadcrumbs || [],
        };
        driveViewCache.set(cacheKey, normalized);
        setFolders(normalized.folders);
        setFiles(normalized.files);
        setBreadcrumbs(normalized.breadcrumbs);
      } catch (err: any) {
        if (err.message?.includes('Session') || err.message?.includes('Unauthorized')) {
          router.push('/login');
        } else {
          showToast(err.message || 'Failed to load drive', 'error');
        }
      } finally {
        setLoading(false);
        setNavigatingFolderId(null);
      }
    },
    [view, folderId, debouncedSearch, filterType, router],
  );

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  useEffect(() => {
    setSelectedItems([]);
    loadDrive();
  }, [loadDrive]);

  // Real-Time Sync Engine: 4s silent background polling + focus refresh + cross-tab BroadcastChannel
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadDrive(true);
      }
    }, 4000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadDrive(true);
      }
    };
    const onFocus = () => {
      loadDrive(true);
    };

    window.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        bc = new BroadcastChannel('noor_drive_sync');
        bc.onmessage = (event) => {
          if (event.data?.type === 'SYNC') {
            loadDrive(true);
          }
        };
      }
    } catch {}

    return () => {
      clearInterval(interval);
      window.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      if (bc) bc.close();
    };
  }, [loadDrive]);

  // Global Window Drag & Drop Listeners (Robust across all OS: Ubuntu, Linux, Windows, macOS)
  // Use a ref so the drop handler always has the latest folderId/handleUploadFiles without re-registering listeners
  const handleDropItemsRef = useRef<((dt: DataTransfer) => void) | null>(null);
  const toggleSelectAllRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let dragCounter = 0;
    const onWindowDragEnter = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('application/x-noor-item')) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
      dragCounter++;
      setIsDragging(true);
    };

    const onWindowDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('application/x-noor-item')) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const onWindowDragLeave = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('application/x-noor-item')) return;
      e.preventDefault();
      e.stopPropagation();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        setIsDragging(false);
      }
    };

    const onWindowDrop = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('application/x-noor-item')) return;
      e.preventDefault();
      e.stopPropagation();
      dragCounter = 0;
      setIsDragging(false);
      setDragTargetFolderId(null);
      if (e.dataTransfer && handleDropItemsRef.current) {
        handleDropItemsRef.current(e.dataTransfer);
      }
    };

    window.addEventListener('dragenter', onWindowDragEnter);
    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('dragleave', onWindowDragLeave);
    window.addEventListener('drop', onWindowDrop);

    return () => {
      window.removeEventListener('dragenter', onWindowDragEnter);
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('dragleave', onWindowDragLeave);
      window.removeEventListener('drop', onWindowDrop);
    };
  }, []);

  // Accidental Page Refresh / Tab Close Prevention while Uploading
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (uploadingFiles.length > 0) {
        e.preventDefault();
        e.returnValue = 'Uploads are currently in progress. If you leave or reload the page, the upload will be cancelled.';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [uploadingFiles.length]);

  // Check for interrupted uploads from previous session / page refresh
  useEffect(() => {
    getPendingUploads()
      .then((pending) => {
        if (pending && pending.length > 0) {
          const valid = pending.filter(
            (p) => p.file && Date.now() - p.addedAt < 24 * 60 * 60 * 1000,
          );
          if (valid.length > 0) {
            setInterruptedUploads(valid);
          } else {
            clearPendingUploads().catch(() => {});
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isInput = (e.target as HTMLElement)?.closest('input, textarea, [contenteditable="true"]');
      if (e.key === 'Escape') {
        setContextMenu(null);
        setSortMenuOpen(false);
        setInfoPanelOpen(false);
        setShortcutsModalOpen(false);
        setSpotlightOpen(false);
        setUploadConfirmBatch(null);
        setPreviewModal(null);
        setShareModal(null);
        setRenameModal(null);
        setNewFolderOpen(false);
        setConfirmModal(null);
        setStorageModalOpen(false);
        setSecurityModalOpen(false);
      } else if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setSpotlightOpen((prev) => !prev);
      } else if (!isInput && e.key === '?') {
        setShortcutsModalOpen(true);
      } else if (!isInput && (e.key === 'i' || e.key === 'I')) {
        setInfoPanelOpen((prev) => !prev);
      } else if (!isInput && e.key === '/') {
        e.preventDefault();
        const searchInput = document.querySelector('input[placeholder*="Search"]') as HTMLInputElement;
        searchInput?.focus();
      } else if (!isInput && (e.metaKey || e.ctrlKey) && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        toggleSelectAllRef.current?.();
      }
    };
    const onWindowClick = () => {
      setContextMenu(null);
      setSortMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('click', onWindowClick);
    window.addEventListener('scroll', onWindowClick, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('click', onWindowClick);
      window.removeEventListener('scroll', onWindowClick, true);
    };
  }, []);

  // Auto-lock Secret Vault after 10 minutes of inactivity or when window is hidden
  useEffect(() => {
    if (!isVaultUnlocked) return;
    let timer: NodeJS.Timeout;

    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setIsVaultUnlocked(false);
        if (view === 'vault') navigateDrive('my-drive', null);
        showToast('Secret Vault auto-locked due to inactivity 🔒');
      }, 10 * 60 * 1000);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearTimeout(timer);
        timer = setTimeout(() => {
          setIsVaultUnlocked(false);
          if (view === 'vault') navigateDrive('my-drive', null);
        }, 3 * 60 * 1000);
      } else {
        resetTimer();
      }
    };

    resetTimer();
    const events = ['mousemove', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isVaultUnlocked, view]);

  const formatEta = (sec: number) => {
    if (sec <= 0) return 'Almost done';
    if (sec < 60) return `${sec}s left`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s left`;
  };

  const isJunkOrSystemFile = (file: File) => {
    const rel = (
      ((file as any)._relativePath || (file as any).webkitRelativePath || file.name) as string
    ).toLowerCase();
    const parts = rel.split('/');
    const junkDirs = [
      'node_modules',
      '.git',
      '.svn',
      '.hg',
      '.idea',
      '.vscode',
      '__pycache__',
      '.next',
      'build',
      'dist',
      'coverage',
      '.cache',
      '.turbo',
      '.gradle',
    ];
    if (parts.some((p) => junkDirs.includes(p))) return true;
    const fileName = parts[parts.length - 1];
    const junkNames = [
      '.ds_store',
      'thumbs.db',
      'desktop.ini',
      '.gitignore',
      '.gitattributes',
      '.npmignore',
      '.env.local',
    ];
    if (
      junkNames.includes(fileName) ||
      fileName.endsWith('.tmp') ||
      fileName.endsWith('.crdownload') ||
      fileName.startsWith('~$')
    ) {
      return true;
    }
    return false;
  };

  const executeUploadPipeline = useCallback(
    async (arr: File[]) => {
      if (arr.length === 0) return;
      console.log('[NOOR DRIVE] Executing pipeline for', arr.length, 'files');
      showToast(`Uploading ${arr.length} item${arr.length > 1 ? 's' : ''}...`);

      // Persist files in IndexedDB queue so refresh or crash can be recovered
      for (const file of arr) {
        const queueId = `${file.name}-${file.size}-${(file as any).lastModified || Date.now()}`;
        const relPath = ((file as any)._relativePath || (file as any).webkitRelativePath) as string | undefined;
        savePendingUpload({
          id: queueId,
          name: file.name,
          file,
          targetFolderId: folderId,
          view,
          backend: selectedBackend,
          relativePath: relPath,
          addedAt: Date.now(),
        }).catch(() => {});
      }

      const folderCache = new Map<string, string>();
      const inFlightFolders = new Map<string, Promise<string>>();
      const baseFolder = folderId || (view === 'vault' ? (breadcrumbs[0]?.id || 'vault') : null);

      const resolveTargetFolder = async (relativePath?: string): Promise<string | null> => {
        if (!relativePath || !relativePath.includes('/')) return baseFolder;
        const parts = relativePath.split('/').slice(0, -1);
        let currentParent = baseFolder;
        let builtPath = '';
        for (const part of parts) {
          builtPath = builtPath ? `${builtPath}/${part}` : part;
          if (folderCache.has(builtPath)) {
            currentParent = folderCache.get(builtPath)!;
          } else if (inFlightFolders.has(builtPath)) {
            currentParent = await inFlightFolders.get(builtPath)!;
          } else {
            const creationPromise = (async () => {
              const created = await apiFetch('/drive/folders', {
                method: 'POST',
                body: JSON.stringify({ name: part, parentId: currentParent, view }),
              });
              folderCache.set(builtPath, created.id);
              return created.id;
            })();
            inFlightFolders.set(builtPath, creationPromise);
            currentParent = await creationPromise;
          }
        }
        return currentParent;
      };

      // Concurrently upload up to 3 files simultaneously for maximum throughput
      const CONCURRENCY_LIMIT = 3;
      let currentIndex = 0;

      const uploadWorker = async () => {
        while (currentIndex < arr.length) {
          const fileIndex = currentIndex++;
          const file = arr[fileIndex];
          const queueId = `${file.name}-${file.size}-${(file as any).lastModified || Date.now()}`;
          const uploadId = `${file.name}-${Date.now()}-${Math.random()}`;
          const controller = new AbortController();

          setUploadingFiles((prev) => [
            ...prev,
            {
              id: uploadId,
              name: file.name,
              controller,
              progress: {
                loadedBytes: 0,
                totalBytes: file.size,
                percent: 0,
                speedBytesPerSec: 0,
                etaSeconds: 0,
                phase: 'uploading',
              },
            },
          ]);

          try {
            const relPath = ((file as any)._relativePath || (file as any).webkitRelativePath) as
              | string
              | undefined;
            const targetFolderId = await resolveTargetFolder(relPath);
            const effectiveFolderId = targetFolderId || (view === 'vault' ? (breadcrumbs[0]?.id || 'vault') : undefined);

            const formData = new FormData();
            formData.append('file', file);
            if (effectiveFolderId) formData.append('folderId', effectiveFolderId);
            if (view) formData.append('view', view);
            formData.append('backend', selectedBackend);

            const uploadRes = await uploadFileWithProgress(
              formData,
              (progress) => {
                setUploadingFiles((prev) =>
                  prev.map((u) => (u.id === uploadId ? { ...u, progress } : u)),
                );
              },
              controller.signal,
            );
            if (uploadRes?.isDeduplicated) {
              showToast(`⚡ Instant 0ms upload: "${file.name}" deduplicated via SHA-256 (0 bytes transferred)!`);
            } else {
              showToast(`✅ Upload complete: "${file.name}" saved to NOOR DRIVE`);
            }
            notifyUploadComplete(file.name, uploadRes?.isDeduplicated);
            await removePendingUpload(queueId).catch(() => {});
          } catch (err: any) {
            console.error('[NOOR DRIVE] Upload error for file', file.name, err);
            if (err.message === 'Upload cancelled') {
              showToast(`Cancelled "${file.name}"`, 'error');
              await removePendingUpload(queueId).catch(() => {});
            } else {
              showToast(`${file.name}: ${err.message}`, 'error');
            }
          } finally {
            setUploadingFiles((prev) => prev.filter((u) => u.id !== uploadId));
          }
        }
      };

      const workerCount = Math.min(CONCURRENCY_LIMIT, arr.length);
      await Promise.all(Array.from({ length: workerCount }, () => uploadWorker()));

      driveViewCache.clear();
      loadDrive(true);
      loadUser();
    },
    [folderId, selectedBackend, loadDrive, loadUser, view, breadcrumbs],
  );

  const handleResumeInterruptedUploads = useCallback(() => {
    const filesToUpload = interruptedUploads.map((item) => item.file).filter(Boolean);
    setInterruptedUploads([]);
    clearPendingUploads().catch(() => {});
    if (filesToUpload.length > 0) {
      showToast(`Resuming ${filesToUpload.length} interrupted upload${filesToUpload.length > 1 ? 's' : ''}...`);
      executeUploadPipeline(filesToUpload);
    }
  }, [interruptedUploads, executeUploadPipeline]);

  const handleDismissInterruptedUploads = useCallback(() => {
    setInterruptedUploads([]);
    clearPendingUploads().catch(() => {});
  }, []);

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const arr = Array.from(fileList);
      if (arr.length === 0) return;

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }

      const hasFolder = arr.some(
        (f) => Boolean((f as any)._relativePath || (f as any).webkitRelativePath),
      );

      // If more than 15 files or folder upload, prompt confirmation & filter modal
      if (arr.length > 15 || hasFolder) {
        let folderName: string | undefined = undefined;
        for (const f of arr) {
          const rel = ((f as any)._relativePath || (f as any).webkitRelativePath) as
            | string
            | undefined;
          if (rel && rel.includes('/')) {
            folderName = rel.split('/')[0];
            break;
          }
        }
        const totalSizeBytes = arr.reduce((acc, f) => acc + (f.size || 0), 0);
        setUploadConfirmBatch({
          files: arr,
          folderName: folderName || 'Batch Files',
          totalSizeBytes,
          filterJunk: true,
        });
        return;
      }

      await executeUploadPipeline(arr);
    },
    [executeUploadPipeline],
  );

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      const effectiveParent = folderId || (view === 'vault' ? (breadcrumbs[0]?.id || 'vault') : null);
      const created = await apiFetch('/drive/folders', {
        method: 'POST',
        body: JSON.stringify({ name: newFolderName.trim(), parentId: effectiveParent, view }),
      });
      setFolders((prev) => [created, ...prev]);
      setNewFolderName('');
      setNewFolderOpen(false);
      showToast('Folder created');
      driveViewCache.clear();
      loadDrive(true);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleStar = async (type: 'file' | 'folder', id: string) => {
    if (type === 'file') {
      setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, isStarred: !f.isStarred } : f)));
    } else {
      setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, isStarred: !f.isStarred } : f)));
    }
    try {
      await apiFetch(`/drive/${type}/${id}/star`, { method: 'PATCH' });
    } catch (err: any) {
      showToast(err.message, 'error');
      loadDrive(true);
    }
  };

  const handleTrash = async (type: 'file' | 'folder', id: string) => {
    if (type === 'file') {
      setFiles((prev) => prev.filter((f) => f.id !== id));
    } else {
      setFolders((prev) => prev.filter((f) => f.id !== id));
    }
    try {
      await apiFetch(`/drive/${type}/${id}/trash`, { method: 'PATCH' });
      showToast('Moved to Trash');
    } catch (err: any) {
      showToast(err.message, 'error');
      loadDrive(true);
    }
  };

  const handleRestore = async (type: 'file' | 'folder', id: string) => {
    if (type === 'file') {
      setFiles((prev) => prev.filter((f) => f.id !== id));
    } else {
      setFolders((prev) => prev.filter((f) => f.id !== id));
    }
    try {
      await apiFetch(`/drive/${type}/${id}/restore`, { method: 'PATCH' });
      showToast('Restored successfully');
    } catch (err: any) {
      showToast(err.message, 'error');
      loadDrive(true);
    }
  };

  const handlePermanentDelete = async (type: 'file' | 'folder', id: string) => {
    if (type === 'file') {
      setFiles((prev) => prev.filter((f) => f.id !== id));
    } else {
      setFolders((prev) => prev.filter((f) => f.id !== id));
    }
    try {
      await apiFetch(`/drive/${type === 'file' ? 'files' : 'folders'}/${id}`, { method: 'DELETE' });
      showToast('Permanently deleted');
      loadUser();
    } catch (err: any) {
      showToast(err.message, 'error');
      loadDrive(true);
    }
  };

  const handleEmptyTrash = async () => {
    setFiles([]);
    setFolders([]);
    try {
      await apiFetch('/drive/trash/empty', { method: 'DELETE' });
      showToast('Trash emptied');
      loadUser();
    } catch (err: any) {
      showToast(err.message, 'error');
      loadDrive(true);
    }
  };

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: currentPasscode,
          newPassword: newPasscode,
        }),
      });
      setCurrentPasscode('');
      setNewPasscode('');
      showToast('Passcode updated successfully');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleLogoutAll = async () => {
    try {
      await apiFetch('/auth/logout-all', { method: 'POST' });
      clearStoredTokens();
      router.push('/login');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameModal || !renameModal.name.trim()) return;
    const trimmed = renameModal.name.trim();
    const target = renameModal;
    setRenameModal(null);
    try {
      const updated = await apiFetch(`/drive/${target.type}/${target.id}/rename`, {
        method: 'PATCH',
        body: JSON.stringify({ name: trimmed }),
      });
      // Invalidate cache immediately
      driveViewCache.clear();
      docPreviewCache.delete(target.id);

      if (target.type === 'file') {
        const newName = updated?.name || trimmed;
        setFiles((prev) =>
          prev.map((f) => (f.id === target.id ? { ...f, ...(updated || {}), name: newName } : f)),
        );
      } else {
        const newName = updated?.name || trimmed;
        setFolders((prev) =>
          prev.map((f) => (f.id === target.id ? { ...f, ...(updated || {}), name: newName } : f)),
        );
      }

      // Update active detail panel if currently showing this item
      setActiveDetailItem((prev) => {
        if (!prev || prev.item?.id !== target.id) return prev;
        return {
          ...prev,
          item: {
            ...prev.item,
            ...(updated || {}),
            name: updated?.name || trimmed,
          },
        };
      });

      showToast('Renamed successfully');
    } catch (err: any) {
      showToast(err.message, 'error');
      loadDrive(true);
    }
  };

  const handleReplaceFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !targetReplaceFile) return;
    try {
      setIsReplacing(true);
      showToast(`Uploading new version for "${targetReplaceFile.name}"...`);
      const formData = new FormData();
      formData.append('file', file);

      const res = await apiFetch(`/drive/files/${targetReplaceFile.id}/replace`, {
        method: 'POST',
        body: formData,
      });

      // Clear caches
      driveViewCache.clear();
      thumbnailCache.delete(targetReplaceFile.id);
      docPreviewCache.delete(targetReplaceFile.id);
      textSnippetCache.delete(targetReplaceFile.id);

      // Update local state
      setFiles((prev) => prev.map((f) => (f.id === targetReplaceFile.id ? { ...f, ...res } : f)));
      setActiveDetailItem((prev) =>
        prev && prev.item?.id === targetReplaceFile.id
          ? { ...prev, item: { ...prev.item, ...res } }
          : prev,
      );

      showToast(`Replaced "${targetReplaceFile.name}"! Share link remains active.`);
      loadDrive(true);
    } catch (err: any) {
      showToast(err.message || 'Replace failed', 'error');
    } finally {
      setIsReplacing(false);
      setTargetReplaceFile(null);
      if (replaceFileInputRef.current) replaceFileInputRef.current.value = '';
    }
  };

  const handleSaveTextContent = async (fileId: string, newContent: string) => {
    try {
      showToast('Saving updated notes to NOOR DRIVE...');
      const res = await apiFetch(`/drive/files/${fileId}/content`, {
        method: 'PUT',
        body: JSON.stringify({ content: newContent }),
      });

      // Clear caches
      driveViewCache.clear();
      textSnippetCache.delete(fileId);

      // Update state in files
      setFiles((prev) => prev.map((f) => (f.id === fileId ? { ...f, ...res } : f)));
      setActiveDetailItem((prev) =>
        prev && prev.item?.id === fileId ? { ...prev, item: { ...prev.item, ...res } } : prev,
      );

      // Update previewModal
      setPreviewModal((prev) =>
        prev && prev.file?.id === fileId ? { ...prev, textContent: newContent, file: { ...prev.file, ...res } } : prev,
      );

      showToast('Saved file to NOOR DRIVE! 💾', 'success');
      loadDrive(true);
    } catch (err: any) {
      showToast(err.message || 'Failed to save file', 'error');
      throw err;
    }
  };

  const startAudioPlayback = (file: any) => {
    const { accessToken } = getStoredTokens();
    const tokenParam = accessToken ? `&token=${encodeURIComponent(accessToken)}` : '';
    const allAudioFiles = sortedFiles.filter((f) => {
      const fm = (f.mimeType || '').toLowerCase();
      const fe = (f.extension || f.name.split('.').pop() || '').toLowerCase();
      return (
        fm.startsWith('audio/') ||
        ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'wma'].includes(fe)
      );
    });

    const queueFiles = allAudioFiles.length > 0 ? allAudioFiles : [file];
    const tracks: AudioTrack[] = queueFiles.map((f) => ({
      id: f.id,
      title: f.name,
      url: `${getApiUrl()}/drive/files/${f.id}/download?inline=true${tokenParam}`,
    }));

    const foundIdx = tracks.findIndex((t) => t.id === file.id);
    const selectedIdx = foundIdx !== -1 ? foundIdx : 0;

    setAudioPlaylist(tracks);
    setAudioCurrentIndex(selectedIdx);
    setActiveAudioTrack(tracks[selectedIdx]);
  };

  const handlePreview = async (file: any, customImageFiles?: any[]) => {
    const { accessToken } = getStoredTokens();
    const streamUrl = `${getApiUrl()}/drive/files/${file.id}/download?inline=true${
      accessToken ? `&token=${encodeURIComponent(accessToken)}` : ''
    }`;

    const mime = (file.mimeType || '').toLowerCase();
    const ext = (file.extension || file.name.split('.').pop() || '').toLowerCase();
    const isText =
      mime.startsWith('text/') ||
      ['json', 'md', 'csv', 'log', 'ts', 'js', 'py', 'html', 'css', 'txt'].includes(ext);

    const isImg = mime.startsWith('image/');
    const allImageFiles = isImg
      ? (customImageFiles || sortedFiles.filter((f) => (f.mimeType || '').startsWith('image/')))
      : undefined;
    const imageIndex = isImg && allImageFiles
      ? allImageFiles.findIndex((f) => f.id === file.id)
      : undefined;

    const isVid =
      mime.startsWith('video/') ||
      ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv', '3gp', 'wmv', 'flv', 'ts'].includes(ext);
    const allVideoFiles = isVid
      ? sortedFiles.filter((f) => {
          const fm = (f.mimeType || '').toLowerCase();
          const fe = (f.extension || f.name.split('.').pop() || '').toLowerCase();
          return (
            fm.startsWith('video/') ||
            ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv', '3gp', 'wmv', 'flv', 'ts'].includes(fe)
          );
        })
      : undefined;
    const videoIndex = isVid && allVideoFiles
      ? allVideoFiles.findIndex((f) => f.id === file.id)
      : undefined;

    let textContent: string | undefined;
    if (isText) {
      setPreviewModal({ file, loading: true, imageIndex, allImageFiles, videoIndex, allVideoFiles });
      try {
        const res = await fetch(streamUrl);
        if (res.ok) textContent = await res.text();
      } catch {}
    }

    setPreviewModal({
      file,
      url: streamUrl,
      textContent,
      loading: false,
      imageIndex: imageIndex !== undefined && imageIndex !== -1 ? imageIndex : 0,
      allImageFiles,
      videoIndex: videoIndex !== undefined && videoIndex !== -1 ? videoIndex : 0,
      allVideoFiles,
      posterUrl: posterCache.get(file.id) || undefined,
    });

    if (isVid && file.posterStorageObjectId) {
      fetchPosterBlobUrl(file.id)
        .then((url) => {
          if (!url) return;
          posterCache.set(file.id, url);
          setPreviewModal((prev) =>
            prev && prev.file.id === file.id ? { ...prev, posterUrl: url } : prev,
          );
        })
        .catch(() => {});
    }
  };

  const navigatePreviewImage = (direction: 1 | -1) => {
    if (
      !previewModal ||
      previewModal.imageIndex === undefined ||
      !previewModal.allImageFiles ||
      previewModal.allImageFiles.length <= 1
    ) {
      return;
    }
    const len = previewModal.allImageFiles.length;
    const nextIdx = (previewModal.imageIndex + direction + len) % len;
    const nextFile = previewModal.allImageFiles[nextIdx];
    handlePreview(nextFile, previewModal.allImageFiles);
  };

  const navigatePreviewVideo = (direction: 1 | -1) => {
    if (
      !previewModal ||
      previewModal.videoIndex === undefined ||
      !previewModal.allVideoFiles ||
      previewModal.allVideoFiles.length <= 1
    ) {
      return;
    }
    const len = previewModal.allVideoFiles.length;
    const nextIdx = (previewModal.videoIndex + direction + len) % len;
    const nextFile = previewModal.allVideoFiles[nextIdx];
    handlePreview(nextFile);
  };

  useEffect(() => {
    if (!previewModal) return;
    const handleKeyNav = (e: KeyboardEvent) => {
      if (previewModal.imageIndex !== undefined && previewModal.allImageFiles && previewModal.allImageFiles.length > 1) {
        if (e.key === 'ArrowRight') navigatePreviewImage(1);
        if (e.key === 'ArrowLeft') navigatePreviewImage(-1);
      } else if (previewModal.videoIndex !== undefined && previewModal.allVideoFiles && previewModal.allVideoFiles.length > 1) {
        if (e.shiftKey && e.key === 'ArrowRight') navigatePreviewVideo(1);
        if (e.shiftKey && e.key === 'ArrowLeft') navigatePreviewVideo(-1);
      }
    };
    window.addEventListener('keydown', handleKeyNav);
    return () => window.removeEventListener('keydown', handleKeyNav);
  }, [previewModal]);

  const handleDownload = async (file: any) => {
    try {
      showToast(`Starting fast download for "${file.name}"...`);
      const { accessToken } = getStoredTokens();
      const directUrl = `${getApiUrl()}/drive/files/${file.id}/download?token=${encodeURIComponent(
        accessToken || '',
      )}`;

      const a = document.createElement('a');
      a.href = directUrl;
      a.download = file.name;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      showToast('Download failed', 'error');
    }
  };

  const handlePrint = async (file: any, existingUrl?: string, textContent?: string) => {
    try {
      showToast(`Preparing "${file.name}" for print...`);
      const { accessToken } = getStoredTokens();
      const url = existingUrl || `${getApiUrl()}/drive/files/${file.id}/download?inline=true${
        accessToken ? `&token=${encodeURIComponent(accessToken)}` : ''
      }`;
      const mime = (file.mimeType || '').toLowerCase();
      const ext = (file.extension || file.name.split('.').pop() || '').toLowerCase();

      // 1. PDF printing
      if (mime.includes('pdf') || ext === 'pdf') {
        const printWin = window.open(url, '_blank');
        if (printWin) {
          printWin.focus();
        } else {
          window.location.href = url;
        }
        return;
      }

      // 2. Image printing via dedicated print window
      if (mime.startsWith('image/')) {
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(`
            <!DOCTYPE html>
            <html>
              <head>
                <title>Print - ${file.name}</title>
                <style>
                  body { margin: 0; padding: 24px; display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #fff; }
                  img { max-width: 100%; max-height: 92vh; object-fit: contain; }
                  @media print { body { padding: 0; } img { max-width: 100%; height: auto; } }
                </style>
              </head>
              <body>
                <img src="${url}" onload="window.focus(); setTimeout(function(){ window.print(); }, 250);" />
              </body>
            </html>
          `);
          printWindow.document.close();
        }
        return;
      }

      // 3. Text / Code printing
      if (textContent || mime.startsWith('text/') || ['txt', 'md', 'json', 'csv', 'log', 'ts', 'js', 'py', 'html', 'css'].includes(ext)) {
        let content = textContent;
        if (!content) {
          try {
            const res = await fetch(url);
            if (res.ok) content = await res.text();
          } catch {}
        }
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(`
            <!DOCTYPE html>
            <html>
              <head>
                <title>Print - ${file.name}</title>
                <style>
                  body { font-family: monospace; padding: 24px; font-size: 13px; line-height: 1.5; color: #1e293b; background: #fff; }
                  h1 { font-family: sans-serif; font-size: 16px; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 16px; }
                  pre { white-space: pre-wrap; word-break: break-word; font-family: inherit; }
                  @media print { body { padding: 0; } }
                </style>
              </head>
              <body>
                <h1>${file.name}</h1>
                <pre>${(content || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
                <script>window.onload = function() { window.focus(); setTimeout(function(){ window.print(); }, 250); };</script>
              </body>
            </html>
          `);
          printWindow.document.close();
        }
        return;
      }

      // 4. Fallback for other documents
      const printWindow = window.open(url, '_blank');
      if (printWindow) {
        printWindow.onload = () => {
          try { printWindow.print(); } catch {}
        };
      }
    } catch {
      showToast('Could not print file', 'error');
    }
  };

  const handleDownloadFolder = async (folder: any) => {
    try {
      showToast(`Preparing ${folder.name}.zip...`);
      const { accessToken } = getStoredTokens();
      const res = await fetch(`${getApiUrl()}/drive/folders/${folder.id}/download`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (!res.ok) throw new Error('Folder download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${folder.name}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      showToast('Folder download failed', 'error');
    }
  };

  const handleBatchDownload = () => {
    const fileIds = selectedItems.filter((s) => s.type === 'file').map((s) => s.id);
    const folderIds = selectedItems.filter((s) => s.type === 'folder').map((s) => s.id);

    if (fileIds.length === 0 && folderIds.length === 0) return;

    if (fileIds.length === 1 && folderIds.length === 0) {
      const singleFile = files.find((f) => f.id === fileIds[0]);
      if (singleFile) {
        handleDownload(singleFile);
        return;
      }
    }

    if (folderIds.length === 1 && fileIds.length === 0) {
      const singleFolder = folders.find((f) => f.id === folderIds[0]);
      if (singleFolder) {
        handleDownloadFolder(singleFolder);
        return;
      }
    }

    const { accessToken } = getStoredTokens();
    const downloadUrl = `${getApiUrl()}/drive/batch/download?fileIds=${encodeURIComponent(
      fileIds.join(','),
    )}&folderIds=${encodeURIComponent(folderIds.join(','))}&token=${accessToken || ''}`;

    showToast(`Downloading ${selectedItems.length} selected items as .zip...`, 'success');
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = 'noor-drive-selection.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const saveStoragePreferences = async () => {
    try {
      await apiFetch('/drive/storage/preferences', {
        method: 'PATCH',
        body: JSON.stringify({
          preferredStorageBackend: selectedBackend,
          telegramConsentGiven: tgConsent,
          telegramChatTarget: tgTarget,
        }),
      });
      showToast('Storage preferences updated');
      setStorageModalOpen(false);
      loadUser();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const openSecuritySettings = async () => {
    setSecurityModalOpen(true);
    try {
      const list = await apiFetch('/auth/sessions');
      setSessions(list);
    } catch {}
  };

  const handleSetup2fa = async () => {
    try {
      const res = await apiFetch('/auth/2fa/setup', { method: 'POST' });
      setTwoFaQr(res.qrCodeDataUrl);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleVerify2fa = async () => {
    try {
      await apiFetch('/auth/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ code: twoFaCode }),
      });
      setTwoFaQr(null);
      setTwoFaCode('');
      showToast('Two-Factor Authentication enabled!');
      loadUser();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const openShareModal = async (type: 'file' | 'folder', id: string, name: string) => {
    if (view === 'vault') {
      showToast('Items inside Secret Vault are strictly private and cannot be shared publicly', 'error');
      return;
    }
    setShareModal({ type, id, name });
    setSharePermission(type === 'folder' ? 'EDITOR' : 'VIEWER');
    setShareExpiresHours(1440); // 2 Months default (60 days)
    try {
      const list = await apiFetch(`/shares?type=${type}&targetId=${id}`);
      setShareLinks(list || []);
    } catch {
      setShareLinks([]);
    }
  };

  const handleCreateShareLink = async (): Promise<string | null> => {
    if (!shareModal) return null;
    setCreatingShare(true);
    try {
      const created = await apiFetch('/shares', {
        method: 'POST',
        body: JSON.stringify({
          type: shareModal.type,
          targetId: shareModal.id,
          permission: sharePermission,
          expiresInHours: shareExpiresHours,
        }),
      });
      setShareLinks((prev) => [created, ...prev]);
      const url = `${window.location.origin}/share/${created.shareToken}`;
      await navigator.clipboard.writeText(url).catch(() => {});
      showToast('Share link created & copied!');
      return url;
    } catch (err: any) {
      showToast(err.message, 'error');
      return null;
    } finally {
      setCreatingShare(false);
    }
  };

  const getOrCreateShareUrl = async (): Promise<string | null> => {
    if (shareLinks.length > 0) {
      return `${window.location.origin}/share/${shareLinks[0].shareToken}`;
    }
    return await handleCreateShareLink();
  };

  const shareToWhatsApp = async () => {
    if (!shareModal) return;
    const url = await getOrCreateShareUrl();
    if (!url) return;
    const text = encodeURIComponent(`Check out "${shareModal.name}" on NOOR DRIVE:\n${url}`);
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const shareToTelegram = async () => {
    if (!shareModal) return;
    const url = await getOrCreateShareUrl();
    if (!url) return;
    const text = encodeURIComponent(`Check out "${shareModal.name}" on NOOR DRIVE`);
    window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${text}`, '_blank');
  };

  const shareToEmail = async () => {
    if (!shareModal) return;
    const url = await getOrCreateShareUrl();
    if (!url) return;
    const subject = encodeURIComponent(`Shared from NOOR DRIVE: ${shareModal.name}`);
    const body = encodeURIComponent(
      `I shared "${shareModal.name}" with you on NOOR DRIVE:\n\n${url}\n\nYou can view and download it directly.`,
    );
    window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
  };

  const shareNative = async () => {
    if (!shareModal) return;
    const url = await getOrCreateShareUrl();
    if (!url) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: shareModal.name,
          text: `Check out "${shareModal.name}" on NOOR DRIVE:`,
          url,
        });
      } catch {}
    } else {
      await navigator.clipboard.writeText(url).catch(() => {});
      showToast('Link copied to clipboard!');
    }
  };

  const handleRevokeShareLink = async (shareId: string) => {
    setShareLinks((prev) => prev.filter((s) => s.id !== shareId));
    try {
      await apiFetch(`/shares/${shareId}`, { method: 'DELETE' });
      showToast('Share link revoked');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {}
    clearStoredTokens();
    router.push('/login');
  };

  const isItemSelected = (type: 'file' | 'folder', id: string) =>
    selectedItems.some((s) => s.type === type && s.id === id);

  const toggleItemSelection = (type: 'file' | 'folder', id: string) => {
    setSelectedItems((prev) =>
      prev.some((s) => s.type === type && s.id === id)
        ? prev.filter((s) => !(s.type === type && s.id === id))
        : [...prev, { type, id }],
    );
  };

  const totalItemCount = folders.length + files.length;
  const isAllSelected = totalItemCount > 0 && selectedItems.length === totalItemCount;

  const toggleSelectAll = useCallback(() => {
    if (isAllSelected) {
      setSelectedItems([]);
    } else {
      const all: { type: 'file' | 'folder'; id: string }[] = [
        ...folders.map((f) => ({ type: 'folder' as const, id: f.id })),
        ...files.map((f) => ({ type: 'file' as const, id: f.id })),
      ];
      setSelectedItems(all);
    }
  }, [isAllSelected, folders, files]);

  const selectAllItems = useCallback(() => {
    const all: { type: 'file' | 'folder'; id: string }[] = [
      ...folders.map((f) => ({ type: 'folder' as const, id: f.id })),
      ...files.map((f) => ({ type: 'file' as const, id: f.id })),
    ];
    setSelectedItems(all);
  }, [folders, files]);

  toggleSelectAllRef.current = toggleSelectAll;

  const handleBulkAction = async (action: 'trash' | 'restore' | 'delete') => {
    if (selectedItems.length === 0) return;
    const targets = [...selectedItems];
    const targetIds = new Set(targets.map((t) => `${t.type}:${t.id}`));

    setFolders((prev) => prev.filter((f) => !targetIds.has(`folder:${f.id}`)));
    setFiles((prev) => prev.filter((f) => !targetIds.has(`file:${f.id}`)));
    setSelectedItems([]);

    try {
      const res = await apiFetch('/drive/bulk', {
        method: 'POST',
        body: JSON.stringify({ action, items: targets }),
      });
      const label =
        action === 'restore'
          ? 'Restored'
          : action === 'delete'
          ? 'Permanently deleted'
          : 'Moved to Trash';
      showToast(`${label} (${res.succeeded || targets.length} items)`);
      driveViewCache.clear();
      loadDrive(true);
      if (action === 'delete') loadUser();
    } catch (err: any) {
      showToast(err.message || 'Bulk action failed', 'error');
      loadDrive(true);
    }
  };

  const handleMoveItem = async (
    type: 'file' | 'folder',
    id: string,
    targetFolderId: string | null,
  ) => {
    if (type === 'folder' && id === targetFolderId) return;
    if (targetFolderId === folderId) return;

    if (type === 'file') {
      setFiles((prev) => prev.filter((f) => f.id !== id));
    } else {
      setFolders((prev) => prev.filter((f) => f.id !== id));
    }

    try {
      await apiFetch(`/drive/${type}/${id}/move`, {
        method: 'PATCH',
        body: JSON.stringify({ parentId: targetFolderId }),
      });
      showToast('Moved successfully');
      driveViewCache.clear();
      loadDrive(true);
    } catch (err: any) {
      showToast(err.message || 'Move failed', 'error');
      loadDrive(true);
    }
  };

  const handleDropItems = useCallback(async (dataTransfer: DataTransfer) => {
    const rawFiles = dataTransfer.files ? Array.from(dataTransfer.files) : [];
    const items = dataTransfer.items;

    // Fast-path: if no items or browser doesn't support webkitGetAsEntry
    if (!items || items.length === 0 || !items[0]?.webkitGetAsEntry) {
      if (rawFiles.length > 0) handleUploadFiles(rawFiles);
      return;
    }

    const collectedFiles: File[] = [];
    const emptyDirs: string[] = [];
    let hasDirectories = false;

    const readEntry = async (entry: any, pathPrefix = ''): Promise<void> => {
      if (!entry) return;
      if (entry.isFile) {
        await new Promise<void>((resolve) => {
          entry.file(
            (file: File) => {
              if (pathPrefix) {
                const rel = `${pathPrefix}${file.name}`;
                (file as any)._relativePath = rel;
              }
              collectedFiles.push(file);
              resolve();
            },
            () => resolve(),
          );
        });
      } else if (entry.isDirectory) {
        const lowerName = (entry.name || '').toLowerCase();
        if (
          [
            'node_modules',
            '.git',
            '.next',
            '.cache',
            'dist',
            'build',
            '.venv',
            'venv',
            '__pycache__',
            '.dart_tool',
            '.idea',
            '.vscode',
          ].includes(lowerName)
        ) {
          // Skip massive system/dependency folders during drag & drop traversal
          return;
        }
        hasDirectories = true;
        const reader = entry.createReader();
        const entries: any[] = await new Promise((resolve) => {
          const all: any[] = [];
          const readBatch = () => {
            reader.readEntries(
              (batch: any[]) => {
                if (batch.length === 0) resolve(all);
                else {
                  all.push(...batch);
                  readBatch();
                }
              },
              () => resolve(all),
            );
          };
          readBatch();
        });
        if (entries.length === 0) {
          emptyDirs.push(`${pathPrefix}${entry.name}`);
        } else {
          for (const child of entries) {
            await readEntry(child, `${pathPrefix}${entry.name}/`);
          }
        }
      }
    };

    const entries: any[] = [];
    for (let i = 0; i < items.length; i++) {
      try {
        const entry = items[i].webkitGetAsEntry?.();
        if (entry) entries.push(entry);
      } catch {}
    }

    if (entries.length > 0) {
      for (const entry of entries) {
        await readEntry(entry);
      }
      for (const dirName of emptyDirs) {
        try {
          const parts = dirName.split('/').filter(Boolean);
          let parent = folderId;
          for (const part of parts) {
            const created = await apiFetch('/drive/folders', {
              method: 'POST',
              body: JSON.stringify({ name: part, parentId: parent || undefined }),
            });
            parent = created.id;
          }
        } catch {}
      }
      if (emptyDirs.length > 0 && collectedFiles.length === 0) {
        showToast('Folder uploaded');
        driveViewCache.clear();
        loadDrive(true);
      }
      if (collectedFiles.length > 0) {
        handleUploadFiles(collectedFiles);
      } else if (rawFiles.length > 0) {
        handleUploadFiles(rawFiles);
      }
    } else if (rawFiles.length > 0) {
      handleUploadFiles(rawFiles);
    }
  }, [folderId, handleUploadFiles, loadDrive]);

  // Keep ref in sync so the stable drag listener always calls the latest version
  handleDropItemsRef.current = handleDropItems;

  // Sorted items based on user selection
  const sortedFolders = [...folders].sort((a, b) => {
    if (sortBy === 'name') {
      const cmp = a.name.localeCompare(b.name);
      return sortOrder === 'asc' ? cmp : -cmp;
    }
    if (sortBy === 'date') {
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      return sortOrder === 'asc' ? ta - tb : tb - ta;
    }
    return 0;
  });

  const sortedFiles = [...files].sort((a, b) => {
    if (sortBy === 'name') {
      const cmp = a.name.localeCompare(b.name);
      return sortOrder === 'asc' ? cmp : -cmp;
    }
    if (sortBy === 'size') {
      const sa = Number(a.sizeBytes || 0);
      const sb = Number(b.sizeBytes || 0);
      return sortOrder === 'asc' ? sa - sb : sb - sa;
    }
    if (sortBy === 'date') {
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      return sortOrder === 'asc' ? ta - tb : tb - ta;
    }
    return 0;
  });

  const storageBreakdown = (() => {
    let imagesBytes = 0;
    let videoBytes = 0;
    let docBytes = 0;
    let otherBytes = 0;

    for (const f of files) {
      const sz = Number(f.sizeBytes || 0);
      const mime = f.mimeType || '';
      if (mime.startsWith('image/')) imagesBytes += sz;
      else if (mime.startsWith('video/') || mime.startsWith('audio/')) videoBytes += sz;
      else if (mime.includes('pdf') || mime.startsWith('text/') || mime.includes('word') || mime.includes('document')) docBytes += sz;
      else otherBytes += sz;
    }
    const total = Math.max(1, imagesBytes + videoBytes + docBytes + otherBytes);
    return {
      imagesBytes,
      videoBytes,
      docBytes,
      otherBytes,
      imagesPct: Math.round((imagesBytes / total) * 100),
      videoPct: Math.round((videoBytes / total) * 100),
      docPct: Math.round((docBytes / total) * 100),
      otherPct: Math.round((otherBytes / total) * 100),
    };
  })();

  const isUnlimitedQuota = !user?.storageQuotaBytes || Number(user.storageQuotaBytes) === 0;
  const usedPercent = user
    ? isUnlimitedQuota
      ? 5
      : Math.min(
          100,
          Math.round((Number(user.usedStorageBytes) / Math.max(1, Number(user.storageQuotaBytes))) * 100),
        )
    : 0;

  const navItems: { id: ViewMode; label: string; icon: any }[] = [
    { id: 'my-drive', label: 'My Drive', icon: HardDrive },
    { id: 'vault', label: 'Secret Vault', icon: isVaultUnlocked ? Unlock : Lock },
    { id: 'recent', label: 'Recent', icon: Clock },
    { id: 'starred', label: 'Starred', icon: Star },
    { id: 'photos', label: 'Photos', icon: ImageIcon },
    { id: 'videos', label: 'Videos', icon: Video },
    { id: 'documents', label: 'Documents', icon: FileText },
    { id: 'trash', label: 'Trash', icon: Trash2 },
  ];

  return (
    <div className="min-h-screen flex bg-[#f6f7f9] dark:bg-[#0b0f17] text-zinc-900 dark:text-slate-100 relative overflow-hidden">
      {/* 3D Three.js Constellation Background */}
      <ThreeConstellationBackground isDark={darkMode} opacity={darkMode ? 0.35 : 0.22} />

      {/* Top Animated Navigation Loading Indicator */}
      {(loading || navigatingFolderId) && (
        <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-gradient-to-r from-indigo-500 via-sky-400 to-indigo-600 animate-pulse shadow-xs" />
      )}

      {/* Drag & Drop Overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 bg-indigo-500/20 backdrop-blur-xs border-4 border-dashed border-indigo-500 flex items-center justify-center pointer-events-none transition-all">
          <div className="bg-white dark:bg-slate-900 px-10 py-8 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 text-center animate-in fade-in zoom-in-95">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center mx-auto mb-3 shadow-inner">
              <Upload className="w-8 h-8 animate-bounce text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="text-xl font-bold text-slate-900 dark:text-white">
              Drop files anywhere to upload
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 font-medium">
              Uploading directly to NOOR DRIVE
            </p>
          </div>
        </div>
      )}

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs md:hidden"
        />
      )}

      {/* Responsive Dual-Side / Single-Side Sidebar */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 ${
          dualSideMode ? 'md:w-68 md:flex' : 'md:hidden'
        } w-68 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 flex flex-col transition-all duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } ${dualSideMode ? 'md:translate-x-0' : ''}`}
      >
        <div className="p-5 flex items-center justify-between">
          <div
            onClick={() => {
              setSearch('');
              navigateDrive('my-drive', null);
            }}
            className="flex items-center gap-3 cursor-pointer group select-none"
            title="Go to NOOR DRIVE Root (/)"
          >
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 to-sky-500 flex items-center justify-center shadow-md shadow-indigo-500/20 group-hover:scale-105 transition-transform">
              <HardDrive className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-base tracking-tight block leading-none text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                NOOR DRIVE
              </span>
              <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                Personal Vault
              </span>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="md:hidden p-1 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Primary Action Buttons — Native label triggers system file dialog without JS block */}
        <div className="px-4 mb-5 space-y-2">
          <div className="flex gap-2">
            <label
              style={{ backgroundColor: accentColor }}
              className="flex-1 py-2.5 px-3 rounded-xl hover:opacity-90 text-white text-sm font-semibold shadow-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer select-none"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                style={{ position: 'fixed', top: '-10000px', left: '-10000px', opacity: 0, width: '1px', height: '1px' }}
                onChange={(e) => {
                  const target = e.target;
                  const picked = target.files ? Array.from(target.files) : [];
                  if (picked.length > 0) handleUploadFiles(picked);
                  setTimeout(() => {
                    try { target.value = ''; } catch {}
                  }, 100);
                }}
              />
              <Upload className="w-4 h-4" />
              <span>Upload File</span>
            </label>
            <button
              type="button"
              onClick={() => setNewFolderOpen(true)}
              title="New Folder"
              className="p-2.5 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition border border-slate-200/90 dark:border-slate-700 shadow-xs active:scale-[0.98]"
            >
              <FolderPlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            </button>
          </div>
          <label className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition border border-slate-200/90 dark:border-slate-700 shadow-xs active:scale-[0.98] cursor-pointer select-none">
            <input
              ref={(el) => {
                folderInputRef.current = el;
                if (el) {
                  el.setAttribute('webkitdirectory', '');
                  el.setAttribute('directory', '');
                  (el as any).webkitdirectory = true;
                }
              }}
              type="file"
              multiple
              style={{ position: 'fixed', top: '-10000px', left: '-10000px', opacity: 0, width: '1px', height: '1px' }}
              onChange={(e) => {
                const target = e.target;
                const picked = target.files ? Array.from(target.files) : [];
                if (picked.length > 0) handleUploadFiles(picked);
                setTimeout(() => {
                  try { target.value = ''; } catch {}
                }, 100);
              }}
            />
            <FolderIcon className="w-3.5 h-3.5 text-amber-500" />
            <span>Upload Folder</span>
          </label>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id === 'vault' && !isVaultUnlocked) {
                    setVaultPinModalOpen(true);
                    setSidebarOpen(false);
                    return;
                  }
                  navigateDrive(item.id, null);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-zinc-100 text-zinc-950 font-semibold dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-600 dark:text-slate-400 hover:bg-zinc-100/70 dark:hover:bg-slate-800/60 hover:text-zinc-900'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${active ? 'text-blue-600 dark:text-blue-400' : ''}`} />
                  <span>{item.label}</span>
                </div>
                {item.id === 'vault' && (
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold uppercase tracking-wider ${
                    isVaultUnlocked ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  }`}>
                    {isVaultUnlocked ? 'Unlocked' : 'PIN'}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 space-y-1">
            <p className="px-3.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Vault &amp; Security
            </p>
            <button
              onClick={() => setStorageModalOpen(true)}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition"
            >
              <Database className="w-4 h-4 text-sky-500" />
              <span>Cloud Storage</span>
            </button>
            <button
              onClick={openSecuritySettings}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition"
            >
              <Shield className="w-4 h-4 text-emerald-500" />
              <span>Passcode &amp; 2FA</span>
            </button>
            <button
              onClick={() => {
                setAppDownloadModalOpen(true);
                fetch(`${getApiUrl()}/shares/app-release`)
                  .then((r) => (r.ok ? r.json() : null))
                  .then((d) => {
                    if (d?.platforms) setReleasePlatforms(d.platforms);
                    if (d?.sizeBytes) setApkSizeBytes(String(d.sizeBytes));
                    if (d?.version) setApkVersion(d.version);
                  })
                  .catch(() => {});
              }}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition"
            >
              <HardDrive className="w-4 h-4 text-indigo-500" />
              <span>Download Apps (Desktop &amp; Mobile)</span>
            </button>
          </div>
        </nav>

        {/* Storage Quota Card */}
        <div className="p-4 m-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-indigo-500" /> Storage
            </span>
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">{usedPercent}%</span>
          </div>
          <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden mb-2">
            <div
              className="h-full bg-gradient-to-r from-indigo-600 to-sky-500 rounded-full transition-all duration-500"
              style={{ width: `${usedPercent}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {user
              ? isUnlimitedQuota
                ? `${formatBytes(user.usedStorageBytes)} used (Unlimited Storage)`
                : `${formatBytes(user.usedStorageBytes)} of ${formatBytes(user.storageQuotaBytes)}`
              : '...'}
          </p>
          <button
            onClick={() => openStorageCleaner()}
            className="w-full mt-2.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-700 hover:bg-indigo-50 dark:hover:bg-slate-600 border border-slate-200 dark:border-slate-600 text-indigo-600 dark:text-indigo-400 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Clean Duplicates & Space</span>
          </button>
          <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/60 flex items-center justify-between text-[11px]">
            <span className="text-slate-500 flex items-center gap-1">
              <Send className="w-3 h-3 text-sky-500" />
              Noor Cloud
            </span>
            <div className="flex items-center gap-1.5">
              {['#18181b', '#2563eb', '#4f46e5', '#059669', '#e11d48'].map((hex) => (
                <button
                  key={hex}
                  onClick={() => {
                    setAccentColor(hex);
                    localStorage.setItem('noor_accent_color', hex);
                  }}
                  title="Customize Theme Color"
                  style={{ backgroundColor: hex }}
                  className={`w-3.5 h-3.5 rounded-full transition ${
                    accentColor === hex ? 'ring-2 ring-offset-1 ring-slate-400 scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Crisp White Top Header */}
        <header className="px-4 md:px-8 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl sticky top-0 z-30 space-y-2.5 sm:space-y-0">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-2.5 flex-1 max-w-xl min-w-0">
              <button
                onClick={() => {
                  if (typeof window !== 'undefined' && window.innerWidth >= 768) {
                    setDualSideMode((prev) => {
                      const next = !prev;
                      try { localStorage.setItem('noor_dual_side', String(next)); } catch {}
                      return next;
                    });
                  } else {
                    setSidebarOpen(true);
                  }
                }}
                className="p-1.5 sm:p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 text-slate-600 dark:text-slate-300 transition"
                title={dualSideMode ? 'Toggle Dual-Side / Single-Side View' : 'Open Navigation'}
                aria-label="Toggle navigation"
              >
                {dualSideMode ? <PanelLeft className="w-5 h-5 hidden md:block" /> : <PanelLeftClose className="w-5 h-5 hidden md:block text-indigo-500" />}
                <Menu className="w-5 h-5 md:hidden" />
              </button>

              {/* Mobile Brand Title */}
              <div className="sm:hidden flex items-center gap-1.5 font-bold text-slate-900 dark:text-white text-xs tracking-tight shrink-0">
                <div className="w-6 h-6 rounded-lg bg-gradient-to-tr from-indigo-600 to-sky-500 flex items-center justify-center text-white text-[11px] shadow-xs font-black">
                  N
                </div>
                <span className="truncate max-w-[105px]">NOOR DRIVE</span>
              </div>

              {/* Desktop / Tablet Search Bar */}
              <div className="relative flex-1 min-w-0 hidden sm:block">
                <Search className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-slate-400 absolute left-3 sm:left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search files, folders..."
                  className="w-full pl-8 sm:pl-11 pr-7 sm:pr-4 py-1.5 sm:py-2.5 rounded-xl sm:rounded-2xl bg-slate-100/90 dark:bg-slate-800/90 border border-transparent focus:bg-white dark:focus:bg-slate-900 focus:border-indigo-500/40 text-xs sm:text-sm focus:outline-none transition"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {!isOnline && (
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-xs font-semibold shrink-0">
                  <AlertCircle className="w-3.5 h-3.5 animate-pulse" />
                  <span className="hidden sm:inline">Offline</span>
                </div>
              )}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 sm:p-1 rounded-xl shrink-0">
                <button
                  onClick={() => setLayout('grid')}
                  className={`p-1.5 rounded-lg transition ${
                    layout === 'grid'
                      ? 'bg-white dark:bg-slate-700 shadow-xs text-indigo-600'
                      : 'text-slate-500'
                  }`}
                  title="Grid View"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setLayout('list')}
                  className={`p-1.5 rounded-lg transition ${
                    layout === 'list'
                      ? 'bg-white dark:bg-slate-700 shadow-xs text-indigo-600'
                      : 'text-slate-500'
                  }`}
                  title="List View"
                >
                  <List className="w-4 h-4" />
                </button>
              </div>

              {/* Select All Toggle Button */}
              {totalItemCount > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className={`hidden xl:flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold shadow-xs transition active:scale-95 ${
                    isAllSelected
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : selectedItems.length > 0
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-300'
                      : 'bg-white dark:bg-slate-800 border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
                  }`}
                  title={isAllSelected ? 'Deselect All (Ctrl+A)' : 'Select All (Ctrl+A)'}
                >
                  {isAllSelected ? (
                    <CheckSquare className="w-3.5 h-3.5" />
                  ) : selectedItems.length > 0 ? (
                    <MinusSquare className="w-3.5 h-3.5" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isAllSelected ? 'Deselect All' : 'Select All'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-black/10 dark:bg-white/10 text-[10px] font-mono">
                    {selectedItems.length > 0
                      ? `${selectedItems.length}/${totalItemCount}`
                      : totalItemCount}
                  </span>
                </button>
              )}

              {/* Sort Menu */}
              <div className="relative hidden lg:block">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSortMenuOpen((prev) => !prev);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold shadow-xs transition ${
                    sortMenuOpen
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-600 dark:bg-slate-800 dark:border-indigo-500'
                      : 'bg-white dark:bg-slate-800 border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
                  }`}
                  title="Sort options"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
                  <span className="capitalize">
                    {sortBy === 'name' ? 'Name' : sortBy === 'size' ? 'Size' : 'Date'} ({sortOrder === 'asc' ? '↑' : '↓'})
                  </span>
                </button>
                {sortMenuOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 mt-1.5 w-44 py-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 text-xs text-slate-700 dark:text-slate-200 animate-in fade-in zoom-in-95"
                  >
                    <p className="px-3 py-1 text-[10px] font-bold uppercase text-slate-400">Sort by</p>
                    {[
                      { id: 'date', label: 'Upload date' },
                      { id: 'name', label: 'File name' },
                      { id: 'size', label: 'File size' },
                    ].map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          if (sortBy === s.id) {
                            setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                          } else {
                            setSortBy(s.id as any);
                            setSortOrder('desc');
                          }
                          setSortMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition ${
                          sortBy === s.id ? 'font-bold text-indigo-600 dark:text-indigo-400' : ''
                        }`}
                      >
                        <span>{s.label}</span>
                        {sortBy === s.id && <span>{sortOrder === 'asc' ? '↑ Asc' : '↓ Desc'}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Spotlight Command Palette (⌘K / Ctrl+K) */}
              <button
                type="button"
                onClick={() => setSpotlightOpen(true)}
                title="Spotlight Search & Quick Actions (⌘K)"
                className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-300 transition shadow-xs"
              >
                <Command className="w-3.5 h-3.5 text-indigo-500" />
                <span>Spotlight</span>
                <kbd className="px-1 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-700 font-mono text-slate-500 dark:text-slate-400">⌘K</kbd>
              </button>

              {/* Apps Download Hub Button */}
              <button
                type="button"
                onClick={() => {
                  setAppDownloadModalOpen(true);
                  fetch(`${getApiUrl()}/shares/app-release`)
                    .then((r) => (r.ok ? r.json() : null))
                    .then((d) => {
                      if (d?.platforms) setReleasePlatforms(d.platforms);
                      if (d?.sizeBytes) setApkSizeBytes(String(d.sizeBytes));
                      if (d?.version) setApkVersion(d.version);
                    })
                    .catch(() => {});
                }}
                title="Download Apps for Windows, Mac, Linux, Android & iOS"
                className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 transition shadow-xs shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Apps</span>
              </button>

              {/* Dual-Side / Single-Side View Switcher */}
              <button
                type="button"
                onClick={() => {
                  setDualSideMode((prev) => {
                    const next = !prev;
                    try { localStorage.setItem('noor_dual_side', String(next)); } catch {}
                    showToast(next ? 'Dual-Side (Split) View Active' : 'Single-Side (Full Width) View Active', 'success');
                    return next;
                  });
                }}
                title={dualSideMode ? 'Switch to Single-Side View (Full Width)' : 'Switch to Dual-Side View (Split Sidebar)'}
                className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold shadow-xs transition ${
                  dualSideMode
                    ? 'border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400'
                    : 'border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{dualSideMode ? 'Dual-Side' : 'Single-Side'}</span>
              </button>

              {/* Info Inspector Toggle */}
              <button
                onClick={() => setInfoPanelOpen((prev) => !prev)}
                className={`hidden xl:flex p-2 rounded-xl transition border shadow-xs ${
                  infoPanelOpen
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-600 dark:bg-slate-800 dark:border-indigo-500'
                    : 'bg-white dark:bg-slate-800 border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                }`}
                title="View details & properties (I)"
              >
                <Info className="w-4 h-4" />
              </button>

              {/* Keyboard Shortcuts Cheat Sheet (?) */}
              <button
                onClick={() => setShortcutsModalOpen(true)}
                className="hidden xl:flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 hover:text-indigo-600 transition shadow-xs"
                title="Keyboard Shortcuts Cheat Sheet (?)"
              >
                <Keyboard className="w-4 h-4" />
                <span className="text-xs font-semibold">Shortcuts</span>
              </button>

              <button
                onClick={() => setDarkMode(!darkMode)}
                className="p-1.5 sm:p-2 rounded-xl bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition shrink-0"
                title="Toggle Light/Dark Mode"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-2 rounded-xl bg-white hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-500/10 text-slate-700 dark:text-slate-200 hover:text-rose-600 border border-slate-200/90 dark:border-slate-700 hover:border-rose-200 text-xs font-semibold shadow-xs transition shrink-0"
                title="Lock Drive"
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Lock Vault</span>
              </button>

              <img
                src="/owner.jpg"
                alt="Sheikh Noor Abdullah"
                title="Sheikh Noor Abdullah (Owner)"
                onClick={openSecuritySettings}
                className="w-7 h-7 sm:w-9 sm:h-9 rounded-full object-cover object-top border-2 border-indigo-500/30 cursor-pointer hover:scale-105 transition shadow-xs shrink-0"
              />
            </div>
          </div>

          {/* Full-width Search Bar on Mobile */}
          <div className="relative sm:hidden">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files & folders..."
              className="w-full pl-10 pr-9 py-2 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-transparent focus:bg-white dark:focus:bg-slate-900 focus:border-indigo-500/40 text-sm focus:outline-none transition shadow-2xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Drive Workspace & Inspector Container */}
        <div className="flex-1 flex min-h-0 overflow-hidden relative">
          <main
          onContextMenu={(e) => {
            if ((e.target as HTMLElement)?.closest('input, textarea, button, a, [role="dialog"]')) return;
            e.preventDefault();
            setContextMenu({
              x: Math.min(e.clientX, typeof window !== 'undefined' ? window.innerWidth - 240 : 500),
              y: Math.min(e.clientY, typeof window !== 'undefined' ? window.innerHeight - 260 : 500),
              target: { type: 'blank' },
            });
          }}
          className="flex-1 px-3 sm:px-6 md:px-8 pt-3 sm:pt-6 pb-24 md:pb-8 overflow-y-auto space-y-5 sm:space-y-6 max-w-full overflow-x-hidden min-w-0"
        >
          <VaultHealthBanner />

          {/* Quick Overview Cards (Only on My Drive root) */}
          {view === 'my-drive' && !folderId && !search && (
            <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 overflow-x-auto pb-1 sm:pb-0">
              <div className="min-w-[140px] sm:min-w-0 p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex items-center gap-3 shrink-0">
                <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Files Here</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{files.length}</p>
                </div>
              </div>

              <div className="min-w-[140px] sm:min-w-0 p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex items-center gap-3 shrink-0">
                <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                  <FolderIcon className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Folders</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{folders.length}</p>
                </div>
              </div>

              <div
                onClick={() => setStorageModalOpen(true)}
                className="min-w-[155px] sm:min-w-0 p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex items-center gap-3 cursor-pointer hover:border-sky-300 transition shrink-0"
              >
                <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-500/10 text-sky-600 flex items-center justify-center shrink-0">
                  <Send className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">Storage Engine</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    Noor Cloud
                  </p>
                </div>
              </div>

              <div className="min-w-[140px] sm:min-w-0 p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex items-center gap-3 shrink-0">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">Used Space</p>
                  <p className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {user ? formatBytes(user.usedStorageBytes) : '0 B'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {selectedItems.length > 0 && (
            <div className="p-3 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-indigo-700 dark:text-indigo-200">
                  {selectedItems.length} selected
                </span>
                <button
                  onClick={toggleSelectAll}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-300 hover:underline"
                >
                  {isAllSelected ? 'Deselect All' : `Select All (${totalItemCount})`}
                </button>
                <button
                  onClick={() => setSelectedItems([])}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400"
                >
                  Clear
                </button>
              </div>
              <div className="flex items-center gap-2">
                {view === 'trash' ? (
                  <>
                    <button
                      onClick={() => handleBulkAction('restore')}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition"
                    >
                      Restore Selected
                    </button>
                    <button
                      onClick={() =>
                        setConfirmModal({
                          title: `Delete ${selectedItems.length} items forever?`,
                          description:
                            'All selected items will be permanently deleted from NOOR DRIVE and cannot be recovered.',
                          confirmText: 'Delete Forever',
                          onConfirm: () => handleBulkAction('delete'),
                        })
                      }
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition"
                    >
                      Delete Forever
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={handleBatchDownload}
                      className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 transition flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5 text-sky-500" />
                      <span>Download Selected ({selectedItems.length})</span>
                    </button>
                    <button
                      onClick={() =>
                        setConfirmModal({
                          title: `Move ${selectedItems.length} items to Trash?`,
                          description: 'You can restore selected items later from Trash.',
                          confirmText: 'Move to Trash',
                          onConfirm: () => handleBulkAction('trash'),
                        })
                      }
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition"
                    >
                      Move to Trash
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Smart Search Filter Pills & Mobile Sort */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1 no-scrollbar text-xs w-full max-w-full">
            <div className="flex items-center gap-1.5 shrink-0">
              {[
                { id: 'all', label: 'All Files' },
                { id: 'pdf', label: 'PDFs' },
                { id: 'image', label: 'Photos & Images' },
                { id: 'video', label: 'Videos' },
                { id: 'audio', label: 'Audio' },
                { id: 'document', label: 'Documents' },
                { id: 'archive', label: 'Archives (Zip)' },
              ].map((pill) => (
                <button
                  key={pill.id}
                  onClick={() => setFilterType(pill.id)}
                  className={`px-3 py-1.5 rounded-full font-medium transition shrink-0 ${
                    filterType === pill.id
                      ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shadow-xs font-semibold'
                      : 'bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* Mobile Quick Sort Button */}
            <div className="sm:hidden relative shrink-0">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setSortMenuOpen((prev) => !prev);
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold shadow-xs"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-indigo-500" />
                <span className="capitalize">{sortBy}</span>
              </button>
              {sortMenuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 mt-1.5 w-44 py-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 text-xs text-slate-700 dark:text-slate-200 animate-in fade-in zoom-in-95"
                >
                  <p className="px-3 py-1 text-[10px] font-bold uppercase text-slate-400">Sort by</p>
                  {[
                    { id: 'date', label: 'Upload date' },
                    { id: 'name', label: 'File name' },
                    { id: 'size', label: 'File size' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        if (sortBy === s.id) {
                          setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                        } else {
                          setSortBy(s.id as any);
                          setSortOrder('desc');
                        }
                        setSortMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition ${
                        sortBy === s.id ? 'font-bold text-indigo-600 dark:text-indigo-400' : ''
                      }`}
                    >
                      <span>{s.label}</span>
                      {sortBy === s.id && <span>{sortOrder === 'asc' ? '↑ Asc' : '↓ Desc'}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 30-Day Trash Auto-Purge Alert Banner */}
          {view === 'trash' && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  <strong>30-Day Auto Purge:</strong> Items in Trash are automatically deleted forever after 30 days.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={async () => {
                    try {
                      await apiFetch('/drive/trash/purge-expired', { method: 'DELETE' });
                      showToast('Purged expired items (>30 days old)', 'success');
                      loadDrive(true);
                    } catch (e: any) {
                      showToast(e.message || 'Purge failed', 'error');
                    }
                  }}
                  className="px-2.5 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-200 font-semibold text-xs transition"
                >
                  Purge Expired Now
                </button>
                <button
                  onClick={() => {
                    setConfirmModal({
                      title: 'Empty Trash completely?',
                      description: 'All items currently in Trash will be permanently deleted and cannot be recovered.',
                      confirmText: 'Empty Trash',
                      onConfirm: () => handleEmptyTrash(),
                    });
                  }}
                  className="px-2.5 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition"
                >
                  Empty Trash
                </button>
              </div>
            </div>
          )}

          {/* Secret Vault Protected Header */}
          {view === 'vault' && isVaultUnlocked && (
            <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-900 dark:text-indigo-200 flex items-center justify-between gap-3 text-xs sm:text-sm">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <span>
                  <strong>Secret Vault Unlocked:</strong> Hidden from standard My Drive view. Protected by your PIN.
                </span>
              </div>
              <button
                onClick={() => {
                  setIsVaultUnlocked(false);
                  navigateDrive('my-drive', null);
                  showToast('Secret Vault locked 🔒', 'success');
                }}
                className="px-2.5 py-1 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-semibold text-xs transition shrink-0"
              >
                Lock Vault Now
              </button>
            </div>
          )}

          {/* In-Folder Dedicated Back & Exit Banner */}
          {folderId && (
            <div className="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 shadow-xs">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  onClick={() => {
                    if (breadcrumbs.length > 1) {
                      navigateDrive(view, breadcrumbs[breadcrumbs.length - 2].id);
                    } else {
                      navigateDrive(view, null);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition active:scale-95 shrink-0"
                  title="Go back to parent folder"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 min-w-0 truncate">
                  <FolderIcon className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="truncate">
                    {breadcrumbs.length > 0 ? breadcrumbs[breadcrumbs.length - 1].name : 'Current Folder'}
                  </span>
                </div>
              </div>
              <button
                onClick={() => navigateDrive(view, null)}
                className="text-xs font-semibold text-slate-600 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-400 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs transition shrink-0"
              >
                Exit to Home
              </button>
            </div>
          )}

          {/* Breadcrumbs + In-App Back Button */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm overflow-x-auto no-scrollbar py-1 min-w-0 flex-1">
              {(folderId || view !== 'my-drive') && (
                <button
                  onClick={() => {
                    if (breadcrumbs.length > 1) {
                      navigateDrive(view, breadcrumbs[breadcrumbs.length - 2].id);
                    } else if (folderId) {
                      navigateDrive(view, null);
                    } else {
                      navigateDrive('my-drive', null);
                    }
                  }}
                  title="Go Back"
                  className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 shadow-xs transition active:scale-95 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={() => navigateDrive(view, null)}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('application/x-noor-item')) {
                    e.preventDefault();
                    e.stopPropagation();
                    setDragTargetFolderId('root');
                  }
                }}
                onDragLeave={() => setDragTargetFolderId((prev) => (prev === 'root' ? null : prev))}
                onDrop={(e) => {
                  const raw = e.dataTransfer.getData('application/x-noor-item');
                  if (raw) {
                    e.preventDefault();
                    e.stopPropagation();
                    setDragTargetFolderId(null);
                    try {
                      const item = JSON.parse(raw);
                      handleMoveItem(item.type, item.id, null);
                    } catch {}
                  }
                }}
                className={`font-bold text-lg text-slate-900 dark:text-white hover:text-indigo-600 transition capitalize px-1.5 py-0.5 rounded-lg shrink-0 ${
                  dragTargetFolderId === 'root' ? 'ring-2 ring-indigo-500 bg-indigo-50 dark:bg-indigo-500/20' : ''
                }`}
              >
                {view.replace('-', ' ')}
              </button>
              {breadcrumbs.map((crumb) => (
                <div key={crumb.id} className="flex items-center gap-1.5 shrink-0">
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  <button
                    onClick={() => navigateDrive(view, crumb.id)}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes('application/x-noor-item')) {
                        e.preventDefault();
                        e.stopPropagation();
                        setDragTargetFolderId(crumb.id);
                      }
                    }}
                    onDragLeave={() => setDragTargetFolderId((prev) => (prev === crumb.id ? null : prev))}
                    onDrop={(e) => {
                      const raw = e.dataTransfer.getData('application/x-noor-item');
                      if (raw) {
                        e.preventDefault();
                        e.stopPropagation();
                        setDragTargetFolderId(null);
                        try {
                          const item = JSON.parse(raw);
                          handleMoveItem(item.type, item.id, crumb.id);
                        } catch {}
                      }
                    }}
                    className={`font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition px-1.5 py-0.5 rounded-lg shrink-0 ${
                      dragTargetFolderId === crumb.id ? 'ring-2 ring-indigo-500 bg-indigo-50 dark:bg-indigo-500/20' : ''
                    }`}
                  >
                    {crumb.name}
                  </button>
                </div>
              ))}
            </div>
            {view === 'trash' && (folders.length > 0 || files.length > 0) && (
              <button
                onClick={() =>
                  setConfirmModal({
                    title: 'Empty Trash?',
                    description:
                      'All files and folders in Trash will be permanently deleted from NOOR DRIVE.',
                    confirmText: 'Empty Trash',
                    onConfirm: handleEmptyTrash,
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" /> Empty Trash
              </button>
            )}
          </div>

          {/* Interrupted Upload Recovery Banner (after refresh or browser restart) */}
          {interruptedUploads.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-white truncate">
                    Interrupted upload detected ({interruptedUploads.length} file{interruptedUploads.length > 1 ? 's' : ''})
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    Upload was stopped when the page was refreshed. Click Resume to continue uploading.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleResumeInterruptedUploads}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-sm"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Resume Upload
                </button>
                <button
                  onClick={handleDismissInterruptedUploads}
                  className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Active Uploads Banner with MB, Speed, and ETA */}
          {uploadingFiles.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-800/40 shadow-xs">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 animate-pulse" />
                  <span>
                    Upload in progress ({uploadingFiles.length} file{uploadingFiles.length > 1 ? 's' : ''}) — please keep this tab open and do not refresh or close.
                  </span>
                </div>
              </div>
              {uploadingFiles.map((u) => (
                <div
                  key={u.id}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/30 shadow-sm space-y-2"
                >
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Loader2 className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
                      <span className="font-semibold text-slate-800 dark:text-white truncate">
                        {u.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold text-indigo-600">
                        {u.progress.phase === 'telegram'
                          ? 'Saving to NOOR DRIVE...'
                          : `${u.progress.percent}%`}
                      </span>
                      <button
                        onClick={() => u.controller.abort()}
                        title="Cancel Upload"
                        className="p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-600 to-sky-500 rounded-full transition-all duration-150"
                      style={{ width: `${u.progress.percent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {formatBytes(u.progress.loadedBytes)} / {formatBytes(u.progress.totalBytes)}
                    </span>
                    <span>
                      {u.progress.phase === 'telegram'
                        ? 'Finalizing in NOOR DRIVE...'
                        : `${formatBytes(u.progress.speedBytesPerSec)}/s • ${formatEta(
                            u.progress.etaSeconds,
                          )}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {view === 'vault' && !isVaultUnlocked ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl flex flex-col items-center justify-center py-20 text-center shadow-xs">
              <div className="w-20 h-20 rounded-3xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-4 shadow-inner">
                <Lock className="w-10 h-10" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                Secret Vault is Locked
              </h3>
              <p className="text-sm text-slate-500 max-w-sm mt-1.5 mb-6">
                Enter your 6-digit Secret PIN to view and manage your private files and documents.
              </p>
              <button
                onClick={() => setVaultPinModalOpen(true)}
                className="px-6 py-2.5 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 font-bold text-sm shadow-md hover:scale-105 active:scale-95 transition"
              >
                Unlock Secret Vault 🔒
              </button>
            </div>
          ) : loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-36 rounded-2xl bg-white dark:bg-slate-800/60 border border-slate-200/60 animate-pulse"
                />
              ))}
            </div>
          ) : folders.length === 0 && files.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl flex flex-col items-center justify-center py-20 text-center shadow-xs">
              <div className="w-16 h-16 rounded-2xl bg-indigo-50 dark:bg-slate-800 flex items-center justify-center mb-4">
                <Upload className="w-7 h-7 text-indigo-500" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Your drive space is ready
              </h3>
              <p className="text-sm text-slate-500 max-w-sm mt-1 mb-5">
                Drag and drop photos, videos, or documents here, or click Upload to store them securely.
              </p>
              <label className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-md shadow-indigo-500/20 transition flex items-center gap-2 active:scale-95 cursor-pointer select-none">
                <input
                  type="file"
                  multiple
                  style={{ position: 'fixed', top: '-10000px', left: '-10000px', opacity: 0, width: '1px', height: '1px' }}
                  onChange={(e) => {
                    const target = e.target;
                    const picked = target.files ? Array.from(target.files) : [];
                    if (picked.length > 0) handleUploadFiles(picked);
                    setTimeout(() => {
                      try { target.value = ''; } catch {}
                    }, 100);
                  }}
                />
                <Upload className="w-4 h-4" />
                <span>Upload Files</span>
              </label>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Folders */}
              {folders.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Folders ({folders.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        const allFoldersSelected = folders.every((f) => isItemSelected('folder', f.id));
                        if (allFoldersSelected) {
                          setSelectedItems((prev) => prev.filter((s) => s.type !== 'folder'));
                        } else {
                          const folderItems = folders.map((f) => ({ type: 'folder' as const, id: f.id }));
                          setSelectedItems((prev) => {
                            const withoutFolders = prev.filter((s) => s.type !== 'folder');
                            return [...withoutFolders, ...folderItems];
                          });
                        }
                      }}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                    >
                      {folders.every((f) => isItemSelected('folder', f.id)) ? (
                        <CheckSquare className="w-3.5 h-3.5" />
                      ) : folders.some((f) => isItemSelected('folder', f.id)) ? (
                        <MinusSquare className="w-3.5 h-3.5" />
                      ) : (
                        <Square className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {folders.every((f) => isItemSelected('folder', f.id))
                          ? 'Deselect Folders'
                          : 'Select Folders'}
                      </span>
                    </button>
                  </div>
                  {layout === 'list' ? (
                    <div className="space-y-1.5">
                      {sortedFolders.map((folder) => {
                        const isOpening = navigatingFolderId === folder.id;
                        return (
                          <div
                            key={folder.id}
                            draggable={view !== 'trash'}
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                'application/x-noor-item',
                                JSON.stringify({ type: 'folder', id: folder.id }),
                              );
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragOver={(e) => {
                              if (e.dataTransfer.types.includes('application/x-noor-item')) {
                                e.preventDefault();
                                e.stopPropagation();
                                if (dragTargetFolderId !== folder.id) {
                                  setDragTargetFolderId(folder.id);
                                }
                              }
                            }}
                            onDragLeave={() =>
                              setDragTargetFolderId((prev) => (prev === folder.id ? null : prev))
                            }
                            onDrop={(e) => {
                              const raw = e.dataTransfer.getData('application/x-noor-item');
                              if (raw) {
                                e.preventDefault();
                                e.stopPropagation();
                                setDragTargetFolderId(null);
                                try {
                                  const item = JSON.parse(raw);
                                  handleMoveItem(item.type, item.id, folder.id);
                                } catch {}
                              }
                            }}
                            className={`group px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:shadow-xs flex items-center justify-between gap-3 cursor-pointer transition-all ${
                              isOpening
                                ? 'border-indigo-500 ring-2 ring-indigo-500/50 bg-indigo-50/40 dark:bg-indigo-950/20'
                                : dragTargetFolderId === folder.id
                                ? 'border-indigo-500 ring-2 ring-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/10'
                                : isItemSelected('folder', folder.id)
                                ? 'border-indigo-500 ring-2 ring-indigo-500/60 bg-indigo-50/40 dark:bg-indigo-500/10'
                                : 'border-slate-200/80 dark:border-slate-800'
                            }`}
                            onClick={() => navigateDrive(view, folder.id)}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setActiveDetailItem({ type: 'folder', item: folder });
                              setContextMenu({
                                x: Math.min(e.clientX, typeof window !== 'undefined' ? window.innerWidth - 240 : 500),
                                y: Math.min(e.clientY, typeof window !== 'undefined' ? window.innerHeight - 300 : 500),
                                target: { type: 'folder', item: folder },
                              });
                            }}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={isItemSelected('folder', folder.id)}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  toggleItemSelection('folder', folder.id);
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className={`w-4 h-4 rounded accent-indigo-600 shrink-0 cursor-pointer transition ${
                                  selectedItems.length > 0 ? 'opacity-100' : 'opacity-60 group-hover:opacity-100'
                                }`}
                              />
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center shrink-0">
                                  {isOpening ? (
                                    <Loader2 className="w-4.5 h-4.5 text-indigo-600 animate-spin" />
                                  ) : (
                                    <FolderIcon className="w-4.5 h-4.5 text-amber-500 fill-amber-500/20" />
                                  )}
                                </div>
                                <span
                                  className="text-sm font-semibold text-slate-800 dark:text-slate-100 break-words flex-1 min-w-0 flex items-center gap-2"
                                  title={folder.name}
                                >
                                  <span>{folder.name}</span>
                                  {colorTags[folder.id] && (
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs ring-1 ring-white dark:ring-slate-900"
                                      style={{ backgroundColor: colorTags[folder.id] }}
                                      title="Color tagged"
                                    />
                                  )}
                                  {isOpening && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 animate-pulse">
                                      <Loader2 className="w-3 h-3 animate-spin" /> Opening...
                                    </span>
                                  )}
                                </span>
                                <span className="text-xs text-slate-400 hidden sm:inline shrink-0">Folder</span>
                                <span className="text-xs text-slate-400 hidden md:inline shrink-0">
                                  {formatDateTime(folder.createdAt)}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStar('folder', folder.id);
                                }}
                                title={folder.isStarred ? 'Unstar' : 'Star'}
                                className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition ${
                                  folder.isStarred
                                    ? 'text-amber-400 opacity-100'
                                    : 'text-slate-400 opacity-0 group-hover:opacity-100 hover:text-amber-500'
                                }`}
                              >
                                <Star
                                  className={`w-3.5 h-3.5 ${
                                    folder.isStarred ? 'text-amber-400 fill-amber-400' : ''
                                  }`}
                                />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveDetailItem({ type: 'folder', item: folder });
                                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                  setContextMenu({
                                    x: Math.min(rect.left, typeof window !== 'undefined' ? window.innerWidth - 240 : 500),
                                    y: Math.min(rect.bottom + 4, typeof window !== 'undefined' ? window.innerHeight - 300 : 500),
                                    target: { type: 'folder', item: folder },
                                  });
                                }}
                                title="Folder Actions"
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                              >
                                <MoreVertical className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
                      {sortedFolders.map((folder) => {
                        const isOpening = navigatingFolderId === folder.id;
                        return (
                          <div
                            key={folder.id}
                            draggable={view !== 'trash'}
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                'application/x-noor-item',
                                JSON.stringify({ type: 'folder', id: folder.id }),
                              );
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragOver={(e) => {
                              if (e.dataTransfer.types.includes('application/x-noor-item')) {
                                e.preventDefault();
                                e.stopPropagation();
                                if (dragTargetFolderId !== folder.id) {
                                  setDragTargetFolderId(folder.id);
                                }
                              }
                            }}
                            onDragLeave={() =>
                              setDragTargetFolderId((prev) => (prev === folder.id ? null : prev))
                            }
                            onDrop={(e) => {
                              const raw = e.dataTransfer.getData('application/x-noor-item');
                              if (raw) {
                                e.preventDefault();
                                e.stopPropagation();
                                setDragTargetFolderId(null);
                                try {
                                  const item = JSON.parse(raw);
                                  handleMoveItem(item.type, item.id, folder.id);
                                } catch {}
                              }
                            }}
                            className={`group p-3 rounded-2xl bg-white dark:bg-slate-900 border hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:shadow-md hover:-translate-y-0.5 flex items-center justify-between gap-2.5 cursor-pointer transition-all min-w-0 ${
                              isOpening
                                ? 'border-indigo-500 ring-2 ring-indigo-500/50 bg-indigo-50/40 dark:bg-indigo-950/20'
                                : dragTargetFolderId === folder.id
                                ? 'border-indigo-500 ring-2 ring-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/10'
                                : isItemSelected('folder', folder.id)
                                ? 'border-indigo-500 ring-2 ring-indigo-500/60 bg-indigo-50/40 dark:bg-indigo-500/10'
                                : 'border-slate-200/80 dark:border-slate-800'
                            }`}
                            onClick={() => navigateDrive(view, folder.id)}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setActiveDetailItem({ type: 'folder', item: folder });
                              setContextMenu({
                                x: Math.min(e.clientX, typeof window !== 'undefined' ? window.innerWidth - 240 : 500),
                                y: Math.min(e.clientY, typeof window !== 'undefined' ? window.innerHeight - 300 : 500),
                                target: { type: 'folder', item: folder },
                              });
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isItemSelected('folder', folder.id)}
                              onChange={(e) => {
                                e.stopPropagation();
                                toggleItemSelection('folder', folder.id);
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className={`w-4 h-4 rounded accent-indigo-600 shrink-0 cursor-pointer transition ${
                                selectedItems.length > 0 ? 'opacity-100' : 'opacity-60 group-hover:opacity-100'
                              }`}
                            />
                            <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center shrink-0 relative">
                                {isOpening ? (
                                  <Loader2 className="w-5 h-5 text-indigo-600 animate-spin" />
                                ) : (
                                  <FolderIcon className="w-5 h-5 text-amber-500 fill-amber-500/20" />
                                )}
                                {folder.isStarred && !isOpening && (
                                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-400 rounded-full" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 line-clamp-2 break-words break-all leading-snug block flex-1"
                                    title={folder.name}
                                  >
                                    {folder.name}
                                  </span>
                                  {colorTags[folder.id] && (
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs ring-1 ring-white dark:ring-slate-900"
                                      style={{ backgroundColor: colorTags[folder.id] }}
                                      title="Color tagged"
                                    />
                                  )}
                                </div>
                                {isOpening && (
                                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 animate-pulse block mt-0.5">
                                    Opening...
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStar('folder', folder.id);
                                }}
                                title={folder.isStarred ? 'Unstar' : 'Star'}
                                className={`p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition ${
                                  folder.isStarred
                                    ? 'text-amber-400 opacity-100'
                                    : 'text-slate-400 opacity-0 group-hover:opacity-100 hover:text-amber-500'
                                }`}
                              >
                                <Star
                                  className={`w-3.5 h-3.5 ${
                                    folder.isStarred ? 'text-amber-400 fill-amber-400' : ''
                                  }`}
                                />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveDetailItem({ type: 'folder', item: folder });
                                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                  setContextMenu({
                                    x: Math.min(rect.left, typeof window !== 'undefined' ? window.innerWidth - 240 : 500),
                                    y: Math.min(rect.bottom + 4, typeof window !== 'undefined' ? window.innerHeight - 300 : 500),
                                    target: { type: 'folder', item: folder },
                                  });
                                }}
                                title="More actions"
                                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                              >
                                <MoreVertical className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Files */}
              {files.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Files ({files.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        const allFilesSelected = files.every((f) => isItemSelected('file', f.id));
                        if (allFilesSelected) {
                          setSelectedItems((prev) => prev.filter((s) => s.type !== 'file'));
                        } else {
                          const fileItems = files.map((f) => ({ type: 'file' as const, id: f.id }));
                          setSelectedItems((prev) => {
                            const withoutFiles = prev.filter((s) => s.type !== 'file');
                            return [...withoutFiles, ...fileItems];
                          });
                        }
                      }}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                    >
                      {files.every((f) => isItemSelected('file', f.id)) ? (
                        <CheckSquare className="w-3.5 h-3.5" />
                      ) : files.some((f) => isItemSelected('file', f.id)) ? (
                        <MinusSquare className="w-3.5 h-3.5" />
                      ) : (
                        <Square className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {files.every((f) => isItemSelected('file', f.id))
                          ? 'Deselect Files'
                          : 'Select All Files'}
                      </span>
                    </button>
                  </div>
                  {layout === 'grid' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                      {sortedFiles.map((file) => {
                        const visual = getFileVisual(file.mimeType, file.extension, file.name);
                        return (
                          <div
                            key={file.id}
                            draggable={view !== 'trash'}
                            onDragStart={(e) => {
                              e.dataTransfer.setData(
                                'application/x-noor-item',
                                JSON.stringify({ type: 'file', id: file.id }),
                              );
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            className={`group rounded-2xl bg-white dark:bg-slate-900 border hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:shadow-lg hover:-translate-y-0.5 overflow-hidden flex flex-col justify-between transition-all min-w-0 ${
                              isItemSelected('file', file.id)
                                ? 'border-indigo-500 ring-2 ring-indigo-500/60'
                                : 'border-slate-200/80 dark:border-slate-800'
                            }`}
                            onClick={() => setActiveDetailItem({ type: 'file', item: file })}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setActiveDetailItem({ type: 'file', item: file });
                              setContextMenu({
                                x: Math.min(e.clientX, typeof window !== 'undefined' ? window.innerWidth - 240 : 500),
                                y: Math.min(e.clientY, typeof window !== 'undefined' ? window.innerHeight - 300 : 500),
                                target: { type: 'file', item: file },
                              });
                            }}
                          >
                            {/* Visual Preview Header */}
                            <div
                              onClick={() => handlePreview(file)}
                              className={`h-32 ${visual.bg} flex items-center justify-center relative cursor-pointer overflow-hidden`}
                            >
                              <div
                                onClick={(e) => e.stopPropagation()}
                                onPointerDown={(e) => e.stopPropagation()}
                                className={`absolute top-2 left-2 z-20 p-1 rounded-md transition ${
                                  selectedItems.length > 0 ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isItemSelected('file', file.id)}
                                  onChange={(e) => {
                                    e.stopPropagation();
                                    toggleItemSelection('file', file.id);
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-4 h-4 rounded accent-indigo-600 cursor-pointer block"
                                />
                              </div>
                              <FileThumbnail
                                fileId={file.id}
                                mimeType={file.mimeType}
                                extension={file.extension}
                                fileName={file.name}
                                fallbackIcon={visual.icon}
                                hasPoster={!!file.posterStorageObjectId}
                              />
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStar('file', file.id);
                                }}
                                className="absolute top-2.5 right-2.5 p-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xs shadow-xs hover:scale-105 transition"
                              >
                                <Star
                                  className={`w-3.5 h-3.5 ${
                                    file.isStarred ? 'text-amber-400 fill-amber-400' : 'text-slate-400'
                                  }`}
                                />
                              </button>
                              {['Image', 'Archive'].includes(visual.badge) && (
                                <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded-md bg-white/90 dark:bg-slate-900/90 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                                  NOOR DRIVE
                                </span>
                              )}
                            </div>

                            <div
                              onClick={() => handlePreview(file)}
                              className="p-3.5 flex-1 flex flex-col justify-between cursor-pointer min-w-0"
                            >
                              <div className="mb-3 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <p
                                    className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate block flex-1"
                                    title={file.name}
                                  >
                                    {file.name}
                                  </p>
                                  {colorTags[file.id] && (
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs ring-1 ring-white dark:ring-slate-900"
                                      style={{ backgroundColor: colorTags[file.id] }}
                                      title="Color tagged"
                                    />
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  {formatBytes(file.sizeBytes)} • {visual.badge}
                                </p>
                                <p className="text-[10px] text-slate-400/90 mt-0.5 truncate">
                                  {formatDateTime(file.createdAt)}
                                </p>
                              </div>

                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800"
                              >
                                <div className="flex items-center gap-0.5">
                                  <button
                                    onClick={() => handlePreview(file)}
                                    title="Preview"
                                    className="p-1.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-slate-800 text-slate-500 hover:text-indigo-600 transition"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDownload(file)}
                                    title="Download"
                                    className="p-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-slate-800 text-slate-500 hover:text-sky-600 transition"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                  {view !== 'vault' && (
                                    <button
                                      onClick={() => openShareModal('file', file.id, file.name)}
                                      title="Share"
                                      className="p-1.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-slate-800 text-slate-500 hover:text-indigo-600 transition"
                                    >
                                      <Share2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    onClick={() =>
                                      setRenameModal({ type: 'file', id: file.id, name: file.name })
                                    }
                                    title="Rename"
                                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => triggerReplaceFile(file)}
                                    title="Replace file (Keep same share link)"
                                    className="p-1.5 rounded-lg hover:bg-violet-50 dark:hover:bg-slate-800 text-slate-500 hover:text-violet-600 transition"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                {view === 'trash' ? (
                                  <div className="flex items-center gap-0.5">
                                    <button
                                      onClick={() => handleRestore('file', file.id)}
                                      title="Restore"
                                      className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() =>
                                        setConfirmModal({
                                          title: `Delete "${file.name}" forever?`,
                                          description:
                                            'This file will be permanently deleted from NOOR DRIVE.',
                                          confirmText: 'Delete Forever',
                                          onConfirm: () => handlePermanentDelete('file', file.id),
                                        })
                                      }
                                      title="Delete Forever"
                                      className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() =>
                                      setConfirmModal({
                                        title: `Move "${file.name}" to Trash?`,
                                        description: 'You can restore this file later from Trash.',
                                        confirmText: 'Move to Trash',
                                        onConfirm: () => handleTrash('file', file.id),
                                      })
                                    }
                                    title="Move to Trash"
                                    className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/10 text-slate-400 hover:text-rose-600 transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-x-auto shadow-xs">
                      <table className="w-full text-left text-sm min-w-[580px] sm:min-w-full">
                        <thead className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 uppercase">
                          <tr>
                            <th className="py-3.5 px-3 w-10">
                              <input
                                type="checkbox"
                                checked={
                                  files.length > 0 &&
                                  files.every((f) => isItemSelected('file', f.id))
                                }
                                onChange={(e) => {
                                  if (e.target.checked) selectAllItems();
                                  else setSelectedItems([]);
                                }}
                                className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                              />
                            </th>
                            <th className="py-3.5 px-4 font-semibold">Name</th>
                            <th className="py-3.5 px-4 font-semibold">Size</th>
                            <th className="py-3.5 px-4 font-semibold hidden md:table-cell">Uploaded</th>
                            <th className="py-3.5 px-4 font-semibold hidden lg:table-cell">Backend</th>
                            <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {sortedFiles.map((file) => {
                            const visual = getFileVisual(file.mimeType, file.extension, file.name);
                            return (
                              <tr
                                key={file.id}
                                draggable={view !== 'trash'}
                                onDragStart={(e) => {
                                  e.dataTransfer.setData(
                                    'application/x-noor-item',
                                    JSON.stringify({ type: 'file', id: file.id }),
                                  );
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition cursor-pointer"
                                onClick={() => setActiveDetailItem({ type: 'file', item: file })}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setActiveDetailItem({ type: 'file', item: file });
                                  setContextMenu({
                                    x: Math.min(e.clientX, typeof window !== 'undefined' ? window.innerWidth - 240 : 500),
                                    y: Math.min(e.clientY, typeof window !== 'undefined' ? window.innerHeight - 300 : 500),
                                    target: { type: 'file', item: file },
                                  });
                                }}
                              >
                                <td className="py-3 px-3">
                                  <input
                                    type="checkbox"
                                    checked={isItemSelected('file', file.id)}
                                    onChange={() => toggleItemSelection('file', file.id)}
                                    className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                                  />
                                </td>
                                <td
                                  onClick={() => handlePreview(file)}
                                  className="py-3 px-4 flex items-center gap-3 font-medium cursor-pointer hover:text-indigo-600"
                                >
                                  <div className={`p-2 rounded-xl ${visual.bg}`}>{visual.icon}</div>
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="truncate max-w-xs">{file.name}</span>
                                    {colorTags[file.id] && (
                                      <span
                                        className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs ring-1 ring-white dark:ring-slate-900"
                                        style={{ backgroundColor: colorTags[file.id] }}
                                        title="Color tagged"
                                      />
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-slate-500">{formatBytes(file.sizeBytes)}</td>
                                <td className="py-3 px-4 text-slate-500 text-xs whitespace-nowrap hidden md:table-cell">
                                  {formatDateTime(file.createdAt)}
                                </td>
                                <td className="py-3 px-4 hidden lg:table-cell">
                                  <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                    NOOR DRIVE
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right space-x-1">
                                  <button
                                    onClick={() => handleStar('file', file.id)}
                                    title="Star"
                                    className="p-1.5 rounded-lg hover:bg-amber-50 text-slate-400"
                                  >
                                    <Star
                                      className={`w-4 h-4 ${
                                        file.isStarred ? 'text-amber-400 fill-amber-400' : ''
                                      }`}
                                    />
                                  </button>
                                  <button
                                    onClick={() => handlePreview(file)}
                                    title="Preview"
                                    className="p-1.5 rounded-lg hover:bg-indigo-50 text-slate-500 hover:text-indigo-600"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDownload(file)}
                                    title="Download"
                                    className="p-1.5 rounded-lg hover:bg-sky-50 text-slate-500 hover:text-sky-600"
                                  >
                                    <Download className="w-4 h-4" />
                                  </button>
                                  {view !== 'vault' && (
                                    <button
                                      onClick={() => openShareModal('file', file.id, file.name)}
                                      title="Share"
                                      className="p-1.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-slate-800 text-slate-500 hover:text-indigo-600 transition"
                                    >
                                      <Share2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    onClick={() =>
                                      setRenameModal({ type: 'file', id: file.id, name: file.name })
                                    }
                                    title="Rename"
                                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => triggerReplaceFile(file)}
                                    title="Replace file (Keep same share link)"
                                    className="p-1.5 rounded-lg hover:bg-violet-50 text-slate-500 hover:text-violet-600"
                                  >
                                    <RefreshCw className="w-4 h-4" />
                                  </button>
                                  {view === 'trash' ? (
                                    <>
                                      <button
                                        onClick={() => handleRestore('file', file.id)}
                                        title="Restore"
                                        className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600"
                                      >
                                        <RotateCcw className="w-4 h-4" />
                                      </button>
                                      <button
                                        onClick={() =>
                                          setConfirmModal({
                                            title: `Delete "${file.name}" forever?`,
                                            description:
                                              'This file will be permanently deleted from NOOR DRIVE.',
                                            confirmText: 'Delete Forever',
                                            onConfirm: () => handlePermanentDelete('file', file.id),
                                          })
                                        }
                                        title="Delete Forever"
                                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      onClick={() =>
                                        setConfirmModal({
                                          title: `Move "${file.name}" to Trash?`,
                                          description: 'You can restore this file later from Trash.',
                                          confirmText: 'Move to Trash',
                                          onConfirm: () => handleTrash('file', file.id),
                                        })
                                      }
                                      title="Move to Trash"
                                      className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </main>

        {/* Info / Details Inspector Panel (Google Drive Style) */}
        {infoPanelOpen && (
          <aside className="w-80 bg-white dark:bg-slate-900 border-l border-slate-200/80 dark:border-slate-800 flex flex-col shrink-0 animate-in slide-in-from-right duration-200 shadow-xl md:shadow-none z-30 fixed md:static inset-y-0 right-0">
            <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <span className="font-bold text-sm text-slate-800 dark:text-white flex items-center gap-2">
                <Info className="w-4 h-4 text-indigo-500" />
                {activeDetailItem ? (activeDetailItem.type === 'file' ? 'File Details' : 'Folder Details') : 'Drive Overview'}
              </span>
              <button
                onClick={() => setInfoPanelOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 p-5 overflow-y-auto space-y-5 text-xs text-slate-600 dark:text-slate-300">
              {activeDetailItem ? (
                <>
                  <div className="flex flex-col items-center justify-center p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 text-center">
                    {activeDetailItem.type === 'folder' ? (
                      <FolderIcon className="w-16 h-16 text-amber-500 mb-2 fill-amber-500/20" />
                    ) : (
                      <div className="w-16 h-16 flex items-center justify-center mb-2">
                        {getFileVisual(activeDetailItem.item.mimeType, activeDetailItem.item.extension, activeDetailItem.item.name).icon}
                      </div>
                    )}
                    <p className="font-bold text-sm text-slate-900 dark:text-white break-words max-w-full">
                      {activeDetailItem.item.name}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {activeDetailItem.type === 'file'
                        ? `${formatBytes(activeDetailItem.item.sizeBytes)} • ${activeDetailItem.item.extension?.toUpperCase() || 'FILE'}`
                        : 'Folder'}
                    </p>
                  </div>

                  <div className="space-y-3">
                    <p className="font-bold text-[11px] uppercase tracking-wider text-slate-400">Properties</p>
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 space-y-2.5">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Storage</span>
                        <span className="font-semibold text-slate-800 dark:text-white">Noor Cloud Private Vault</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Owner</span>
                        <span className="font-semibold text-slate-800 dark:text-white">Sheikh Noor Abdullah</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Uploaded</span>
                        <span className="font-semibold text-slate-800 dark:text-white text-right">
                          {formatDateTime(activeDetailItem.item.createdAt)}
                        </span>
                      </div>
                      {activeDetailItem.type === 'file' && (
                        <div className="flex justify-between">
                          <span className="text-slate-400">File Type</span>
                          <span className="font-semibold text-slate-800 dark:text-white truncate max-w-[140px]">
                            {activeDetailItem.item.mimeType}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    {activeDetailItem.type === 'file' ? (
                      <>
                        <button
                          onClick={() => handlePreview(activeDetailItem.item)}
                          className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center justify-center gap-2 transition"
                        >
                          <Eye className="w-4 h-4" /> Preview File
                        </button>
                        <button
                          onClick={() => handleDownload(activeDetailItem.item)}
                          className="w-full py-2 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 font-semibold flex items-center justify-center gap-2 transition"
                        >
                          <Download className="w-4 h-4" /> Download
                        </button>
                        {isPrintableFile(activeDetailItem.item) && (
                          <button
                            onClick={() => handlePrint(activeDetailItem.item)}
                            className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold flex items-center justify-center gap-2 transition"
                          >
                            <Printer className="w-4 h-4 text-emerald-500" /> Print File
                          </button>
                        )}
                        <button
                          onClick={() => triggerReplaceFile(activeDetailItem.item)}
                          className="w-full py-2 px-3 rounded-xl bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/40 dark:hover:bg-violet-900/50 text-violet-700 dark:text-violet-300 font-semibold flex items-center justify-center gap-2 transition"
                        >
                          <RefreshCw className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                          Replace File (Keep Link)
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => navigateDrive(view, activeDetailItem.item.id)}
                          className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center justify-center gap-2 transition"
                        >
                          <FolderIcon className="w-4 h-4" /> Open Folder
                        </button>
                        <button
                          onClick={() => handleDownloadFolder(activeDetailItem.item)}
                          className="w-full py-2 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 font-semibold flex items-center justify-center gap-2 transition"
                        >
                          <Download className="w-4 h-4" /> Download Zip
                        </button>
                      </>
                    )}
                    {view !== 'vault' && (
                      <button
                        onClick={() =>
                          openShareModal(
                            activeDetailItem.type,
                            activeDetailItem.item.id,
                            activeDetailItem.item.name,
                          )
                        }
                        className="w-full py-2 px-3 rounded-xl bg-[#25D366] hover:bg-[#20ba59] text-white font-semibold flex items-center justify-center gap-2 transition shadow-xs active:scale-95"
                      >
                        <MessageCircle className="w-4 h-4 fill-white/20" /> Share to WhatsApp / Apps
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/40">
                    <p className="font-bold text-slate-800 dark:text-white mb-1">Drive Storage</p>
                    <p className="text-[11px] text-slate-500 mb-3">
                      {user
                        ? isUnlimitedQuota
                          ? `${formatBytes(user.usedStorageBytes)} used (Unlimited Storage)`
                          : `${formatBytes(user.usedStorageBytes)} of ${formatBytes(user.storageQuotaBytes)} used`
                        : '...'}
                    </p>
                    <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden flex">
                      <div style={{ width: `${storageBreakdown.imagesPct}%` }} className="bg-sky-500 h-full" title="Images" />
                      <div style={{ width: `${storageBreakdown.videoPct}%` }} className="bg-purple-500 h-full" title="Videos & Audio" />
                      <div style={{ width: `${storageBreakdown.docPct}%` }} className="bg-rose-500 h-full" title="Documents" />
                      <div style={{ width: `${storageBreakdown.otherPct}%` }} className="bg-amber-500 h-full" title="Others" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="font-bold text-[11px] uppercase tracking-wider text-slate-400">Categories</p>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                        <span className="flex items-center gap-2 font-medium">
                          <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Photos &amp; Images
                        </span>
                        <span className="font-bold">{formatBytes(storageBreakdown.imagesBytes)}</span>
                      </div>
                      <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                        <span className="flex items-center gap-2 font-medium">
                          <span className="w-2.5 h-2.5 rounded-full bg-purple-500" /> Videos &amp; Music
                        </span>
                        <span className="font-bold">{formatBytes(storageBreakdown.videoBytes)}</span>
                      </div>
                      <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                        <span className="flex items-center gap-2 font-medium">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Documents &amp; PDFs
                        </span>
                        <span className="font-bold">{formatBytes(storageBreakdown.docBytes)}</span>
                      </div>
                      <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                        <span className="flex items-center gap-2 font-medium">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Archives &amp; Other
                        </span>
                        <span className="font-bold">{formatBytes(storageBreakdown.otherBytes)}</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 text-center pt-2">
                    Select any file or folder to view its individual properties and actions here.
                  </p>
                </div>
              )}
            </div>
          </aside>
        )}
        </div>
      </div>

      {/* New Folder Modal */}
      {newFolderOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateFolder}
            className="animate-modal-pop w-full max-w-sm bg-white/95 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-[26px] p-6 shadow-[0_25px_70px_-15px_rgba(15,23,42,0.22)]"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center">
                <FolderPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Create New Folder
                </h3>
                <p className="text-xs text-slate-500">Organize your Noor Cloud</p>
              </div>
            </div>
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g. Personal Photos"
              className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm mb-5 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl text-sm bg-zinc-900 hover:bg-zinc-800 text-white font-semibold shadow-sm transition"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hidden File Input for Replace File / Upload New Version */}
      <input
        ref={replaceFileInputRef}
        type="file"
        className="hidden"
        onChange={handleReplaceFileChange}
      />

      {/* Rename Modal */}
      {renameModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleRenameSubmit}
            className="animate-modal-pop w-full max-w-sm bg-white/95 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-[26px] p-6 shadow-[0_25px_70px_-15px_rgba(15,23,42,0.22)]"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Edit3 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Rename {renameModal.type === 'folder' ? 'Folder' : 'File'}
                </h3>
                <p className="text-xs text-slate-500">Update item name in vault</p>
              </div>
            </div>
            <input
              type="text"
              autoFocus
              value={renameModal.name}
              onChange={(e) => setRenameModal({ ...renameModal, name: e.target.value })}
              className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm mb-5 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameModal(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl text-sm bg-zinc-900 hover:bg-zinc-800 text-white font-semibold shadow-sm transition"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* File Preview Modal */}
      {previewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex flex-col p-3 sm:p-5 h-[100dvh]">
          <div className="flex items-center justify-between gap-3 text-white pb-3 shrink-0">
            <div className="flex items-center gap-2 truncate min-w-0 flex-1">
              <span className="font-semibold text-sm sm:text-base truncate">
                {previewModal.file.name}
              </span>
              {previewModal.allImageFiles && previewModal.allImageFiles.length > 1 && (
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-slate-300 text-xs font-mono shrink-0">
                  {(previewModal.imageIndex ?? 0) + 1} / {previewModal.allImageFiles.length}
                </span>
              )}
              {previewModal.allVideoFiles && previewModal.allVideoFiles.length > 1 && (
                <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 text-xs font-mono shrink-0 flex items-center gap-1">
                  <Video className="w-3 h-3" /> {(previewModal.videoIndex ?? 0) + 1} / {previewModal.allVideoFiles.length}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isPrintableFile(previewModal.file) && (
                <button
                  onClick={() =>
                    handlePrint(previewModal.file, previewModal.url, previewModal.textContent)
                  }
                  className="px-3 sm:px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs sm:text-sm font-medium flex items-center gap-1.5"
                  title="Print File"
                >
                  <Printer className="w-4 h-4 text-emerald-400" />
                  <span className="hidden sm:inline">Print</span>
                </button>
              )}
              <button
                onClick={() => handleDownload(previewModal.file)}
                className="px-3 sm:px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs sm:text-sm font-medium flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline">Download</span>
              </button>
              <button
                onClick={() => {
                  if (previewModal.url) URL.revokeObjectURL(previewModal.url);
                  setPreviewModal(null);
                }}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div className={`flex-1 min-h-0 overflow-hidden ${
            previewModal.file.mimeType.includes('pdf') ||
            (previewModal.file.extension || '').toLowerCase().replace(/^\./, '') === 'pdf' ||
            (previewModal.file.name || '').toLowerCase().endsWith('.pdf') ||
            previewModal.file.mimeType.includes('word') ||
            ['docx', 'doc'].includes((previewModal.file.extension || '').toLowerCase().replace(/^\./, '')) ||
            (previewModal.file.name || '').toLowerCase().endsWith('.docx') ||
            (previewModal.file.name || '').toLowerCase().endsWith('.doc') ||
            previewModal.file.mimeType.includes('presentation') ||
            previewModal.file.mimeType.includes('powerpoint') ||
            ['pptx', 'ppt'].includes((previewModal.file.extension || '').toLowerCase().replace(/^\./, '')) ||
            (previewModal.file.name || '').toLowerCase().endsWith('.pptx') ||
            (previewModal.file.name || '').toLowerCase().endsWith('.ppt')
              ? 'flex flex-col'
              : 'flex items-center justify-center overflow-auto'
          }`}>
            {previewModal.loading || !previewModal.url ? (
              <div className="text-white text-center space-y-3 m-auto">
                <Loader2 className="w-10 h-10 animate-spin mx-auto text-sky-400" />
                <p className="text-sm text-slate-300">Loading preview from NOOR DRIVE...</p>
              </div>
            ) : previewModal.file.mimeType.startsWith('image/') ? (
              <div className="w-full h-full max-h-[82dvh] relative flex items-center justify-center select-none">
                {previewModal.allImageFiles && previewModal.allImageFiles.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigatePreviewImage(-1);
                      }}
                      title="Previous Image (Left Arrow)"
                      className="absolute left-2 sm:left-6 top-1/2 -translate-y-1/2 z-30 p-2.5 sm:p-3.5 rounded-full bg-black/60 hover:bg-black/85 text-white backdrop-blur-md transition shadow-2xl hover:scale-110 active:scale-95 border border-white/10"
                    >
                      <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigatePreviewImage(1);
                      }}
                      title="Next Image (Right Arrow)"
                      className="absolute right-2 sm:right-6 top-1/2 -translate-y-1/2 z-30 p-2.5 sm:p-3.5 rounded-full bg-black/60 hover:bg-black/85 text-white backdrop-blur-md transition shadow-2xl hover:scale-110 active:scale-95 border border-white/10"
                    >
                      <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
                    </button>
                  </>
                )}
                <ZoomableImage
                  src={previewModal.url}
                  alt={previewModal.file.name}
                />
              </div>
            ) : (previewModal.file.mimeType || '').startsWith('video/') ||
              ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv', '3gp', 'wmv', 'flv', 'ts'].includes(
                (previewModal.file.extension || previewModal.file.name.split('.').pop() || '').toLowerCase().replace(/^\./, '')
              ) ? (
              <div className="w-full max-w-5xl max-h-[85dvh] relative flex items-center justify-center p-1 sm:p-2">
                {previewModal.allVideoFiles && previewModal.allVideoFiles.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigatePreviewVideo(-1);
                      }}
                      title="Previous Video (Shift+Left Arrow)"
                      className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-30 p-2 sm:p-3 rounded-full bg-black/70 hover:bg-black/90 text-white backdrop-blur-md transition shadow-2xl hover:scale-110 active:scale-95 border border-white/10"
                    >
                      <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigatePreviewVideo(1);
                      }}
                      title="Next Video (Shift+Right Arrow)"
                      className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-30 p-2 sm:p-3 rounded-full bg-black/70 hover:bg-black/90 text-white backdrop-blur-md transition shadow-2xl hover:scale-110 active:scale-95 border border-white/10"
                    >
                      <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
                    </button>
                  </>
                )}
                <CustomVideoPlayer
                  src={previewModal.url}
                  fileName={previewModal.file.name}
                  fileSize={previewModal.file.sizeBytes}
                  poster={previewModal.posterUrl}
                  autoPlay
                  onDownload={() => handleDownload(previewModal.file)}
                />
              </div>
            ) : (previewModal.file.mimeType || '').startsWith('audio/') ||
              ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus', 'wma'].includes(
                (previewModal.file.extension || previewModal.file.name.split('.').pop() || '').toLowerCase().replace(/^\./, '')
              ) ? (
              <div className="flex flex-col items-center justify-center p-8 bg-zinc-900/90 rounded-3xl border border-white/10 text-white space-y-4 max-w-md w-full shadow-2xl">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center shadow-lg animate-pulse">
                  <Music2 className="w-8 h-8 text-white" />
                </div>
                <div className="text-center">
                  <h3 className="font-bold text-base truncate max-w-[280px]">{previewModal.file.name}</h3>
                  <p className="text-xs text-zinc-400 mt-1">{formatBytes(previewModal.file.sizeBytes)}</p>
                </div>
                <audio src={previewModal.url} controls autoPlay className="w-full" />
                <button
                  type="button"
                  onClick={() => {
                    startAudioPlayback(previewModal.file);
                    setPreviewModal(null);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 hover:opacity-90 text-xs font-semibold flex items-center gap-2 transition shadow-md"
                >
                  <Music2 className="w-4 h-4 text-white" />
                  <span>Play in Background Playlist (Auto-Play Next)</span>
                </button>
              </div>
            ) : previewModal.file.mimeType.includes('pdf') ||
              (previewModal.file.extension || '').toLowerCase().replace(/^\./, '') === 'pdf' ||
              (previewModal.file.name || '').toLowerCase().endsWith('.pdf') ? (
              <PdfViewer
                url={previewModal.url}
                fileName={previewModal.file.name}
                onDownload={() => handleDownload(previewModal.file)}
              />
            ) : previewModal.file.mimeType.includes('word') ||
              ['docx', 'doc'].includes((previewModal.file.extension || '').toLowerCase().replace(/^\./, '')) ||
              (previewModal.file.name || '').toLowerCase().endsWith('.docx') ||
              (previewModal.file.name || '').toLowerCase().endsWith('.doc') ? (
              <DocxViewer
                url={previewModal.url}
                fileName={previewModal.file.name}
                fileId={previewModal.file.id}
                accessToken={getStoredTokens()?.accessToken || undefined}
                onDownloadOriginal={() => handleDownload(previewModal.file)}
              />
            ) : previewModal.file.mimeType.includes('presentation') ||
              previewModal.file.mimeType.includes('powerpoint') ||
              ['pptx', 'ppt'].includes((previewModal.file.extension || '').toLowerCase().replace(/^\./, '')) ||
              (previewModal.file.name || '').toLowerCase().endsWith('.pptx') ||
              (previewModal.file.name || '').toLowerCase().endsWith('.ppt') ? (
              <PptxViewer
                url={previewModal.url}
                fileName={previewModal.file.name}
                fileId={previewModal.file.id}
                accessToken={getStoredTokens()?.accessToken || undefined}
                onDownloadOriginal={() => handleDownload(previewModal.file)}
              />
            ) : ['zip', 'rar', '7z', 'tar', 'gz'].includes(
                (previewModal.file.extension || previewModal.file.name.split('.').pop() || '').toLowerCase().replace(/^\./, '')
              ) || (previewModal.file.mimeType || '').includes('zip') ? (
              <ZipViewer
                url={previewModal.url!}
                fileName={previewModal.file.name}
                onDownloadOriginal={() => handleDownload(previewModal.file)}
              />
            ) : previewModal.textContent !== undefined ? (
              <TextEditorViewer
                file={previewModal.file}
                initialContent={previewModal.textContent}
                onSave={async (newContent) => {
                  await handleSaveTextContent(previewModal.file.id, newContent);
                }}
                onDownload={() => handleDownload(previewModal.file)}
                onClose={() => setPreviewModal(null)}
              />
            ) : (
              <div className="text-white text-center space-y-3">
                <FileText className="w-12 h-12 mx-auto text-slate-400" />
                <p className="text-sm text-slate-300">Preview not available for this file type.</p>
                <button
                  onClick={() => handleDownload(previewModal.file)}
                  className="px-4 py-2 rounded-xl bg-white text-zinc-900 text-xs font-semibold"
                >
                  Download File
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Storage & Telegram Settings Modal */}
      {storageModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="animate-modal-pop w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Database className="w-5 h-5 text-sky-500" /> Noor Cloud Storage
              </h3>
              <button onClick={() => setStorageModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-4 rounded-2xl border border-sky-500/40 bg-sky-50/60 dark:bg-sky-500/10 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500 text-white flex items-center justify-center shrink-0">
                  <Send className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Noor Cloud Private Vault
                    </p>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase">
                      Always Active
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    All files are encrypted and stored securely in your private Noor Cloud (up to 2 GB per file). Zero files are stored on local disk.
                  </p>
                </div>
              </div>

              {/* Storage Category Breakdown */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Storage Usage Breakdown</span>
                  <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {user ? `${formatBytes(user.usedStorageBytes)} used` : ''}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden flex">
                  <div style={{ width: `${storageBreakdown.imagesPct}%` }} className="bg-emerald-500 h-full" title={`Images: ${formatBytes(storageBreakdown.imagesBytes)}`} />
                  <div style={{ width: `${storageBreakdown.videoPct}%` }} className="bg-sky-500 h-full" title={`Video/Audio: ${formatBytes(storageBreakdown.videoBytes)}`} />
                  <div style={{ width: `${storageBreakdown.docPct}%` }} className="bg-rose-500 h-full" title={`Documents: ${formatBytes(storageBreakdown.docBytes)}`} />
                  <div style={{ width: `${storageBreakdown.otherPct}%` }} className="bg-amber-500 h-full" title={`Others: ${formatBytes(storageBreakdown.otherBytes)}`} />
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Images</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{formatBytes(storageBreakdown.imagesBytes)}</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-sky-500" /> Media</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{formatBytes(storageBreakdown.videoBytes)}</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-rose-500" /> Docs &amp; PDFs</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{formatBytes(storageBreakdown.docBytes)}</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" /> Others</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{formatBytes(storageBreakdown.otherBytes)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
              <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tgConsent}
                  onChange={(e) => setTgConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm storing my files in my private Noor Cloud storage (2 GB per-file limit).
                </span>
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Vault Target (Locked)
                </label>
                <div className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between">
                  <span className="font-mono font-semibold">me</span>
                  <span className="text-[10px] font-bold uppercase text-emerald-600 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Protected
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setStorageModalOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={saveStoragePreferences}
                className="px-5 py-2.5 rounded-xl text-sm bg-zinc-900 hover:bg-zinc-800 text-white font-semibold shadow-sm transition"
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Cheat Sheet Modal */}
      {shortcutsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="animate-modal-pop w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-xs">
                  <Keyboard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Keyboard Shortcuts & Quick Actions</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400">Cheat Sheet</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Master NOOR DRIVE like a pro on Desktop & Web</p>
                </div>
              </div>
              <button
                onClick={() => setShortcutsModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Global & Spotlight */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
                  <Command className="w-3.5 h-3.5" /> Spotlight & Search
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Spotlight Command Palette</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">⌘K / Ctrl+K</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Focus Quick Search Bar</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">/</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Toggle Info Inspector</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">I</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Select All Items</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">⌘A / Ctrl+A</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Close Viewer / Modal</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">Esc</kbd>
                </div>
              </div>

              {/* Video Player */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
                  <Video className="w-3.5 h-3.5" /> Cinema Video Player
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Play / Pause</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">Space / K</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Seek ±5 Seconds</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">← / →</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Seek ±10 Seconds</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">J / L</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Toggle Fullscreen</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">F</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Mute / Unmute</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">M</kbd>
                </div>
              </div>

              {/* Photo & Image Viewer */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
                  <ImageIcon className="w-3.5 h-3.5" /> Photo & Gallery
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Next / Previous Image</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">← / →</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Rotate 90° Clockwise</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">R</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Flip Horizontally</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">H</kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Zoom In / Out</span>
                  <kbd className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 font-mono font-bold text-[11px]">+ / - / Scroll</kbd>
                </div>
              </div>

              {/* Audio & Documents */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
                  <Music2 className="w-3.5 h-3.5" /> Audio & Documents
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">PDF Inverted Night Mode</span>
                  <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 text-[11px] font-semibold">Invert Button in PDF</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Audio Auto-Play Next</span>
                  <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 text-[11px] font-semibold">Continuous Queue</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Color Tag File / Folder</span>
                  <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 text-[11px] font-semibold">Right Click → Tag</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">Auto-Lock Vault</span>
                  <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 shadow-xs border border-slate-200 dark:border-slate-600 text-[11px] font-semibold">10m idle / Switch tab</span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 text-indigo-900 dark:text-indigo-200 text-xs flex items-center justify-between">
              <span>💡 Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 font-mono font-bold shadow-xs">?</kbd> anywhere in NOOR DRIVE to reopen this Cheat Sheet.</span>
              <button
                onClick={() => setShortcutsModalOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition"
              >
                Got it!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Smart Folder & Batch Upload Confirmation Modal */}
      {uploadConfirmBatch && (() => {
        const filteredFiles = uploadConfirmBatch.filterJunk
          ? uploadConfirmBatch.files.filter((f) => !isJunkOrSystemFile(f))
          : uploadConfirmBatch.files;
        const totalSize = filteredFiles.reduce((acc, f) => acc + (f.size || 0), 0);
        const skippedCount = uploadConfirmBatch.files.length - filteredFiles.length;

        let presCount = 0;
        let docCount = 0;
        let imgCount = 0;
        let otherCount = 0;
        for (const f of filteredFiles) {
          const n = f.name.toLowerCase();
          if (n.endsWith('.pptx') || n.endsWith('.ppt')) presCount++;
          else if (n.endsWith('.docx') || n.endsWith('.doc') || n.endsWith('.pdf')) docCount++;
          else if (
            n.endsWith('.png') ||
            n.endsWith('.jpg') ||
            n.endsWith('.jpeg') ||
            n.endsWith('.webp')
          )
            imgCount++;
          else otherCount++;
        }

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="animate-modal-pop w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 max-h-[85vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <FolderPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Upload Confirmation
                    </h3>
                    <p className="text-xs text-slate-500 truncate max-w-xs">
                      {uploadConfirmBatch.folderName
                        ? `Folder: ${uploadConfirmBatch.folderName}`
                        : 'Batch Upload'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setUploadConfirmBatch(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Summary Stats Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-medium">Ready to upload</span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {filteredFiles.length.toLocaleString()} files ({formatBytes(totalSize)})
                  </span>
                </div>

                {/* Filter Junk Checkbox */}
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={uploadConfirmBatch.filterJunk}
                    onChange={(e) =>
                      setUploadConfirmBatch((prev) =>
                        prev ? { ...prev, filterJunk: e.target.checked } : null,
                      )
                    }
                    className="mt-0.5 rounded accent-indigo-600 cursor-pointer"
                  />
                  <div className="text-xs">
                    <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                      Smart Filter: Skip hidden &amp; cache files (Recommended)
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Filters out .git, node_modules, temp builds and cache so only real files are uploaded.
                      {skippedCount > 0 && (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400 ml-1">
                          ({skippedCount.toLocaleString()} junk items excluded)
                        </span>
                      )}
                    </p>
                  </div>
                </label>

                {/* Categories badges */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {presCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400 text-[11px] font-semibold flex items-center gap-1">
                      <Presentation className="w-3 h-3" /> {presCount} Presentations
                    </span>
                  )}
                  {docCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 text-[11px] font-semibold flex items-center gap-1">
                      <FileText className="w-3 h-3" /> {docCount} Documents
                    </span>
                  )}
                  {imgCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[11px] font-semibold flex items-center gap-1">
                      <ImageIcon className="w-3 h-3" /> {imgCount} Images
                    </span>
                  )}
                  {otherCount > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
                      {otherCount} Others
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setUploadConfirmBatch(null)}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const toUpload = filteredFiles;
                    setUploadConfirmBatch(null);
                    executeUploadPipeline(toUpload);
                  }}
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white font-semibold shadow-md active:scale-[0.98] transition flex items-center gap-1.5"
                >
                  <Upload className="w-4 h-4" />
                  <span>Start Upload ({filteredFiles.length.toLocaleString()} files)</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Security & Devices Modal */}
      {securityModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="animate-modal-pop w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Shield className="w-5 h-5 text-emerald-500" /> Passcode &amp; 2FA Security
              </h3>
              <button onClick={() => setSecurityModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold">Two-Factor Authentication (2FA)</p>
                  <p className="text-xs text-slate-500">
                    Status: {user?.twoFactorEnabled ? 'Enabled' : 'Disabled'}
                  </p>
                </div>
                {!user?.twoFactorEnabled && !twoFaQr && (
                  <button
                    onClick={handleSetup2fa}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                  >
                    Enable 2FA
                  </button>
                )}
              </div>

              {twoFaQr && (
                <div className="pt-2 space-y-3">
                  <img
                    src={twoFaQr}
                    alt="2FA QR Code"
                    className="w-40 h-40 rounded-xl bg-white p-2 border border-slate-200"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Enter 6-digit code"
                      value={twoFaCode}
                      onChange={(e) => setTwoFaCode(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm"
                    />
                    <button
                      onClick={handleVerify2fa}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
                    >
                      Verify
                    </button>
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={handleChangePasscode}
              className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-3"
            >
              <p className="text-sm font-bold">Change Drive Passcode</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  required
                  placeholder="Current passcode"
                  value={currentPasscode}
                  onChange={(e) => setCurrentPasscode(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={4}
                  placeholder="New passcode"
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                Update Passcode
              </button>
            </form>

            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Active Devices ({sessions.length})
                </h4>
                <button
                  onClick={handleLogoutAll}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Lock All Devices
                </button>
              </div>
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <Smartphone className="w-4 h-4 text-slate-400" />
                      <div>
                        <p className="font-semibold">{s.device?.deviceName || 'Web Session'}</p>
                        <p className="text-slate-400">{s.ipAddress || 'localhost'}</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 font-semibold">
                      Active
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {shareModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="animate-modal-pop w-full max-w-lg bg-white/95 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-[26px] p-6 shadow-[0_25px_70px_-15px_rgba(15,23,42,0.22)] space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate max-w-[260px]">
                    Share &quot;{shareModal.name}&quot;
                  </h3>
                  <p className="text-xs text-slate-500">
                    Anyone with the link can access without a passcode
                  </p>
                </div>
              </div>
              <button onClick={() => setShareModal(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Access Permission
                  </label>
                  <select
                    value={sharePermission}
                    onChange={(e) => setSharePermission(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    <option value="VIEWER">Viewer (View &amp; Download)</option>
                    {shareModal.type === 'folder' && (
                      <option value="EDITOR">Editor (View, Download &amp; Upload)</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Expiration
                  </label>
                  <select
                    value={shareExpiresHours}
                    onChange={(e) => setShareExpiresHours(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    <option value={1440}>2 Months (60 Days - Default)</option>
                    <option value={720}>30 Days (1 Month)</option>
                    <option value={168}>7 Days</option>
                    <option value={24}>24 Hours</option>
                    <option value={0}>Never expires</option>
                  </select>
                </div>
              </div>

              <button
                onClick={handleCreateShareLink}
                disabled={creatingShare}
                className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
              >
                {creatingShare ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                <span>Create &amp; Copy Share Link</span>
              </button>
            </div>

            {/* Quick Share to Social & Messenger Apps */}
            <div className="space-y-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Share Publicly Via
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {/* WhatsApp */}
                <button
                  type="button"
                  onClick={shareToWhatsApp}
                  disabled={creatingShare}
                  className="py-2.5 px-3 rounded-xl bg-[#25D366] hover:bg-[#20ba59] text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 disabled:opacity-60"
                  title="Share directly to WhatsApp"
                >
                  <MessageCircle className="w-4 h-4 fill-white/20" />
                  <span>WhatsApp</span>
                </button>

                {/* Telegram */}
                <button
                  type="button"
                  onClick={shareToTelegram}
                  disabled={creatingShare}
                  className="py-2.5 px-3 rounded-xl bg-[#229ED9] hover:bg-[#1f8ec4] text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 disabled:opacity-60"
                  title="Share directly to Telegram"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Telegram</span>
                </button>

                {/* Email / Gmail */}
                <button
                  type="button"
                  onClick={shareToEmail}
                  disabled={creatingShare}
                  className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-60 border border-slate-200/80 dark:border-slate-700"
                  title="Share via Email"
                >
                  <Mail className="w-3.5 h-3.5 text-rose-500" />
                  <span>Email</span>
                </button>

                {/* Any App / System Native Share */}
                <button
                  type="button"
                  onClick={shareNative}
                  disabled={creatingShare}
                  className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 disabled:opacity-60"
                  title="Share via Device Apps (AirDrop, Messenger, etc.)"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>More Apps</span>
                </button>
              </div>

              {/* QR Code Toggle */}
              <div className="flex justify-center pt-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    if (showShareQr) {
                      setShowShareQr(null);
                      return;
                    }
                    if (shareLinks.length > 0) {
                      const url =
                        typeof window !== 'undefined'
                          ? `${window.location.origin}/share/${shareLinks[0].shareToken}`
                          : `/share/${shareLinks[0].shareToken}`;
                      setShowShareQr(url);
                    } else {
                      const url = await getOrCreateShareUrl();
                      if (url) setShowShareQr(url);
                    }
                  }}
                  disabled={creatingShare}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1.5 py-1 transition disabled:opacity-60"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{showShareQr ? 'Hide QR Code' : 'Show Mobile QR Code'}</span>
                </button>
              </div>

              {/* QR Code Container */}
              {showShareQr && (
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col items-center space-y-2 shadow-xs animate-in fade-in zoom-in-95">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                      showShareQr,
                    )}`}
                    alt="Share QR Code"
                    className="w-36 h-36 rounded-xl border border-slate-100 dark:border-slate-700 p-1 bg-white shadow-xs"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center font-medium">
                    Scan with WhatsApp or any phone camera to access instantly
                  </p>
                </div>
              )}
            </div>

            {shareLinks.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Active Share Links ({shareLinks.length})
                </h4>
                {shareLinks.map((s) => {
                  const fullUrl =
                    typeof window !== 'undefined'
                      ? `${window.location.origin}/share/${s.shareToken}`
                      : `/share/${s.shareToken}`;
                  return (
                    <div
                      key={s.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate">
                          {fullUrl}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {s.permission} • {s.accessCount} views
                        </p>
                      </div>
                      <button
                        onClick={() => setShowShareQr(showShareQr === fullUrl ? null : fullUrl)}
                        title="Show QR Code"
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(fullUrl);
                          showToast('Copied link!');
                        }}
                        title="Copy Link"
                        className="p-1.5 rounded-lg hover:bg-indigo-50 text-indigo-600"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleRevokeShareLink(s.id)}
                        title="Revoke Link"
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Floating Upload Button */}
      <label
        title="Upload File"
        style={{ backgroundColor: accentColor }}
        className={`md:hidden fixed ${activeAudioTrack ? 'bottom-36' : 'bottom-20'} right-5 z-30 w-14 h-14 rounded-2xl hover:opacity-90 text-white shadow-xl flex items-center justify-center active:scale-95 transition-all cursor-pointer select-none`}
      >
        <input
          type="file"
          multiple
          style={{ position: 'fixed', top: '-10000px', left: '-10000px', opacity: 0, width: '1px', height: '1px' }}
          onChange={(e) => {
            const target = e.target;
            const picked = target.files ? Array.from(target.files) : [];
            if (picked.length > 0) handleUploadFiles(picked);
            setTimeout(() => {
              try { target.value = ''; } catch {}
            }, 100);
          }}
        />
        <Upload className="w-6 h-6" />
      </label>

      {/* Mobile-First Native Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-t border-slate-200/80 dark:border-slate-800 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]"
      >
        <div className="grid grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => navigateDrive('my-drive', null)}
            className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition ${
              view === 'my-drive' && !folderId
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium hover:text-slate-800'
            }`}
          >
            <div className={`p-1 rounded-xl ${view === 'my-drive' && !folderId ? 'bg-indigo-50 dark:bg-indigo-950/60' : ''}`}>
              <HardDrive className="w-5 h-5" />
            </div>
            <span className="text-[10px] tracking-tight mt-0.5">Files</span>
          </button>

          <button
            type="button"
            onClick={() => navigateDrive('camera' as any, null)}
            className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition ${
              view === 'camera' || (breadcrumbs.length > 0 && breadcrumbs[breadcrumbs.length - 1].name.toLowerCase() === 'camera uploads')
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium hover:text-slate-800'
            }`}
          >
            <div className={`p-1 rounded-xl ${view === 'camera' ? 'bg-indigo-50 dark:bg-indigo-950/60' : ''}`}>
              <Camera className="w-5 h-5" />
            </div>
            <span className="text-[10px] tracking-tight mt-0.5">Camera</span>
          </button>

          <button
            type="button"
            onClick={() => navigateDrive('photos', null)}
            className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition ${
              view === 'photos'
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium hover:text-slate-800'
            }`}
          >
            <div className={`p-1 rounded-xl ${view === 'photos' ? 'bg-indigo-50 dark:bg-indigo-950/60' : ''}`}>
              <ImageIcon className="w-5 h-5" />
            </div>
            <span className="text-[10px] tracking-tight mt-0.5">Photos</span>
          </button>

          <button
            type="button"
            onClick={() => navigateDrive('vault', null)}
            className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition ${
              view === 'vault'
                ? 'text-amber-600 dark:text-amber-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium hover:text-slate-800'
            }`}
          >
            <div className={`p-1 rounded-xl ${view === 'vault' ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600' : ''}`}>
              <Lock className="w-5 h-5" />
            </div>
            <span className="text-[10px] tracking-tight mt-0.5">Vault</span>
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex flex-col items-center justify-center py-1 px-1 rounded-xl text-slate-500 dark:text-slate-400 font-medium hover:text-slate-800 transition"
          >
            <div className="p-1 rounded-xl">
              <Menu className="w-5 h-5" />
            </div>
            <span className="text-[10px] tracking-tight mt-0.5">More</span>
          </button>
        </div>
      </nav>

      {/* Universal Desktop & Mobile Download Hub Modal */}
      {appDownloadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="animate-modal-pop w-full max-w-2xl bg-white/95 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-[28px] p-6 sm:p-7 shadow-[0_25px_70px_-15px_rgba(15,23,42,0.25)] space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-800 text-white flex items-center justify-center shadow-md">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      NOOR DRIVE Ecosystem
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300">
                      Multi-Platform
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Windows, Mac, Ubuntu/Linux, Android, iOS &amp; Zero-Install WebDAV
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAppDownloadModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Platform Selection Tabs */}
            <div className="grid grid-cols-3 sm:grid-cols-6 p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-2xl gap-1">
              {[
                { id: 'windows', label: 'Windows', icon: Laptop, color: 'text-sky-500' },
                { id: 'mac', label: 'macOS', icon: Apple, color: 'text-indigo-500' },
                { id: 'linux', label: 'Linux', icon: Terminal, color: 'text-orange-500' },
                { id: 'android', label: 'Android', icon: Smartphone, color: 'text-emerald-500' },
                { id: 'ios', label: 'iPhone', icon: Apple, color: 'text-purple-500' },
                { id: 'webdav', label: 'WebDAV', icon: Globe, color: 'text-blue-500' },
              ].map((tab) => {
                const Icon = tab.icon;
                const isDetected = detectedPlatform === tab.id;
                const isActive = platformTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPlatformTab(tab.id as any)}
                    className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition ${
                      isActive
                        ? 'bg-white dark:bg-slate-900 text-zinc-900 dark:text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${tab.color}`} />
                    <span className="truncate">{tab.label}</span>
                    {isDetected && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" title="Your Current Device" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Windows Content */}
            {platformTab === 'windows' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl border border-sky-100 dark:border-sky-900/40 bg-sky-50/60 dark:bg-sky-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        NOOR DRIVE for Windows 10 / 11
                      </h4>
                      {detectedPlatform === 'windows' && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-bold">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Includes System Tray resident, <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px]">C:\Users\Name\NoorDrive</code> auto-sync &amp; background updater.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto">
                    <a
                      href={getSafeReleaseUrl('windows', 'https://github.com/NoorAbdullah02/open-cloud-vault/releases/latest/download/NoorDrive-Setup.exe')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition active:scale-95"
                    >
                      <Download className="w-4 h-4" /> Download .EXE
                    </a>
                    <a
                      href={getSafeReleaseUrl('windowsPortable', 'https://github.com/NoorAbdullah02/open-cloud-vault/releases/latest/download/NoorDrive-Windows-Portable.zip')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                      title="No installation needed (Portable .zip)"
                    >
                      <Download className="w-3.5 h-3.5" /> Portable .zip
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
                    <p className="font-semibold text-slate-900 dark:text-white">🔄 Auto-Sync Folder</p>
                    <p className="text-slate-500 mt-1 text-[11px]">Drop any file into your local NoorDrive folder to sync automatically.</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
                    <p className="font-semibold text-slate-900 dark:text-white">🕒 System Tray Icon</p>
                    <p className="text-slate-500 mt-1 text-[11px]">Lives quietly near your clock with 1-click status and folder shortcuts.</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
                    <p className="font-semibold text-slate-900 dark:text-white">🔒 Zero-Knowledge</p>
                    <p className="text-slate-500 mt-1 text-[11px]">Client-side AES-256 encryption before leaving your PC.</p>
                  </div>
                </div>
              </div>
            )}

            {/* macOS Content */}
            {platformTab === 'mac' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl border border-indigo-100 dark:border-indigo-900/40 bg-indigo-50/60 dark:bg-indigo-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        NOOR DRIVE for macOS (Apple Silicon &amp; Intel)
                      </h4>
                      {detectedPlatform === 'mac' && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Menu Bar status icon, <code className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px]">~/NoorDrive</code> auto-sync &amp; native Finder integration.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto">
                    <a
                      href={getSafeReleaseUrl('mac', 'https://github.com/NoorAbdullah02/open-cloud-vault/releases/latest/download/NoorDrive.dmg')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition active:scale-95"
                    >
                      <Download className="w-4 h-4" /> Download .DMG
                    </a>
                    <a
                      href={getSafeReleaseUrl('macZip', 'https://github.com/NoorAbdullah02/open-cloud-vault/releases/latest/download/NoorDrive-macOS.zip')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                      title="Universal macOS .zip"
                    >
                      <Download className="w-3.5 h-3.5" /> .zip
                    </a>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  <strong>🍏 Installation:</strong> Open the downloaded <code className="font-mono">.dmg</code>, drag <code className="font-mono">NOOR DRIVE.app</code> to Applications, and launch.
                </div>
              </div>
            )}

            {/* Linux Content */}
            {platformTab === 'linux' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl border border-orange-100 dark:border-orange-900/40 bg-orange-50/60 dark:bg-orange-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        NOOR DRIVE for Ubuntu / Debian / Linux
                      </h4>
                      {detectedPlatform === 'linux' && (
                        <span className="px-2 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-bold">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Native <code className="font-mono text-[11px]">.deb</code> package for Ubuntu 20.04/22.04/24.04 with <code className="font-mono text-[11px]">~/NoorDrive</code> sync.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto">
                    <a
                      href={getSafeReleaseUrl('linux', 'https://github.com/NoorAbdullah02/open-cloud-vault/releases/latest/download/noor-drive-linux.deb')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition active:scale-95"
                    >
                      <Download className="w-4 h-4" /> Download .DEB
                    </a>
                    <a
                      href={getSafeReleaseUrl('linuxTar', 'https://github.com/NoorAbdullah02/open-cloud-vault/releases/latest/download/noor-drive-linux.tar.gz')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                      title="Universal Linux tar.gz"
                    >
                      <Download className="w-3.5 h-3.5" /> .tar.gz
                    </a>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-900 text-slate-200 font-mono text-xs space-y-1 overflow-x-auto">
                  <p className="text-slate-400 text-[10px] uppercase font-sans font-bold">1-Line Terminal Install (Ubuntu / Debian):</p>
                  <p className="select-all text-amber-300">
                    wget -qO noordrive.deb {getSafeReleaseUrl('linux', 'https://github.com/NoorAbdullah02/open-cloud-vault/releases/latest/download/noor-drive-linux.deb')} &amp;&amp; sudo dpkg -i noordrive.deb
                  </p>
                </div>
              </div>
            )}

            {/* Android Content */}
            {platformTab === 'android' && (
              <div className="space-y-4">
                <a
                  href={getSafeReleaseUrl('apk', process.env.NEXT_PUBLIC_ANDROID_APK_URL || 'https://github.com/NoorAbdullah02/open-cloud-vault/releases/latest/download/noor-drive.apk')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800/80 hover:border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20 transition group"
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      NOOR DRIVE Android Package (.apk)
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {apkSizeBytes
                        ? `${apkVersion || 'Latest'} • Size: ${formatBytes(apkSizeBytes)}`
                        : 'Official Release APK • Direct Download & Auto-Update'}
                    </p>
                  </div>
                  <div className="w-full sm:w-auto justify-center shrink-0 px-4 py-2.5 rounded-xl bg-emerald-600 group-hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-sm">
                    <Download className="w-3.5 h-3.5" /> Download .APK
                  </div>
                </a>

                <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 text-xs text-slate-600 dark:text-slate-300">
                  <strong>💡 Instant PWA Install:</strong> You can also tap <strong>Add to Home Screen</strong> in Chrome/Brave on your phone to install without downloading.
                </div>
              </div>
            )}

            {/* iOS Content */}
            {platformTab === 'ios' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl border border-purple-100 dark:border-purple-900/50 bg-purple-50/50 dark:bg-purple-950/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-purple-700 dark:text-purple-300 uppercase tracking-wide">
                      Method 1: Instant Install (No PC, 100% Free)
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-bold">
                      Recommended
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Open this page in <strong>Safari</strong> on your iPhone, tap <strong>Share</strong> (📤) and choose <strong>"Add to Home Screen"</strong>. It runs in full-screen standalone mode with Face ID security.
                  </p>
                </div>

                <a
                  href="https://github.com/NoorAbdullah02/open-cloud-vault/releases/latest/download/noor-drive.ipa"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-zinc-400 bg-slate-50/70 dark:bg-slate-800/50 transition group"
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      Download iOS Package (.ipa)
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      Free Sideload via Sideloadly / AltStore / Scarlet
                    </p>
                  </div>
                  <div className="w-full sm:w-auto justify-center shrink-0 px-3 py-1.5 rounded-xl bg-zinc-900 group-hover:bg-zinc-800 text-white text-xs font-semibold flex items-center gap-1.5 transition">
                    <Download className="w-3.5 h-3.5" /> Download .IPA
                  </div>
                </a>
              </div>
            )}

            {/* Zero-Install WebDAV Network Drive Content */}
            {platformTab === 'webdav' && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl border border-blue-200 dark:border-blue-800/80 bg-blue-50/60 dark:bg-blue-950/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Zero-Install Network Drive (WebDAV RFC 4918)
                      </h4>
                      <p className="text-xs text-slate-500">
                        Mount NOOR DRIVE directly as a real hard drive in Windows Explorer, Ubuntu Files or Mac Finder without installing any software.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5">
                    <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400 truncate select-all flex-1">
                      {releasePlatforms?.webdavUrl || 'https://noor-cloud-vault.onrender.com/api/webdav'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          releasePlatforms?.webdavUrl || 'https://noor-cloud-vault.onrender.com/api/webdav'
                        );
                        setWebdavCopied(true);
                        setTimeout(() => setWebdavCopied(false), 2000);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 text-xs font-semibold flex items-center gap-1 shrink-0 hover:bg-indigo-100 transition"
                    >
                      {webdavCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{webdavCopied ? 'Copied!' : 'Copy URL'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-white">🐧 Ubuntu / Linux</p>
                    <p className="text-slate-500 text-[11px]">
                      Open <strong>Files</strong> ➔ <strong>+ Other Locations</strong> ➔ Paste URL in <em>Connect to Server</em>.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-white">🪟 Windows 10/11</p>
                    <p className="text-slate-500 text-[11px]">
                      File Explorer ➔ Right-click <strong>This PC</strong> ➔ <strong>Map network drive</strong> ➔ Drive <code className="font-mono">Z:</code>.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-white">🍎 macOS Finder</p>
                    <p className="text-slate-500 text-[11px]">
                      Press <kbd className="font-mono">⌘K</kbd> (Connect to Server) ➔ Paste URL ➔ Enter your NOOR DRIVE email &amp; passcode.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Trash / Delete Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="animate-modal-pop w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-[26px] p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {confirmModal.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{confirmModal.description}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const fn = confirmModal.onConfirm;
                  setConfirmModal(null);
                  fn();
                }}
                className="px-4 py-2 rounded-xl text-sm bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-sm"
              >
                {confirmModal.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google Drive Style Right-Click Context Menu */}
      {contextMenu && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setContextMenu(null)}
            onTouchStart={() => setContextMenu(null)}
          />
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              top: typeof window !== 'undefined' && window.innerWidth >= 640 ? contextMenu.y : undefined,
              left: typeof window !== 'undefined' && window.innerWidth >= 640 ? Math.min(contextMenu.x, window.innerWidth - 240) : undefined,
            }}
            className="fixed z-50 max-sm:inset-x-0 max-sm:bottom-0 max-sm:w-full max-sm:rounded-t-3xl max-sm:rounded-b-none max-sm:p-4 max-sm:max-h-[80dvh] max-sm:overflow-y-auto max-sm:shadow-2xl sm:w-56 sm:py-1.5 sm:rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-800 text-slate-800 dark:text-slate-100 text-xs font-medium animate-in fade-in select-none pb-[max(1rem,env(safe-area-inset-bottom,0px))]"
          >
            <div className="sm:hidden w-12 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 shrink-0" />
          {contextMenu.target.type === 'blank' && (
            <div className="space-y-0.5 px-1.5">
              <button
                onClick={() => {
                  setContextMenu(null);
                  setNewFolderOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
              >
                <FolderPlus className="w-4 h-4 text-amber-500" />
                <span>New folder</span>
              </button>
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <label className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-indigo-600 transition cursor-pointer">
                <input
                  type="file"
                  multiple
                  style={{ position: 'fixed', top: '-10000px', left: '-10000px', opacity: 0, width: '1px', height: '1px' }}
                  onChange={(e) => {
                    const target = e.target;
                    const picked = target.files ? Array.from(target.files) : [];
                    if (picked.length > 0) handleUploadFiles(picked);
                    setContextMenu(null);
                    setTimeout(() => {
                      try { target.value = ''; } catch {}
                    }, 100);
                  }}
                />
                <Upload className="w-4 h-4 text-indigo-500" />
                <span>Upload files</span>
              </label>
              <label className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition cursor-pointer">
                <input
                  ref={(el) => {
                    if (el) {
                      el.setAttribute('webkitdirectory', '');
                      el.setAttribute('directory', '');
                      (el as any).webkitdirectory = true;
                    }
                  }}
                  type="file"
                  multiple
                  style={{ position: 'fixed', top: '-10000px', left: '-10000px', opacity: 0, width: '1px', height: '1px' }}
                  onChange={(e) => {
                    const target = e.target;
                    const picked = target.files ? Array.from(target.files) : [];
                    if (picked.length > 0) handleUploadFiles(picked);
                    setContextMenu(null);
                    setTimeout(() => {
                      try { target.value = ''; } catch {}
                    }, 100);
                  }}
                />
                <FolderIcon className="w-4 h-4 text-amber-500" />
                <span>Upload folder</span>
              </label>
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <button
                onClick={() => {
                  setContextMenu(null);
                  loadDrive(true);
                  showToast('Drive refreshed');
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
              >
                <RotateCcw className="w-4 h-4 text-slate-400" />
                <span>Refresh drive</span>
              </button>
            </div>
          )}

          {contextMenu.target.type === 'file' && (() => {
            const file = contextMenu.target.item;
            return (
              <div className="space-y-0.5 px-1.5">
                <button
                  onClick={() => {
                    setContextMenu(null);
                    handlePreview(file);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-indigo-600 transition"
                >
                  <Eye className="w-4 h-4 text-indigo-500" />
                  <span>Preview</span>
                </button>
                <button
                  onClick={() => {
                    setContextMenu(null);
                    handleDownload(file);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
                >
                  <Download className="w-4 h-4 text-sky-500" />
                  <span>Download</span>
                </button>
                {isPrintableFile(file) && (
                  <button
                    onClick={() => {
                      setContextMenu(null);
                      handlePrint(file);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
                  >
                    <Printer className="w-4 h-4 text-emerald-500" />
                    <span>Print</span>
                  </button>
                )}
                {view !== 'vault' && (
                  <>
                    <button
                      onClick={() => {
                        setContextMenu(null);
                        openShareModal('file', file.id, file.name);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
                    >
                      <Share2 className="w-4 h-4 text-indigo-500" />
                      <span>Share link</span>
                    </button>
                    <button
                      onClick={() => {
                        setContextMenu(null);
                        openShareModal('file', file.id, file.name);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-[#25D366] transition"
                    >
                      <MessageCircle className="w-4 h-4 text-[#25D366]" />
                      <span>Share to WhatsApp</span>
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    setContextMenu(null);
                    handleStar('file', file.id);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
                >
                  <Star className={`w-4 h-4 ${file.isStarred ? 'text-amber-400 fill-amber-400' : 'text-slate-400'}`} />
                  <span>{file.isStarred ? 'Remove from Starred' : 'Add to Starred'}</span>
                </button>
                <button
                  onClick={() => {
                    setContextMenu(null);
                    setRenameModal({ type: 'file', id: file.id, name: file.name });
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
                >
                  <Edit3 className="w-4 h-4 text-slate-500" />
                  <span>Rename</span>
                </button>
                <button
                  onClick={() => {
                    setContextMenu(null);
                    triggerReplaceFile(file);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
                >
                  <RefreshCw className="w-4 h-4 text-violet-500" />
                  <span>Replace File (Keep Link)</span>
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <div className="px-3 py-1 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                  Tag Color
                </div>
                <div className="px-2 py-1 flex items-center justify-between">
                  {[
                    { color: '#ef4444', label: 'Red' },
                    { color: '#f59e0b', label: 'Amber' },
                    { color: '#10b981', label: 'Green' },
                    { color: '#3b82f6', label: 'Blue' },
                    { color: '#8b5cf6', label: 'Purple' },
                  ].map((t) => (
                    <button
                      key={t.color}
                      type="button"
                      title={t.label}
                      onClick={() => {
                        setColorTag(file.id, colorTags[file.id] === t.color ? null : t.color);
                        setContextMenu(null);
                      }}
                      className={`w-5 h-5 rounded-full transition-transform hover:scale-125 flex items-center justify-center ${
                        colorTags[file.id] === t.color ? 'ring-2 ring-offset-2 ring-indigo-500 scale-110' : ''
                      }`}
                      style={{ backgroundColor: t.color }}
                    >
                      {colorTags[file.id] === t.color && <Check className="w-3 h-3 text-white stroke-[3]" />}
                    </button>
                  ))}
                  <button
                    type="button"
                    title="Clear Tag"
                    onClick={() => {
                      setColorTag(file.id, null);
                      setContextMenu(null);
                    }}
                    className="w-5 h-5 rounded-full border border-dashed border-slate-400 hover:border-slate-600 dark:border-slate-600 dark:hover:border-slate-400 flex items-center justify-center text-slate-400 hover:text-slate-600 transition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                {view === 'trash' ? (
                  <>
                    <button
                      onClick={() => {
                        setContextMenu(null);
                        handleRestore('file', file.id);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-slate-800 text-emerald-600 transition"
                    >
                      <RotateCcw className="w-4 h-4 text-emerald-600" />
                      <span>Restore</span>
                    </button>
                    <button
                      onClick={() => {
                        setContextMenu(null);
                        setConfirmModal({
                          title: `Delete "${file.name}" forever?`,
                          description: 'This file will be permanently deleted from NOOR DRIVE.',
                          confirmText: 'Delete Forever',
                          onConfirm: () => handlePermanentDelete('file', file.id),
                        });
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-50 dark:hover:bg-slate-800 text-rose-600 transition"
                    >
                      <Trash2 className="w-4 h-4 text-rose-600" />
                      <span>Delete forever</span>
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => {
                      setContextMenu(null);
                      setConfirmModal({
                        title: `Move "${file.name}" to Trash?`,
                        description: 'You can restore this file later from Trash.',
                        confirmText: 'Move to Trash',
                        onConfirm: () => handleTrash('file', file.id),
                      });
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-50 dark:hover:bg-slate-800 text-rose-600 transition"
                  >
                    <Trash2 className="w-4 h-4 text-rose-600" />
                    <span>Move to trash</span>
                  </button>
                )}
              </div>
            );
          })()}

          {contextMenu.target.type === 'folder' && (() => {
            const folder = contextMenu.target.item;
            return (
              <div className="space-y-0.5 px-1.5">
                <button
                  onClick={() => {
                    setContextMenu(null);
                    navigateDrive(view, folder.id);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-indigo-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-indigo-600 transition"
                >
                  <FolderIcon className="w-4 h-4 text-amber-500" />
                  <span>Open folder</span>
                </button>
                <button
                  onClick={() => {
                    setContextMenu(null);
                    handleDownloadFolder(folder);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
                >
                  <Download className="w-4 h-4 text-sky-500" />
                  <span>Download (.zip)</span>
                </button>
                {view !== 'vault' && (
                  <>
                    <button
                      onClick={() => {
                        setContextMenu(null);
                        openShareModal('folder', folder.id, folder.name);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
                    >
                      <Share2 className="w-4 h-4 text-indigo-500" />
                      <span>Share link</span>
                    </button>
                    <button
                      onClick={() => {
                        setContextMenu(null);
                        openShareModal('folder', folder.id, folder.name);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-[#25D366] transition"
                    >
                      <MessageCircle className="w-4 h-4 text-[#25D366]" />
                      <span>Share to WhatsApp</span>
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    setContextMenu(null);
                    handleStar('folder', folder.id);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
                >
                  <Star className={`w-4 h-4 ${folder.isStarred ? 'text-amber-400 fill-amber-400' : 'text-slate-400'}`} />
                  <span>{folder.isStarred ? 'Remove from Starred' : 'Add to Starred'}</span>
                </button>
                <button
                  onClick={() => {
                    setContextMenu(null);
                    setRenameModal({ type: 'folder', id: folder.id, name: folder.name });
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition"
                >
                  <Edit3 className="w-4 h-4 text-slate-500" />
                  <span>Rename</span>
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <div className="px-3 py-1 text-[10px] uppercase font-bold tracking-wider text-slate-400">
                  Tag Color
                </div>
                <div className="px-2 py-1 flex items-center justify-between">
                  {[
                    { color: '#ef4444', label: 'Red' },
                    { color: '#f59e0b', label: 'Amber' },
                    { color: '#10b981', label: 'Green' },
                    { color: '#3b82f6', label: 'Blue' },
                    { color: '#8b5cf6', label: 'Purple' },
                  ].map((t) => (
                    <button
                      key={t.color}
                      type="button"
                      title={t.label}
                      onClick={() => {
                        setColorTag(folder.id, colorTags[folder.id] === t.color ? null : t.color);
                        setContextMenu(null);
                      }}
                      className={`w-5 h-5 rounded-full transition-transform hover:scale-125 flex items-center justify-center ${
                        colorTags[folder.id] === t.color ? 'ring-2 ring-offset-2 ring-indigo-500 scale-110' : ''
                      }`}
                      style={{ backgroundColor: t.color }}
                    >
                      {colorTags[folder.id] === t.color && <Check className="w-3 h-3 text-white stroke-[3]" />}
                    </button>
                  ))}
                  <button
                    type="button"
                    title="Clear Tag"
                    onClick={() => {
                      setColorTag(folder.id, null);
                      setContextMenu(null);
                    }}
                    className="w-5 h-5 rounded-full border border-dashed border-slate-400 hover:border-slate-600 dark:border-slate-600 dark:hover:border-slate-400 flex items-center justify-center text-slate-400 hover:text-slate-600 transition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                {view === 'trash' ? (
                  <>
                    <button
                      onClick={() => {
                        setContextMenu(null);
                        handleRestore('folder', folder.id);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-slate-800 text-emerald-600 transition"
                    >
                      <RotateCcw className="w-4 h-4 text-emerald-600" />
                      <span>Restore</span>
                    </button>
                    <button
                      onClick={() => {
                        setContextMenu(null);
                        setConfirmModal({
                          title: `Delete "${folder.name}" forever?`,
                          description: 'This folder will be permanently deleted from NOOR DRIVE.',
                          confirmText: 'Delete Forever',
                          onConfirm: () => handlePermanentDelete('folder', folder.id),
                        });
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-50 dark:hover:bg-slate-800 text-rose-600 transition"
                    >
                      <Trash2 className="w-4 h-4 text-rose-600" />
                      <span>Delete forever</span>
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => {
                      setContextMenu(null);
                      setConfirmModal({
                        title: `Move "${folder.name}" to Trash?`,
                        description: 'You can restore this folder later from Trash.',
                        confirmText: 'Move to Trash',
                        onConfirm: () => handleTrash('folder', folder.id),
                      });
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-rose-50 dark:hover:bg-slate-800 text-rose-600 transition"
                  >
                    <Trash2 className="w-4 h-4 text-rose-600" />
                    <span>Move to trash</span>
                  </button>
                )}
              </div>
            );
          })()}
        </div>
        </>
      )}

      {/* Storage Cleaner & Duplicate Finder Modal */}
      {cleanerModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-500" /> Storage Cleaner & Optimizer
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Analyze duplicate SHA-256 files and largest files in your drive
                </p>
              </div>
              <button
                onClick={() => setCleanerModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-slate-200/80 dark:border-slate-800 px-5 gap-4">
              <button
                onClick={() => setCleanerTab('duplicates')}
                className={`py-3 text-sm font-semibold border-b-2 transition ${
                  cleanerTab === 'duplicates'
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                Duplicate Files {cleanerData?.totalGroups ? `(${cleanerData.totalGroups})` : ''}
              </button>
              <button
                onClick={() => setCleanerTab('large')}
                className={`py-3 text-sm font-semibold border-b-2 transition ${
                  cleanerTab === 'large'
                    ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                Large Files {largeFilesData.length > 0 ? `(${largeFilesData.length})` : ''}
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {cleanerLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                  <span className="text-sm text-slate-500">Scanning your drive...</span>
                </div>
              ) : cleanerTab === 'duplicates' ? (
                <>
                  {cleanerData?.groups?.length > 0 ? (
                    <>
                      <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-rose-700 dark:text-rose-300 block">
                            {cleanerData.totalGroups} Duplicate File Sets Found
                          </span>
                          <span className="text-[11px] text-rose-600 dark:text-rose-400">
                            You can reclaim up to {formatBytes(cleanerData.totalWastedBytes)} by cleaning duplicate copies.
                          </span>
                        </div>
                      </div>

                      <div className="space-y-3">
                        {cleanerData.groups.map((grp: any, idx: number) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-2"
                          >
                            <div className="flex items-center justify-between text-xs font-semibold">
                              <span>
                                {grp.files.length} Copies • {formatBytes(grp.sizeBytes)} each
                              </span>
                              <span className="text-rose-600 font-mono text-[11px]">
                                Wastes {formatBytes(grp.wastedBytes)}
                              </span>
                            </div>
                            <div className="space-y-1.5 divide-y divide-slate-200/60 dark:divide-slate-700/60">
                              {grp.files.map((f: any, fIdx: number) => (
                                <div key={f.id} className="pt-1.5 flex items-center justify-between text-xs">
                                  <div className="min-w-0 flex-1 pr-3">
                                    <span className="font-medium text-slate-800 dark:text-slate-100 truncate block">
                                      {f.name}
                                    </span>
                                    <span className="text-[10px] text-slate-500">
                                      Folder: {f.folderName} • {formatDateTime(f.createdAt)}
                                    </span>
                                  </div>
                                  {fIdx === 0 ? (
                                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                      Primary
                                    </span>
                                  ) : (
                                    <button
                                      onClick={async () => {
                                        try {
                                          await apiFetch(`/drive/file/${f.id}/trash`, { method: 'PATCH' });
                                          showToast(`Moved "${f.name}" copy to Trash`);
                                          openStorageCleaner();
                                          loadDrive(true);
                                        } catch (e: any) {
                                          showToast(e.message, 'error');
                                        }
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-xs font-semibold transition"
                                    >
                                      Trash Copy
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="py-12 flex flex-col items-center justify-center text-center">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center mb-3">
                        <Check className="w-6 h-6 text-emerald-600" />
                      </div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">No Duplicates Found!</h4>
                      <p className="text-xs text-slate-500 max-w-xs mt-1">
                        All files in your NOOR DRIVE have unique SHA-256 signatures. No wasted space detected.
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-2">
                  {largeFilesData.length > 0 ? (
                    largeFilesData.map((f: any) => (
                      <div
                        key={f.id}
                        className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate block">
                            {f.name}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            Folder: {f.folderName} • {formatDateTime(f.createdAt)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                            {formatBytes(f.sizeBytes)}
                          </span>
                          <button
                            onClick={() => handlePreview(f)}
                            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                            title="Preview"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleTrash('file', f.id)}
                            className="p-1.5 rounded-lg hover:bg-rose-100 text-rose-600"
                            title="Move to Trash"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-12 text-center text-slate-500 text-xs">No files found.</div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Secret Vault PIN Modal */}
      {vaultPinModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="animate-modal-pop w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Secret Vault 🔒
                  </h3>
                  <p className="text-xs text-slate-500">
                    {vaultMode === 'unlock'
                      ? 'Enter 6-digit PIN to unlock'
                      : 'Set or Reset PIN via Email OTP'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setVaultPinModalOpen(false);
                  setVaultPinInput('');
                  setVaultPinError('');
                  setVaultMode('unlock');
                }}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* UNLOCK MODE */}
            {vaultMode === 'unlock' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setVaultPinError('');
                  if (!vaultPinInput) return;

                  try {
                    const res = await apiFetch('/drive/vault/verify-pin', {
                      method: 'POST',
                      body: JSON.stringify({ pin: vaultPinInput }),
                    });
                    if (res.valid) {
                      setIsVaultUnlocked(true);
                      setVaultPinModalOpen(false);
                      setVaultPinInput('');
                      navigateDrive('vault', null);
                      showToast('Secret Vault unlocked! 🔓', 'success');
                      return;
                    }
                    if (res.needsSetup) {
                      setVaultMode('verify');
                      return;
                    }
                    setVaultPinError(res.message || 'Incorrect PIN');
                  } catch (err: any) {
                    const saved = localStorage.getItem('noor_vault_pin');
                    if (saved && saved === vaultPinInput) {
                      setIsVaultUnlocked(true);
                      setVaultPinModalOpen(false);
                      setVaultPinInput('');
                      navigateDrive('vault', null);
                      showToast('Secret Vault unlocked! 🔓', 'success');
                    } else {
                      setVaultPinError('Incorrect PIN. Please try again.');
                    }
                  }
                }}
                className="space-y-4"
              >
                <div>
                  <input
                    type="password"
                    maxLength={6}
                    autoFocus
                    value={vaultPinInput}
                    onChange={(e) => {
                      setVaultPinInput(e.target.value.replace(/\D/g, ''));
                      setVaultPinError('');
                    }}
                    placeholder="••••••"
                    className="w-full text-center tracking-[1em] text-2xl font-mono py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  {vaultPinError && (
                    <p className="text-xs text-rose-500 text-center mt-2 font-medium">
                      {vaultPinError}
                    </p>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVaultPinModalOpen(false);
                      setVaultPinInput('');
                      setVaultPinError('');
                    }}
                    className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 dark:hover:bg-slate-100 text-xs font-semibold transition shadow-xs"
                  >
                    Unlock Vault
                  </button>
                </div>

                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={async () => {
                      setVaultMode('verify');
                      setVaultSendingOtp(true);
                      setVaultPinError('');
                      try {
                        const res = await apiFetch('/drive/vault/request-pin-otp', { method: 'POST' });
                        if (res.maskedEmail) setVaultMaskedEmail(res.maskedEmail);
                        setVaultCooldown(60);
                        showToast('6-digit code sent to your email! 📧', 'success');
                      } catch (err: any) {
                        setVaultPinError(err.message || 'Failed to send verification code');
                      } finally {
                        setVaultSendingOtp(false);
                      }
                    }}
                    className="text-xs font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400 transition"
                  >
                    Forgot or Set PIN via Email? (ইমেইলে পিন রিসেট)
                  </button>
                </div>
              </form>
            ) : (
              /* OTP VERIFICATION & SET PIN MODE */
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setVaultPinError('');
                  if (!vaultOtpInput || vaultOtpInput.length !== 6) {
                    setVaultPinError('Please enter the 6-digit code from email');
                    return;
                  }
                  if (!vaultNewPin || vaultNewPin.length < 4) {
                    setVaultPinError('PIN must be at least 4 digits');
                    return;
                  }
                  if (vaultNewPin !== vaultConfirmPin) {
                    setVaultPinError('PIN confirmation does not match');
                    return;
                  }

                  try {
                    await apiFetch('/drive/vault/set-pin', {
                      method: 'POST',
                      body: JSON.stringify({ code: vaultOtpInput, pin: vaultNewPin }),
                    });
                    localStorage.setItem('noor_vault_pin', vaultNewPin);
                    setIsVaultUnlocked(true);
                    setVaultPinModalOpen(false);
                    setVaultPinInput('');
                    setVaultOtpInput('');
                    setVaultNewPin('');
                    setVaultConfirmPin('');
                    setVaultMode('unlock');
                    navigateDrive('vault', null);
                    showToast('Secret Vault PIN successfully set & unlocked! 🔒', 'success');
                  } catch (err: any) {
                    setVaultPinError(err.message || 'Failed to set PIN');
                  }
                }}
                className="space-y-3"
              >
                <div className="p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200">
                  <p className="font-semibold">6-Digit Code Sent to Email</p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    Check your email ({vaultMaskedEmail}) for the verification code.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Verification Code (OTP)
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    required
                    value={vaultOtpInput}
                    onChange={(e) => setVaultOtpInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="w-full text-center tracking-widest text-lg font-mono py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    New Vault PIN (4-6 Digits)
                  </label>
                  <input
                    type="password"
                    maxLength={6}
                    required
                    value={vaultNewPin}
                    onChange={(e) => setVaultNewPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••••"
                    className="w-full text-center tracking-widest text-lg font-mono py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Confirm New PIN
                  </label>
                  <input
                    type="password"
                    maxLength={6}
                    required
                    value={vaultConfirmPin}
                    onChange={(e) => setVaultConfirmPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••••"
                    className="w-full text-center tracking-widest text-lg font-mono py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {vaultPinError && (
                  <p className="text-xs text-rose-500 text-center font-medium">
                    {vaultPinError}
                  </p>
                )}

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    disabled={vaultCooldown > 0 || vaultSendingOtp}
                    onClick={async () => {
                      setVaultSendingOtp(true);
                      setVaultPinError('');
                      try {
                        const res = await apiFetch('/drive/vault/request-pin-otp', { method: 'POST' });
                        if (res.maskedEmail) setVaultMaskedEmail(res.maskedEmail);
                        setVaultCooldown(60);
                        showToast('New code sent to email! 📧', 'success');
                      } catch (err: any) {
                        setVaultPinError(err.message || 'Failed to resend code');
                      } finally {
                        setVaultSendingOtp(false);
                      }
                    }}
                    className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 disabled:opacity-50 transition"
                  >
                    {vaultCooldown > 0 ? `Resend in ${vaultCooldown}s` : 'Resend Code (পুনরায় পাঠান)'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setVaultMode('unlock');
                      setVaultPinError('');
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                  >
                    Back to Unlock
                  </button>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 dark:hover:bg-slate-100 text-xs font-bold transition shadow-xs"
                >
                  Verify Code &amp; Save PIN
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* File Version History Modal */}
      {versionModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="animate-modal-pop w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <History className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-base text-slate-900 dark:text-white truncate">
                    Version History
                  </h3>
                  <p className="text-xs text-slate-500 truncate">{versionModal.file.name}</p>
                </div>
              </div>
              <button
                onClick={() => setVersionModal(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2">
              {versionModal.loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
                  <span className="text-xs text-slate-500">Loading version timeline...</span>
                </div>
              ) : versionModal.versions.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  This file is at initial Version 1. Previous versions will appear here when updated.
                </div>
              ) : (
                versionModal.versions.map((ver: any) => (
                  <div
                    key={ver.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between text-xs gap-3 ${
                      ver.isCurrent
                        ? 'bg-purple-50/60 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800/80'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          Version {ver.versionNumber}
                        </span>
                        {ver.isCurrent && (
                          <span className="px-2 py-0.5 rounded-md bg-purple-600 text-white text-[10px] font-bold">
                            Active
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 block mt-0.5">
                        {formatBytes(ver.sizeBytes)} • {formatDateTime(ver.createdAt)}
                      </span>
                    </div>
                    {!ver.isCurrent && (
                      <button
                        onClick={() => handleRestoreVersion(versionModal.file.id, ver.versionNumber)}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-700 hover:bg-purple-50 text-purple-600 dark:text-purple-300 font-semibold text-xs border border-purple-200 dark:border-purple-800 transition"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Background Audio Player */}
      <AudioPlayerBar
        track={activeAudioTrack}
        playlist={audioPlaylist}
        currentIndex={audioCurrentIndex}
        onTrackChange={(nextTrack, nextIdx) => {
          setActiveAudioTrack(nextTrack);
          setAudioCurrentIndex(nextIdx);
        }}
        onClose={() => {
          setActiveAudioTrack(null);
          setAudioPlaylist([]);
        }}
      />

      {/* Spotlight Command Palette (⌘K / Ctrl+K) */}
      <SpotlightPalette
        isOpen={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        files={files}
        folders={folders}
        onNavigate={(newView, fId) => {
          navigateDrive(newView, fId);
        }}
        onOpenFile={(f) => {
          handlePreview(f);
        }}
        onNewFolder={() => setNewFolderOpen(true)}
        onUpload={() => fileInputRef.current?.click()}
        onToggleDarkMode={() => setDarkMode(!darkMode)}
        darkMode={darkMode}
        onLockVault={handleLogout}
        onOpenAppDownload={() => setAppDownloadModalOpen(true)}
        onOpenStorageCleaner={() => setStorageModalOpen(true)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl shadow-xl text-sm font-semibold flex items-center gap-2 text-white ${
            toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'
          }`}
        >
          {toast.type === 'success' ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default function DriveDashboard() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f6f7f9]">
          <Loader2 className="w-8 h-8 text-zinc-700 animate-spin" />
        </div>
      }
    >
      <DriveDashboardContent />
    </Suspense>
  );
}
