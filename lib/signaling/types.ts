export type SignalingMessageType =
  | 'create-room'
  | 'room-created'
  | 'join-room'
  | 'peer-joined'
  | 'receiver-left'
  | 'release-room'
  | 'room-released'
  | 'room-status'
  | 'sender-disconnected'
  | 'offer'
  | 'answer'
  | 'ice-candidate'
  | 'transfer-complete'
  | 'error'

export interface SignalingMessage {
  type: SignalingMessageType
  roomId?: string
  payload?: unknown
  receiversCount?: number
  state?: string
  createdAt?: number
}

export interface FileMetadata {
  name: string
  size: number
  type: string
}

export type RoomState = 'waiting' | 'connected' | 'transferring' | 'done' | 'error'
