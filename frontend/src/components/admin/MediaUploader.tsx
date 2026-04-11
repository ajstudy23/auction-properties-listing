/**
 * MediaUploader — unified uploader for images, videos, and documents.
 * Each type has its own tab with a drag-and-drop zone.
 * Upload flow: get presigned PUT URL from API → upload directly to S3.
 */
import { useRef, useState } from 'react'
import api from '@/lib/api'
import type { ApiResponse, PropertyDocument } from '@/types'
import Spinner from '@/components/ui/Spinner'
import clsx from 'clsx'
import { Image, Film, FileText, Upload, Trash2, Play } from 'lucide-react'

// ── Types ─────────────────────────────────────────────────────────────────────

interface PresignedResponse {
  upload_url:  string
  object_key:  string
  cdn_url?:    string
  expires_in:  number
}

type Tab = 'images' | 'videos' | 'documents'

interface Props {
  propertyId:       string
  /** Override the API base path. Defaults to `/properties/${propertyId}`. */
  entityPath?:      string
  existingImages:   string[]
  existingVideos:   string[]
  existingDocs:     PropertyDocument[]
  onImageUploaded:  (url: string) => void
  onImageDeleted:   (url: string) => void
  onVideoUploaded:  (url: string) => void
  onVideoDeleted:   (url: string) => void
  onDocUploaded:    (doc: PropertyDocument) => void
  onDocDeleted:     (key: string) => void
}

const DOC_TYPES = [
  { value: 'auction_notice',    label: 'Auction Notice' },
  { value: 'valuation_report',  label: 'Valuation Report' },
  { value: 'title_deed',        label: 'Title Deed' },
  { value: 'possession_cert',   label: 'Possession Certificate' },
  { value: 'noc',               label: 'NOC' },
  { value: 'other',             label: 'Other' },
]

// ── Helpers ───────────────────────────────────────────────────────────────────

