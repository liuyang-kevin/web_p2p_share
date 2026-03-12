import { useCallback, useRef, useState } from 'react'
import { SignalingClient } from '../webrtc/SignalingClient'
import { createPeerConnection, getConnectionType, ConnectionType } from '../webrtc/PeerConnection'
import { FileReceiver } from '../webrtc/FileReceiver'

export type ReceiverPhase =
  | 'idle'
  | 'connecting'
  | 'waiting-transfer'
  | 'receiving'
  | 'done'
  | 'error'

export interface ReceiverState {
  phase: ReceiverPhase
  fileName: string | null
  fileSize: number | null
  progress: number
  speedBps: number
  connectionType: ConnectionType
  error: string | null
}

export function useFileReceiver() {
  const [state, setState] = useState<ReceiverState>({
    phase: 'idle',
    fileName: null,
    fileSize: null,
    progress: 0,
    speedBps: 0,
    connectionType: 'unknown',
    error: null,
  })

  const signalingRef = useRef<SignalingClient | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)

  const joinRoom = useCallback(async (roomId: string) => {
    setState({ phase: 'connecting', fileName: null, fileSize: null, progress: 0, speedBps: 0, connectionType: 'unknown', error: null })

    const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
    const signaling = new SignalingClient(wsUrl)
    signalingRef.current = signaling

    try {
      await signaling.connect()

      // Listen for room-released and sender-disconnected
      signaling.on('room-released', () => {
        setState((s) => ({ ...s, phase: 'error', error: '发送方已释放房间' }))
        signaling.close()
      })
      signaling.on('sender-disconnected', () => {
        setState((s) => ({ ...s, phase: 'error', error: '发送方已断开连接' }))
        signaling.close()
      })

      signaling.send({ type: 'join-room', roomId })

      // Wait for confirmation (server sends peer-joined to both sides)
      const joinMsg = await Promise.race([
        signaling.once('peer-joined'),
        signaling.once('error').then((m) => { throw new Error(String(m.payload)) }),
      ])
      void joinMsg

      // Establish WebRTC as receiver
      const { pc, dc } = await createPeerConnection(signaling, roomId, 'receiver')
      pcRef.current = pc

      // Set up receiver and dc.onmessage IMMEDIATELY after DC opens, before any
      // subsequent awaits. If we wait (e.g. for getConnectionType), the sender may
      // already start streaming and messages arrive before the handler is registered,
      // causing them to be silently dropped.
      const receiver = new FileReceiver(dc)

      receiver.onProgress = (received, total, speed) => {
        setState((s) => ({
          ...s,
          phase: 'receiving',
          fileSize: total,
          progress: received / total,
          speedBps: speed,
        }))
      }

      receiver.onDone = ({ name, size }) => {
        setState((s) => ({ ...s, phase: 'done', fileName: name, fileSize: size, progress: 1 }))
      }

      receiver.onError = (err) => {
        setState((s) => ({ ...s, phase: 'error', error: err.message }))
      }

      // Intercept metadata message to show filename early
      const origListen = receiver.listen.bind(receiver)
      receiver.listen = () => {
        origListen()
        const origOnMessage = dc.onmessage
        dc.onmessage = (event) => {
          if (typeof event.data === 'string') {
            try {
              const msg = JSON.parse(event.data)
              if (msg.type === 'file-metadata') {
                setState((s) => ({
                  ...s,
                  fileName: msg.payload.name,
                  fileSize: msg.payload.size,
                }))
              }
            } catch { /* ignore */ }
          }
          origOnMessage?.call(dc, event)
        }
      }

      receiver.listen() // must be called before any await below

      const connType = await getConnectionType(pc)
      // Only switch to waiting-transfer if still in connecting phase; data may have
      // already arrived and advanced the phase to 'receiving'.
      setState((s) => ({
        ...s,
        connectionType: connType,
        phase: s.phase === 'connecting' ? 'waiting-transfer' : s.phase,
      }))
    } catch (err) {
      setState((s) => ({ ...s, phase: 'error', error: String(err) }))
      signaling.close()
    }
  }, [])

  const reset = useCallback(() => {
    pcRef.current?.close()
    signalingRef.current?.close()
    setState({ phase: 'idle', fileName: null, fileSize: null, progress: 0, speedBps: 0, connectionType: 'unknown', error: null })
  }, [])

  return { state, joinRoom, reset }
}
