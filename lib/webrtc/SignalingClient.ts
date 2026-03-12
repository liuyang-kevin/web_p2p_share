import { SignalingMessage } from '../signaling/types'

export type SignalingHandler = (msg: SignalingMessage) => void

export class SignalingClient {
  private ws: WebSocket | null = null
  private handlers = new Map<string, SignalingHandler[]>()
  private url: string

  constructor(url: string) {
    this.url = url
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url)
      this.ws.onopen = () => resolve()
      this.ws.onerror = (e) => reject(e)
      this.ws.onmessage = (event) => {
        try {
          const msg: SignalingMessage = JSON.parse(event.data)
          const handlers = this.handlers.get(msg.type) ?? []
          handlers.forEach((h) => h(msg))
          // also fire wildcard handlers
          const wildcards = this.handlers.get('*') ?? []
          wildcards.forEach((h) => h(msg))
        } catch {
          console.error('[signaling] failed to parse message', event.data)
        }
      }
      this.ws.onclose = () => {
        const handlers = this.handlers.get('close') ?? []
        handlers.forEach((h) => h({ type: 'error', payload: 'connection-closed' }))
      }
    })
  }

  send(msg: SignalingMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg))
    }
  }

  on(type: string, handler: SignalingHandler): () => void {
    if (!this.handlers.has(type)) this.handlers.set(type, [])
    this.handlers.get(type)!.push(handler)
    return () => {
      const list = this.handlers.get(type) ?? []
      this.handlers.set(type, list.filter((h) => h !== handler))
    }
  }

  once(type: string): Promise<SignalingMessage> {
    return new Promise((resolve) => {
      const off = this.on(type, (msg) => {
        off()
        resolve(msg)
      })
    })
  }

  close(): void {
    this.ws?.close()
    this.ws = null
  }
}
