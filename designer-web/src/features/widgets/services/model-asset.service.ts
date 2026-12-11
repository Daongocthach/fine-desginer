import { ApiError, api } from '@/services/api'
import { useModelUploadStore } from '../stores/model-upload.store'
import type {
  Model3DEquipmentKind,
  Model3DGeneratedEquipment,
  Model3DJointDetection,
  Model3DParamValue,
  Model3DQuality,
  ModelAsset,
} from '../types'

/** Files up to this size go in one request; larger ones in chunks (proxies such as Cloudflare cap bodies at 100 MB). */
const SINGLE_UPLOAD_MAX_SIZE = 32 * 1024 * 1024

/** Attempts per request of a chunked upload: proxies (Cloudflare) sometimes answer with a transient 502. */
const REQUEST_ATTEMPTS = 3
/** Interval between status checks while the server joins (and converts) a chunked upload. */
const STATUS_POLL_MS = 2000

type ModelUploadStatus = { status: 'processing' } | { status: 'done'; asset: ModelAsset }

interface ModelUploadSession {
  uploadId: string
  chunkSize: number
  chunkCount: number
}

/**
 * Uploads a 3D model to the project's assets. GLB/STL/OBJ are stored as they
 * are; STEP/IGES/BREP are converted to GLB first, so the response can take a while.
 * `onProgress` receives the share of bytes sent (0–1) of a chunked upload.
 */
export async function uploadModelAsset(
  projectId: string,
  file: File,
  quality: Model3DQuality = 'medium',
  onProgress?: (sent: number) => void,
  signal?: AbortSignal,
): Promise<ModelAsset> {
  const { begin, end } = useModelUploadStore.getState()
  begin()
  try {
    return await sendModel(projectId, file, quality, onProgress, signal)
  } finally {
    end()
  }
}

/**
 * Joints between parts of a project model, found from the round faces they
 * share: one part key means its children, several keys the parts themselves.
 * `base` is the part the others hang from.
 */
export function detectModelJoints(
  projectId: string,
  model: string,
  parts: string[],
  base?: string,
): Promise<Model3DJointDetection> {
  return api.post<Model3DJointDetection>(`/projects/${encodeURIComponent(projectId)}/assets/models/joints`, {
    model,
    parts,
    ...(base ? { base } : {}),
  })
}

/** Kinds of the component library (parametric equipment). */
export async function listEquipmentKinds(projectId: string): Promise<Model3DEquipmentKind[]> {
  const result = await api.get<{ kinds: Model3DEquipmentKind[] }>(
    `/projects/${encodeURIComponent(projectId)}/assets/models/equipment`,
  )
  return result.kinds
}

/** Generates a component (same kind and params reuse the stored model). */
export function generateEquipmentModel(
  projectId: string,
  kind: string,
  params: Record<string, Model3DParamValue> = {},
): Promise<Model3DGeneratedEquipment> {
  return api.post<Model3DGeneratedEquipment>(`/projects/${encodeURIComponent(projectId)}/assets/models/equipment`, {
    kind,
    params,
  })
}

async function sendModel(
  projectId: string,
  file: File,
  quality: Model3DQuality,
  onProgress?: (sent: number) => void,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted()
  const options = signal ? [{ signal }] : []
  const base = `/projects/${encodeURIComponent(projectId)}/assets/models`
  if (file.size <= SINGLE_UPLOAD_MAX_SIZE) {
    const body = new FormData()
    body.append('model', file)
    body.append('quality', quality)
    return api.post<ModelAsset>(base, body, ...options)
  }

  const session = await api.post<ModelUploadSession>(
    `${base}/uploads`,
    { fileName: file.name, size: file.size },
    ...options,
  )
  const uploadPath = `${base}/uploads/${encodeURIComponent(session.uploadId)}`
  onProgress?.(0)
  for (let index = 0; index < session.chunkCount; index++) {
    signal?.throwIfAborted()
    const chunk = file.slice(index * session.chunkSize, (index + 1) * session.chunkSize)
    await withRetry(() => {
      const body = new FormData()
      body.append('chunk', chunk, file.name)
      return api.put<null>(`${uploadPath}/chunks/${index}`, body, ...options)
    })
    onProgress?.((index + 1) / session.chunkCount)
  }
  // Storing (and converting) can outlast the proxy's request timeout, so the server answers at once and is polled.
  // complete is idempotent on the server, so it can be retried too.
  let state = await withRetry(() => api.post<ModelUploadStatus>(`${uploadPath}/complete`, { quality }, ...options))
  while (state.status === 'processing') {
    await waitForStatus(signal)
    state = await getUploadStatus(uploadPath, signal)
  }
  return state.asset
}

/** One status check; a transient proxy error (502, dropped connection) is checked again. */
async function getUploadStatus(uploadPath: string, signal?: AbortSignal): Promise<ModelUploadStatus> {
  try {
    return await api.get<ModelUploadStatus>(uploadPath, ...(signal ? [{ signal }] : []))
  } catch (error) {
    if (isTransient(error)) return { status: 'processing' }
    throw error
  }
}

/** Dropped connection or a gateway error of the proxy (Cloudflare 52x); the server's own errors are final. */
function isTransient(error: unknown) {
  if (!(error instanceof ApiError)) return false
  const status = error.status ?? 0
  return error.code === 'NETWORK_ERROR' || [502, 503, 504].includes(status) || (status >= 520 && status <= 524)
}

async function withRetry<T>(send: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await send()
    } catch (error) {
      if (!isTransient(error) || attempt >= REQUEST_ATTEMPTS) throw error
    }
  }
}

/** Abort also stops the polling delay immediately. */
function waitForStatus(signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, STATUS_POLL_MS)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}
