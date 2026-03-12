import { useCallback, useRef, useState } from 'react'
import { SignalingClient } from '../webrtc/SignalingClient'
import { createPeerConnection, getConnectionType, ConnectionType } from '../webrtc/PeerConnection'
import { FileSender } from '../webrtc/FileSender'

export type ConnectionStatus = 'connecting' | 'transferring' | 'done' | 'error'

export interface ConnectionItem {
  id: string
  status: ConnectionStatus
  progress: number       // 0–1, meaningful during 'transferring'
  speedBps: number
  connectionType: ConnectionType
  error?: string
  startedAt: number
  completedAt?: number
}

export type SenderPhase = 'idle' | 'creating-room' | 'waiting-peer' | 'done' | 'error'

export interface SenderState {
  phase: SenderPhase
  roomId: string | null
  receiversCount: number
  connections: ConnectionItem[]
  error: string | null
}

export function useFileSender() {
  const [state, setState] = useState<SenderState>({
    phase: 'idle',
    roomId: null,
    receiversCount: 0,
    connections: [],
    error: null,
  })

  const signalingRef = useRef<SignalingClient | null>(null)
  const stopRef = useRef<(() => void) | null>(null)
  const activeConnIdRef = useRef<string | null>(null)
  const activePcRef = useRef<RTCPeerConnection | null>(null)
  const cancelledIds = useRef<Set<string>>(new Set())

  const updateConn = useCallback((id: string, update: Partial<ConnectionItem>) => {
    setState((s) => ({
      ...s,
      connections: s.connections.map((c) => (c.id === id ? { ...c, ...update } : c)),
    }))
  }, [])

  const startTransfer = useCallback(
    async (file: File) => {
      cancelledIds.current.clear()
      setState({
        phase: 'creating-room',
        roomId: null,
        receiversCount: 0,
        connections: [],
        error: null,
      })

      const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
      const signaling = new SignalingClient(wsUrl)
      signalingRef.current = signaling

      let resolveStop!: () => void
      const stopPromise = new Promise<void>((resolve) => {
        resolveStop = resolve
        stopRef.current = resolve
      })

      try {
        await signaling.connect()

        signaling.send({ type: 'create-room' })
        const roomCreated = await signaling.once('room-created')
        const roomId = roomCreated.roomId!
        setState((s) => ({ ...s, phase: 'waiting-peer', roomId }))

        // Peer event queue
        let pendingPeers = 0
        let peerNotify: (() => void) | null = null

        signaling.on('peer-joined', (msg) => {
          setState((s) => ({ ...s, receiversCount: msg.receiversCount || 0 }))
          pendingPeers++
          if (peerNotify) {
            const fn = peerNotify
            peerNotify = null
            fn()
          }
        })

        signaling.on('receiver-left', (msg) => {
          setState((s) => ({ ...s, receiversCount: msg.receiversCount || 0 }))
        })

        const nextPeer = (): Promise<'peer' | 'stopped'> => {
          if (pendingPeers > 0) {
            pendingPeers--
            return Promise.resolve('peer')
          }
          return new Promise<'peer' | 'stopped'>((resolve) => {
            let settled = false
            const settle = (v: 'peer' | 'stopped') => {
              if (settled) return
              settled = true
              resolve(v)
            }
            peerNotify = () => {
              pendingPeers--
              settle('peer')
            }
            stopPromise.then(() => {
              peerNotify = null
              settle('stopped')
            })
          })
        }

        // Main loop: serve receivers sequentially, each tracked as a ConnectionItem
        while (true) {
          const signal = await nextPeer()
          if (signal === 'stopped') break

          const connId = `conn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
          activeConnIdRef.current = connId

          setState((s) => ({
            ...s,
            connections: [
              ...s.connections,
              {
                id: connId,
                status: 'connecting',
                progress: 0,
                speedBps: 0,
                connectionType: 'unknown',
                startedAt: Date.now(),
              },
            ],
          }))

          // — Connect —
          let pc: RTCPeerConnection
          let dc: RTCDataChannel
          try {
            const result = await createPeerConnection(signaling, roomId, 'sender')
            pc = result.pc
            dc = result.dc
          } catch (err) {
            if (!cancelledIds.current.has(connId)) {
              updateConn(connId, { status: 'error', error: String(err) })
            }
            activeConnIdRef.current = null
            activePcRef.current = null
            continue
          }

          // Check if user disconnected this item while we were connecting
          if (cancelledIds.current.has(connId)) {
            pc.close()
            activeConnIdRef.current = null
            activePcRef.current = null
            continue
          }

          activePcRef.current = pc
          const connType = await getConnectionType(pc)
          updateConn(connId, { status: 'transferring', connectionType: connType })

          // — Transfer —
          try {
            const sender = new FileSender(dc, file)
            sender.onProgress = (sent, total, speed) => {
              if (!cancelledIds.current.has(connId)) {
                updateConn(connId, { progress: sent / total, speedBps: speed })
              }
            }
            await sender.send()
          } catch (err) {
            if (!cancelledIds.current.has(connId)) {
              updateConn(connId, { status: 'error', error: String(err) })
            }
            pc.close()
            activeConnIdRef.current = null
            activePcRef.current = null
            continue
          }

          pc.close()
          activeConnIdRef.current = null
          activePcRef.current = null

          if (!cancelledIds.current.has(connId)) {
            updateConn(connId, {
              status: 'done',
              progress: 1,
              completedAt: Date.now(),
              connectionType: connType,
            })
          }
        }

        setState((s) => ({ ...s, phase: 'done' }))
      } catch (err) {
        setState((s) => ({ ...s, phase: 'error', error: String(err) }))
      } finally {
        stopRef.current = null
        signaling.close()
        activeConnIdRef.current = null
        activePcRef.current = null
      }
    },
    [updateConn]
  )

  const releaseRoom = useCallback(() => {
    const roomId = state.roomId
    if (roomId && signalingRef.current) {
      signalingRef.current.send({ type: 'release-room', roomId })
    }
    activePcRef.current?.close()
    stopRef.current?.()
    stopRef.current = null
  }, [state.roomId])

  const reset = useCallback(() => {
    stopRef.current?.()
    stopRef.current = null
    activePcRef.current?.close()
    signalingRef.current?.close()
    cancelledIds.current.clear()
    setState({
      phase: 'idle',
      roomId: null,
      receiversCount: 0,
      connections: [],
      error: null,
    })
  }, [])

  // Disconnect a specific connection by id.
  // If it's the active (connecting/transferring) connection, closes the PC so
  // the current await rejects and the loop continues to the next receiver.
  const disconnectOne = useCallback((connId: string) => {
    cancelledIds.current.add(connId)
    if (activeConnIdRef.current === connId) {
      activePcRef.current?.close()
      activePcRef.current = null
    }
    setState((s) => ({
      ...s,
      connections: s.connections.filter((c) => c.id !== connId),
    }))
  }, [])

  return { state, startTransfer, reset, releaseRoom, disconnectOne }
}
