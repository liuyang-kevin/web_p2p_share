import { FileMetadata } from '../signaling/types'

export type ProgressCallback = (receivedBytes: number, totalBytes: number, speedBps: number) => void

// File System Access API types (not in all TS libs yet)
declare global {
  interface Window {
    showSaveFilePicker?: (options?: {
      suggestedName?: string
      types?: Array<{ description: string; accept: Record<string, string[]> }>
    }) => Promise<FileSystemFileHandle>
  }
}

export class FileReceiver {
  private dc: RTCDataChannel
  private metadata: FileMetadata | null = null
  private chunks: ArrayBuffer[] = []
  private receivedBytes = 0
  private lastProgressTime = 0
  private lastProgressBytes = 0
  private writable: FileSystemWritableFileStream | null = null
  private useFSA = false // File System Access API

  onProgress?: ProgressCallback
  onDone?: (file: { name: string; size: number }) => void
  onError?: (err: Error) => void

  constructor(dc: RTCDataChannel) {
    this.dc = dc
  }

  listen(): void {
    this.lastProgressTime = Date.now()

    this.dc.onmessage = async (event: MessageEvent) => {
      try {
        if (typeof event.data === 'string') {
          await this.handleControl(JSON.parse(event.data))
        } else {
          await this.handleChunk(event.data as ArrayBuffer)
        }
      } catch (err) {
        this.onError?.(err instanceof Error ? err : new Error(String(err)))
      }
    }

    this.dc.onerror = (e) => {
      this.onError?.(new Error('DataChannel error: ' + String(e)))
    }
  }

  private async handleControl(msg: { type: string; payload?: unknown }): Promise<void> {
    if (msg.type === 'file-metadata') {
      this.metadata = msg.payload as FileMetadata

      // For large files (>512MB), try to use File System Access API to stream to disk
      if (this.metadata.size > 512 * 1024 * 1024 && window.showSaveFilePicker) {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: this.metadata.name,
          })
          this.writable = await handle.createWritable()
          this.useFSA = true
        } catch {
          // User cancelled or API unavailable — fall back to in-memory
          this.useFSA = false
        }
      }
    } else if (msg.type === 'transfer-done') {
      await this.finalize()
    }
  }

  private async handleChunk(chunk: ArrayBuffer): Promise<void> {
    if (this.useFSA && this.writable) {
      await this.writable.write(chunk)
    } else {
      this.chunks.push(chunk)
    }
    this.receivedBytes += chunk.byteLength
    this.reportProgress()
  }

  private async finalize(): Promise<void> {
    if (!this.metadata) return

    // ACK first (while DC is still open) so the sender knows transfer-done was received
    // and can safely close the PC without dropping the message.
    try {
      if (this.dc.readyState === 'open') {
        this.dc.send(JSON.stringify({ type: 'transfer-ack' }))
      }
    } catch { /* ignore */ }

    // Clear handlers so the DataChannel close (triggered by the sender's PC teardown)
    // doesn't fire onError after a successful transfer.
    this.dc.onmessage = null
    this.dc.onerror = null

    if (this.useFSA && this.writable) {
      await this.writable.close()
      this.writable = null
    } else {
      // Assemble in-memory and trigger browser download
      const blob = new Blob(this.chunks, { type: this.metadata.type })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = this.metadata.name
      a.click()
      // Revoke after a short delay to allow the download to start
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      this.chunks = []
    }

    this.onDone?.({ name: this.metadata.name, size: this.metadata.size })
  }

  private reportProgress(): void {
    if (!this.metadata) return
    const now = Date.now()
    const elapsed = (now - this.lastProgressTime) / 1000
    if (elapsed < 0.25) return

    const bytesSinceLast = this.receivedBytes - this.lastProgressBytes
    const speedBps = bytesSinceLast / elapsed

    this.onProgress?.(this.receivedBytes, this.metadata.size, speedBps)
    this.lastProgressTime = now
    this.lastProgressBytes = this.receivedBytes
  }
}
