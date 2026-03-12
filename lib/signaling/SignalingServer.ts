import { WebSocketServer, WebSocket } from 'ws'
import { IncomingMessage } from 'http'
import { RoomManager } from './RoomManager'
import { SignalingMessage } from './types'

export function createSignalingServer(wss: WebSocketServer): void {
  const roomManager = new RoomManager()

  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const ip = req.socket.remoteAddress ?? 'unknown'
    console.log(`[signaling] client connected from ${ip}`)

    ws.on('message', (data) => {
      let msg: SignalingMessage
      try {
        msg = JSON.parse(data.toString())
      } catch {
        ws.send(JSON.stringify({ type: 'error', payload: 'invalid-json' }))
        return
      }

      handleMessage(ws, msg, roomManager)
    })

    ws.on('close', () => {
      console.log(`[signaling] client disconnected from ${ip}`)
      roomManager.handleDisconnect(ws)
    })

    ws.on('error', (err) => {
      console.error(`[signaling] ws error from ${ip}:`, err.message)
      roomManager.handleDisconnect(ws)
    })
  })
}

function handleMessage(ws: WebSocket, msg: SignalingMessage, rm: RoomManager): void {
  switch (msg.type) {
    case 'create-room': {
      const roomId = rm.createRoom(ws)
      ws.send(JSON.stringify({ type: 'room-created', roomId }))
      break
    }

    case 'join-room': {
      const roomId = msg.roomId
      if (!roomId) {
        ws.send(JSON.stringify({ type: 'error', payload: 'missing-room-id' }))
        return
      }
      const room = rm.joinRoom(roomId, ws)
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', payload: 'room-not-found' }))
        return
      }
      // Notify both peers
      ws.send(JSON.stringify({ type: 'peer-joined', roomId }))
      room.sender.send(JSON.stringify({ type: 'peer-joined', roomId }))
      break
    }

    // These are forwarded as-is between peers
    case 'offer':
    case 'answer':
    case 'ice-candidate':
    case 'transfer-complete':
      rm.relay(ws, msg)
      break

    default:
      ws.send(JSON.stringify({ type: 'error', payload: 'unknown-message-type' }))
  }
}
