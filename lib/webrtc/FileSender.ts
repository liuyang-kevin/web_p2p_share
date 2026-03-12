import { FileMetadata } from '../signaling/types'

const CHUNK_SIZE = 64 * 1024 // 64KB
const MAX_BUFFERED_AMOUNT = 16 * 1024 * 1024 // 16MB
const BUFFER_LOW_THRESHOLD = 1 * 1024 * 1024 // 1MB

export type ProgressCallback = (sentBytes: number, totalBytes: number, speedBps: number) => void

export class FileSender {
  private dc: RTCDataChannel
  private file: File
  private offset = 0
  private startTime = 0
  private lastProgressTime = 0
  private lastProgressBytes = 0
  onProgress?: ProgressCallback
  onDone?: () => void
  onError?: (err: Error) => void

  constructor(dc: RTCDataChannel, file: File) {
    this.dc = dc
    this.file = file
  }

  send(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.startTime = Date.now()
      this.lastProgressTime = this.startTime
      this.lastProgressBytes = 0

      // Send metadata first
      const metadata: FileMetadata = {
        name: this.file.name,
        size: this.file.size,
        type: this.file.type || 'application/octet-stream',
      }
      this.dc.send(JSON.stringify({ type: 'file-metadata', payload: metadata }))

      this.dc.bufferedAmountLowThreshold = BUFFER_LOW_THRESHOLD
      this.dc.onbufferedamountlow = () => this.sendNextChunks()

      this.onDone = resolve
      this.onError = reject

      this.sendNextChunks()
    })
  }

  private async sendNextChunks(): Promise<void> {
    try {
      while (
        this.offset < this.file.size &&
        this.dc.bufferedAmount < MAX_BUFFERED_AMOUNT
      ) {
        const end = Math.min(this.offset + CHUNK_SIZE, this.file.size)
        const slice = this.file.slice(this.offset, end)
        const buffer = await slice.arrayBuffer()
        this.dc.send(buffer)
        this.offset += buffer.byteLength
        this.reportProgress()
      }

      if (this.offset >= this.file.size) {
        // All chunks sent — clear handler to prevent re-entry, then signal completion
        this.dc.onbufferedamountlow = null
        this.dc.send(JSON.stringify({ type: 'transfer-done' }))

        // Wait for receiver's ACK before resolving. dc.send() only places data into the
        // local SCTP buffer; calling onDone immediately would let the caller close the PC
        // before transfer-done is actually delivered, causing a DataChannel error on the
        // receiver. The ACK confirms the receiver processed transfer-done.
        let ackReceived = false
        this.dc.onmessage = (event) => {
          if (typeof event.data === 'string') {
            try {
              if (JSON.parse(event.data)?.type === 'transfer-ack') {
                ackReceived = true
                this.dc.onmessage = null
                this.onDone?.()
              }
            } catch { /* ignore */ }
          }
        }
        // Safety fallback: resolve after 5s even if ACK is lost (e.g. very slow network)
        setTimeout(() => {
          if (!ackReceived) {
            this.dc.onmessage = null
            this.onDone?.()
          }
        }, 5_000)
      }
      // Otherwise wait for onbufferedamountlow to fire again
    } catch (err) {
      this.onError?.(err instanceof Error ? err : new Error(String(err)))
    }
  }

  private reportProgress(): void {
    const now = Date.now()
    const elapsed = (now - this.lastProgressTime) / 1000
    if (elapsed < 0.25) return // throttle to ~4 updates/sec

    const bytesSinceLast = this.offset - this.lastProgressBytes
    const speedBps = bytesSinceLast / elapsed

    this.onProgress?.(this.offset, this.file.size, speedBps)
    this.lastProgressTime = now
    this.lastProgressBytes = this.offset
  }
}
