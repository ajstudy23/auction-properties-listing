/**
 * Direct-to-S3 image uploader using presigned PUT URLs.
 * Flow: select file → POST /properties/:id/images (get presigned URL) → PUT to S3 → CDN URL persisted.
 */
import { useRef, useState } from 'react'
import api from '@/lib/api'
import type { ApiResponse } from '@/types'
import Spinner from '@/components/ui/Spinner'
import clsx from 'clsx'

interface PresignedResponse {
  upload_url: string
  object_key: string
  cdn_url: string
  expires_in: number
}

interface UploadedImage {
  cdn_url:    string
  object_key: string
}

interface Props {
  propertyId: string
  existing:   string[]           // existing CDN URLs already on the property
  onUploaded: (url: string) => void
  onDeleted:  (url: string) => void
}

export default function ImageUploader({ propertyId, existing, onUploaded, onDeleted }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError]         = useState('')
  const [progress, setProgress]   = useState<Record<string, number>>({})

  const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']
  const MAX_SIZE  = 8 * 1024 * 1024 // 8 MB

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return
    setError('')
    setUploading(true)

    for (const file of Array.from(files)) {
      if (!ACCEPTED.includes(file.type)) {
        setError(`${file.name}: only JPEG, PNG and WebP are supported.`)
        continue
      }
      if (file.size > MAX_SIZE) {
        setError(`${file.name}: file must be under 8 MB.`)
        continue
      }

      try {
        // 1. Get presigned PUT URL from API
        const res = await api.post<ApiResponse<PresignedResponse>>(
          `/properties/${propertyId}/images`,
          { filename: file.name, content_type: file.type },
        )
        const { upload_url, cdn_url } = res.data.data

        // 2. Upload directly to S3 — no Authorization header (presigned URL handles auth)
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest()
          xhr.open('PUT', upload_url)
          xhr.setRequestHeader('Content-Type', file.type)
          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
              setProgress((p) => ({ ...p, [file.name]: Math.round((e.loaded / e.total) * 100) }))
            }
          }
          xhr.onload  = () => (xhr.status === 200 ? resolve() : reject(new Error(`S3 error: ${xhr.status}`)))
          xhr.onerror = () => reject(new Error('Upload failed'))
          xhr.send(file)
        })

        onUploaded(cdn_url)
        setProgress((p) => { const n = { ...p }; delete n[file.name]; return n })
      } catch (e: unknown) {
        setError(`${file.name}: ${(e as Error).message}`)
      }
    }

    setUploading(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  async function handleDelete(cdnUrl: string) {
    try {
      // object_key is base64url of the S3 key — derive from CDN URL path
      const path = new URL(cdnUrl).pathname.slice(1) // strip leading /
      const encoded = btoa(path).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
      await api.delete(`/properties/${propertyId}/images/${encoded}`)
      onDeleted(cdnUrl)
    } catch {
      setError('Failed to delete image.')
    }
  }

  return (
    <div className="space-y-3">
      {/* Existing images */}
      {existing.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
          {existing.map((url) => (
            <div key={url} className="relative group aspect-square rounded-lg overflow-hidden border border-gray-200">
              <img src={url} alt="" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => handleDelete(url)}
                className="absolute top-1 right-1 bg-red-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                title="Remove image"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Upload progress */}
      {Object.entries(progress).map(([name, pct]) => (
        <div key={name} className="flex items-center gap-3 text-sm">
          <span className="truncate flex-1 text-gray-600">{name}</span>
          <div className="w-32 h-2 bg-gray-200 rounded-full overflow-hidden">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-xs text-gray-400">{pct}%</span>
        </div>
      ))}

      {error && <p className="text-xs text-red-600">{error}</p>}

      {/* Drop zone */}
      <label
        className={clsx(
          'flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-lg p-6 cursor-pointer transition-colors',
          'border-gray-300 hover:border-primary hover:bg-blue-50',
        )}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files) }}
      >
        {uploading ? (
          <Spinner />
        ) : (
          <>
            <svg className="h-8 w-8 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span className="text-sm text-gray-500">
              Drag & drop images here, or <span className="text-primary font-medium">browse</span>
            </span>
            <span className="text-xs text-gray-400">JPEG, PNG, WebP · Max 8 MB each</span>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(',')}
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
          disabled={uploading}
        />
      </label>
    </div>
  )
}