function encodeKey(cdnUrl: string): string {
  const path = new URL(cdnUrl).pathname.slice(1)
  return btoa(path).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

function encodeObjectKey(key: string): string {
  return btoa(key).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

async function uploadToS3(
  presignedUrl: string,
  file: File,
  onProgress?: (pct: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', presignedUrl)
    xhr.setRequestHeader('Content-Type', file.type)
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
      }
    }
    xhr.onload  = () => (xhr.status === 200 ? resolve() : reject(new Error(`S3 ${xhr.status}`)))
    xhr.onerror = () => reject(new Error('Upload failed'))
    xhr.send(file)
  })
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function MediaUploader({
  propertyId,
  entityPath,
  existingImages, existingVideos, existingDocs,
  onImageUploaded, onImageDeleted,
  onVideoUploaded, onVideoDeleted,
  onDocUploaded,   onDocDeleted,
}: Props) {
  const basePath = entityPath ?? `/properties/${propertyId}`
  const [activeTab, setActiveTab] = useState<Tab>('images')
  const [uploading,  setUploading]  = useState(false)
  const [error,      setError]      = useState('')
  const [progress,   setProgress]   = useState<Record<string, number>>({})
  const [docType,    setDocType]     = useState('auction_notice')

  const imageRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLInputElement>(null)
  const docRef   = useRef<HTMLInputElement>(null)

  // ── Image upload ────────────────────────────────────────────────────────────

  async function handleImages(files: FileList | null) {
    if (!files?.length) return
    setError('')
    setUploading(true)
    for (const file of Array.from(files)) {
      if (!['image/jpeg','image/png','image/webp'].includes(file.type)) {
        setError(`${file.name}: only JPEG, PNG, WebP supported`); continue
      }
      if (file.size > 8 * 1024 * 1024) {
        setError(`${file.name}: max 8 MB`); continue
      }
      try {
        const res = await api.post<ApiResponse<PresignedResponse>>(
          `${basePath}/images`,
          { filename: file.name, content_type: file.type },
        )
        const { upload_url, cdn_url } = res.data.data
        await uploadToS3(upload_url, file, (pct) =>
          setProgress((p) => ({ ...p, [file.name]: pct }))
        )
        if (cdn_url) onImageUploaded(cdn_url)
        setProgress((p) => { const n = { ...p }; delete n[file.name]; return n })
      } catch (e) { setError(`${file.name}: ${(e as Error).message}`) }
    }
    setUploading(false)
    if (imageRef.current) imageRef.current.value = ''
  }

  async function deleteImage(url: string) {
    try {
      await api.delete(`${basePath}/images/${encodeKey(url)}`)
      onImageDeleted(url)
    } catch { setError('Failed to delete image.') }
  }

  // ── Video upload ────────────────────────────────────────────────────────────

  async function handleVideos(files: FileList | null) {
    if (!files?.length) return
    setError('')
    setUploading(true)
    for (const file of Array.from(files)) {
      const allowed = ['video/mp4','video/webm','video/quicktime','video/x-msvideo']
      if (!allowed.includes(file.type)) {
        setError(`${file.name}: only MP4, WebM, MOV, AVI supported`); continue
      }
      if (file.size > 500 * 1024 * 1024) {
        setError(`${file.name}: max 500 MB`); continue
      }
      try {
        const res = await api.post<ApiResponse<PresignedResponse>>(
          `${basePath}/videos`,
          { filename: file.name, content_type: file.type },
        )
        const { upload_url, cdn_url } = res.data.data
        await uploadToS3(upload_url, file, (pct) =>
          setProgress((p) => ({ ...p, [file.name]: pct }))
        )
        if (cdn_url) onVideoUploaded(cdn_url)
        setProgress((p) => { const n = { ...p }; delete n[file.name]; return n })
      } catch (e) { setError(`${file.name}: ${(e as Error).message}`) }
    }
    setUploading(false)
    if (videoRef.current) videoRef.current.value = ''
  }

  async function deleteVideo(url: string) {
    try {
      await api.delete(`${basePath}/videos/${encodeKey(url)}`)
      onVideoDeleted(url)
    } catch { setError('Failed to delete video.') }
  }

  // ── Document upload ─────────────────────────────────────────────────────────

  async function handleDocs(files: FileList | null) {
    if (!files?.length) return
    setError('')
    setUploading(true)
    for (const file of Array.from(files)) {
      if (file.type !== 'application/pdf') {
        setError(`${file.name}: only PDF supported`); continue
      }
      if (file.size > 20 * 1024 * 1024) {
        setError(`${file.name}: max 20 MB`); continue
      }
      try {
        const res = await api.post<ApiResponse<PresignedResponse>>(
          `${basePath}/documents`,
          { filename: file.name, doc_type: docType },
        )
        const { upload_url, object_key } = res.data.data
        await uploadToS3(upload_url, file, (pct) =>
          setProgress((p) => ({ ...p, [file.name]: pct }))
        )
        onDocUploaded({
          key: object_key,
          name: file.name,
          doc_type: docType,
          uploaded_at: new Date().toISOString(),
        })
        setProgress((p) => { const n = { ...p }; delete n[file.name]; return n })
      } catch (e) { setError(`${file.name}: ${(e as Error).message}`) }
    }
    setUploading(false)
    if (docRef.current) docRef.current.value = ''
  }

  async function deleteDoc(key: string) {
    try {
      await api.delete(`${basePath}/documents/${encodeObjectKey(key)}`)
      onDocDeleted(key)
    } catch { setError('Failed to delete document.') }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  const TABS: { id: Tab; label: string; Icon: typeof Image; count: number }[] = [
    { id: 'images',    label: 'Photos',    Icon: Image,    count: existingImages.length },
    { id: 'videos',    label: 'Videos',    Icon: Film,     count: existingVideos.length },
    { id: 'documents', label: 'Documents', Icon: FileText, count: existingDocs.length },
  ]

  return (
    <div className="space-y-4">
      {/* Tab bar */}
      <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
        {TABS.map(({ id, label, Icon, count }) => (
          <button
            key={id}
            type="button"
            onClick={() => { setActiveTab(id); setError('') }}
            className={clsx(
              'flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-all',
              activeTab === id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-700',
            )}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
            {count > 0 && (
              <span className={clsx(
                'rounded-full px-1.5 py-0.5 text-xs font-semibold leading-none',
                activeTab === id ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-600',
              )}>{count}</span>
            )}
          </button>
        ))}
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</div>
      )}

      {/* Upload progress bars */}
      {Object.entries(progress).map(([name, pct]) => (
        <div key={name} className="flex items-center gap-3 text-sm">
          <span className="min-w-0 flex-1 truncate text-slate-600">{name}</span>
          <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="w-8 text-right text-xs text-slate-400">{pct}%</span>
        </div>
      ))}

      {/* ── Images tab ── */}
      {activeTab === 'images' && (
        <div className="space-y-3">
          {existingImages.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
              {existingImages.map((url) => (
                <div key={url} className="group relative aspect-square overflow-hidden rounded-lg border border-slate-200">
                  <img src={url} alt="" className="h-full w-full object-cover" />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => deleteImage(url)}
                      className="rounded-full bg-red-600 p-1.5 text-white hover:bg-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <DropZone
            inputRef={imageRef}
            accept="image/jpeg,image/png,image/webp"
            multiple
            uploading={uploading}
            onFiles={handleImages}
            hint="JPEG, PNG, WebP · Max 8 MB each"
            icon={<Image className="h-8 w-8 text-slate-300" />}
          />
        </div>
      )}

      {/* ── Videos tab ── */}
      {activeTab === 'videos' && (
        <div className="space-y-3">
          {existingVideos.length > 0 && (
            <div className="space-y-2">
              {existingVideos.map((url) => {
                const name = decodeURIComponent(url.split('/').pop() ?? url)
                return (
                  <div key={url} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                    <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-purple-100">
                      <Play className="h-4 w-4 text-purple-600" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-700">{name}</p>
                      <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline">
                        Preview
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteVideo(url)}
                      className="flex-shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          <DropZone
            inputRef={videoRef}
            accept="video/mp4,video/webm,video/quicktime,video/x-msvideo"
            multiple
            uploading={uploading}
            onFiles={handleVideos}
            hint="MP4, WebM, MOV, AVI · Max 500 MB each"
            icon={<Film className="h-8 w-8 text-slate-300" />}
          />
        </div>
      )}

      {/* ── Documents tab ── */}
      {activeTab === 'documents' && (
        <div className="space-y-3">
          {existingDocs.length > 0 && (
            <div className="space-y-2">
              {existingDocs.map((doc) => (
                <div key={doc.key} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-orange-100">
                    <FileText className="h-4 w-4 text-orange-600" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-700">{doc.name}</p>
                    <p className="text-xs text-slate-500">
                      {DOC_TYPES.find((t) => t.value === doc.doc_type)?.label ?? doc.doc_type}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteDoc(doc.key)}
                    className="flex-shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Doc type selector */}
          <div>
            <label className="label">Document type</label>
            <select
              className="input mb-3"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
            >
              {DOC_TYPES.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <DropZone
            inputRef={docRef}
            accept="application/pdf"
            multiple
            uploading={uploading}
            onFiles={handleDocs}
            hint="PDF only · Max 20 MB each"
            icon={<FileText className="h-8 w-8 text-slate-300" />}
          />
        </div>
      )}
    </div>
  )
}

// ── DropZone sub-component ────────────────────────────────────────────────────

function DropZone({
  inputRef, accept, multiple, uploading, onFiles, hint, icon,
}: {
  inputRef:  React.RefObject<HTMLInputElement>
  accept:    string
  multiple:  boolean
  uploading: boolean
  onFiles:   (f: FileList | null) => void
  hint:      string
  icon:      React.ReactNode
}) {
  return (
    <label
      className={clsx(
        'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl',
        'border-2 border-dashed border-slate-200 p-8 transition-colors',
        'hover:border-blue-400 hover:bg-blue-50/50',
      )}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files) }}
    >
      {uploading ? (
        <Spinner className="h-6 w-6" />
      ) : (
        <>
          {icon}
          <div className="text-center">
            <span className="flex items-center gap-1.5 text-sm font-medium text-slate-600">
              <Upload className="h-4 w-4" />
              Drag & drop or click to browse
            </span>
            <span className="mt-1 block text-xs text-slate-400">{hint}</span>
          </div>
        </>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => onFiles(e.target.files)}
        disabled={uploading}
      />
    </label>
  )
}
