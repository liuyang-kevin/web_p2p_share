const { createServer } = require('http')
const { parse } = require('url')
const next = require('next')
const { WebSocketServer } = require('ws')

const dev = process.env.NODE_ENV !== 'production'
const hostname = process.env.HOSTNAME ?? 'localhost'
const port = parseInt(process.env.PORT ?? '3000', 10)

// ---------------------------------------------------------------------------
// Signaling server (inlined as plain JS — server.js cannot require .ts files)
// ---------------------------------------------------------------------------

const ROOM_TTL_MS = 30 * 60 * 1000
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateRoomCode() {
  let code = ''
  for (let i = 0; i < 6; i++) code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)]
  return code
}

class RoomManager {
  constructor() {
    this.rooms = new Map()    // roomId -> room
    this.wsToRoom = new Map() // ws -> roomId
  }

  createRoom(senderWs) {
    let roomId
    do { roomId = generateRoomCode() } while (this.rooms.has(roomId))
    const cleanupTimer = setTimeout(() => this._deleteRoom(roomId), ROOM_TTL_MS)
    this.rooms.set(roomId, {
      id: roomId,
      sender: senderWs,
      receivers: [],  // 支持多个接收端
      state: 'waiting',
      createdAt: Date.now(),
      cleanupTimer
    })
    this.wsToRoom.set(senderWs, roomId)
    return roomId
  }

  joinRoom(roomId, receiverWs) {
    const room = this.rooms.get(roomId)
    if (!room) return null

    // 允许多个接收端加入
    room.receivers.push(receiverWs)
    if (room.state === 'waiting') room.state = 'connected'
    this.wsToRoom.set(receiverWs, roomId)
    return room
  }

  relay(fromWs, message) {
    const roomId = this.wsToRoom.get(fromWs)
    if (!roomId) return
    const room = this.rooms.get(roomId)
    if (!room) return

    // 如果是发送端发送消息，广播给所有接收端
    if (fromWs === room.sender) {
      room.receivers.forEach(receiver => {
        if (receiver.readyState === receiver.OPEN) {
          receiver.send(JSON.stringify(message))
        }
      })
    } else {
      // 如果是接收端发送消息，只发给发送端
      if (room.sender && room.sender.readyState === room.sender.OPEN) {
        room.sender.send(JSON.stringify(message))
      }
    }
  }

  handleDisconnect(ws) {
    const roomId = this.wsToRoom.get(ws)
    if (!roomId) return
    const room = this.rooms.get(roomId)
    if (!room) return

    // 如果是发送端断开，通知所有接收端并删除房间
    if (ws === room.sender) {
      room.receivers.forEach(receiver => {
        if (receiver.readyState === receiver.OPEN) {
          receiver.send(JSON.stringify({ type: 'error', payload: 'sender-disconnected' }))
        }
      })
      this._deleteRoom(roomId)
    } else {
      // 如果是接收端断开，从列表中移除
      room.receivers = room.receivers.filter(r => r !== ws)
      this.wsToRoom.delete(ws)

      // 通知发送端有接收端离开
      if (room.sender && room.sender.readyState === room.sender.OPEN) {
        room.sender.send(JSON.stringify({
          type: 'receiver-left',
          receiversCount: room.receivers.length
        }))
      }
    }
  }

  releaseRoom(roomId) {
    const room = this.rooms.get(roomId)
    if (!room) return false

    // 通知所有接收端房间已释放
    room.receivers.forEach(receiver => {
      if (receiver.readyState === receiver.OPEN) {
        receiver.send(JSON.stringify({ type: 'room-released' }))
      }
    })

    this._deleteRoom(roomId)
    return true
  }

  getRoomStatus(roomId) {
    const room = this.rooms.get(roomId)
    if (!room) return null

    return {
      id: roomId,
      state: room.state,
      receiversCount: room.receivers.length,
      createdAt: room.createdAt
    }
  }

  _deleteRoom(roomId) {
    const room = this.rooms.get(roomId)
    if (!room) return
    clearTimeout(room.cleanupTimer)
    this.wsToRoom.delete(room.sender)
    room.receivers.forEach(r => this.wsToRoom.delete(r))
    this.rooms.delete(roomId)
  }
}

function attachSignaling(wss) {
  const rm = new RoomManager()

  wss.on('connection', (ws, req) => {
    const ip = req.socket.remoteAddress ?? 'unknown'
    console.log(`[signaling] connected ${ip}`)

    ws.on('message', (data) => {
      let msg
      try { msg = JSON.parse(data.toString()) } catch {
        ws.send(JSON.stringify({ type: 'error', payload: 'invalid-json' }))
        return
      }

      switch (msg.type) {
        case 'create-room': {
          const roomId = rm.createRoom(ws)
          ws.send(JSON.stringify({ type: 'room-created', roomId }))
          break
        }
        case 'join-room': {
          if (!msg.roomId) { ws.send(JSON.stringify({ type: 'error', payload: 'missing-room-id' })); return }
          const room = rm.joinRoom(msg.roomId, ws)
          if (!room) { ws.send(JSON.stringify({ type: 'error', payload: 'room-not-found' })); return }
          ws.send(JSON.stringify({ type: 'peer-joined', roomId: msg.roomId, receiversCount: room.receivers.length }))
          room.sender.send(JSON.stringify({ type: 'peer-joined', roomId: msg.roomId, receiversCount: room.receivers.length }))
          break
        }
        case 'release-room': {
          if (!msg.roomId) { ws.send(JSON.stringify({ type: 'error', payload: 'missing-room-id' })); return }
          const released = rm.releaseRoom(msg.roomId)
          if (released) {
            ws.send(JSON.stringify({ type: 'room-released', roomId: msg.roomId }))
          } else {
            ws.send(JSON.stringify({ type: 'error', payload: 'room-not-found' }))
          }
          break
        }
        case 'room-status': {
          if (!msg.roomId) { ws.send(JSON.stringify({ type: 'error', payload: 'missing-room-id' })); return }
          const status = rm.getRoomStatus(msg.roomId)
          if (status) {
            ws.send(JSON.stringify({ type: 'room-status', ...status }))
          } else {
            ws.send(JSON.stringify({ type: 'error', payload: 'room-not-found' }))
          }
          break
        }
        case 'offer':
        case 'answer':
        case 'ice-candidate':
        case 'transfer-complete':
          rm.relay(ws, msg)
          break
        default:
          ws.send(JSON.stringify({ type: 'error', payload: 'unknown-message-type' }))
      }
    })

    ws.on('close', () => { console.log(`[signaling] disconnected ${ip}`); rm.handleDisconnect(ws) })
    ws.on('error', (err) => { console.error(`[signaling] error ${ip}:`, err.message); rm.handleDisconnect(ws) })
  })
}

// ---------------------------------------------------------------------------
// Next.js + HTTP server
// ---------------------------------------------------------------------------

const app = next({ dev, hostname, port })
const handle = app.getRequestHandler()

app.prepare().then(() => {
  const httpServer = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true)
      await handle(req, res, parsedUrl)
    } catch (err) {
      console.error('Error handling', req.url, err)
      res.statusCode = 500
      res.end('internal server error')
    }
  })

  const wss = new WebSocketServer({ server: httpServer, path: '/ws' })
  attachSignaling(wss)

  httpServer.listen(port, hostname, () => {
    console.log(`> Ready on http://${hostname}:${port}`)
  })
})
