import { WebSocket } from 'ws'
import { SignalingMessage, RoomState } from './types'

interface Room {
  id: string
  sender: WebSocket
  receiver?: WebSocket
  state: RoomState
  createdAt: number
  cleanupTimer: ReturnType<typeof setTimeout>
}

const ROOM_TTL_MS = 30 * 60 * 1000 // 30 minutes

function generateRoomCode(): string {
  // Exclude easily confused chars: 0, O, I, 1
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

export class RoomManager {
  private rooms = new Map<string, Room>()
  // reverse map: ws -> roomId
  private wsToRoom = new Map<WebSocket, string>()

  createRoom(senderWs: WebSocket): string {
    let roomId: string
    do {
      roomId = generateRoomCode()
    } while (this.rooms.has(roomId))

    const cleanupTimer = setTimeout(() => this.deleteRoom(roomId), ROOM_TTL_MS)

    this.rooms.set(roomId, {
      id: roomId,
      sender: senderWs,
      state: 'waiting',
      createdAt: Date.now(),
      cleanupTimer,
    })
    this.wsToRoom.set(senderWs, roomId)
    return roomId
  }

  joinRoom(roomId: string, receiverWs: WebSocket): Room | null {
    const room = this.rooms.get(roomId)
    if (!room || room.receiver || room.state !== 'waiting') return null
    room.receiver = receiverWs
    room.state = 'connected'
    this.wsToRoom.set(receiverWs, roomId)
    return room
  }

  /** Forward a message from one peer to the other in the same room */
  relay(fromWs: WebSocket, message: SignalingMessage): void {
    const roomId = this.wsToRoom.get(fromWs)
    if (!roomId) return
    const room = this.rooms.get(roomId)
    if (!room) return
    const target = fromWs === room.sender ? room.receiver : room.sender
    if (target && target.readyState === target.OPEN) {
      target.send(JSON.stringify(message))
    }
  }

  getRoomByWs(ws: WebSocket): Room | undefined {
    const roomId = this.wsToRoom.get(ws)
    return roomId ? this.rooms.get(roomId) : undefined
  }

  handleDisconnect(ws: WebSocket): void {
    const roomId = this.wsToRoom.get(ws)
    if (!roomId) return
    const room = this.rooms.get(roomId)
    if (!room) return

    // Notify the other peer
    const other = ws === room.sender ? room.receiver : room.sender
    if (other && other.readyState === other.OPEN) {
      other.send(JSON.stringify({ type: 'error', payload: 'peer-disconnected' }))
    }

    this.deleteRoom(roomId)
  }

  private deleteRoom(roomId: string): void {
    const room = this.rooms.get(roomId)
    if (!room) return
    clearTimeout(room.cleanupTimer)
    this.wsToRoom.delete(room.sender)
    if (room.receiver) this.wsToRoom.delete(room.receiver)
    this.rooms.delete(roomId)
  }
}
