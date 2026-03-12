import { SignalingClient } from './SignalingClient'

const ICE_SERVERS: RTCIceServer[] = [
  // Google STUN is frequently blocked in mainland China; prefer accessible alternatives.
  // These are public STUN servers with good reachability inside China.
  { urls: 'stun:stun.miwifi.com' },       // Xiaomi
  { urls: 'stun:stun.chat.bilibili.com' }, // Bilibili
  // Fallback international servers
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

// Close the PC after this many ms if the connection hasn't opened yet.
// This forces connectionState → 'closed', which rejects the waitFor* promises.
const CONNECT_TIMEOUT_MS = 20_000

export type ConnectionType = 'direct' | 'relay' | 'unknown'

export async function createPeerConnection(
  signaling: SignalingClient,
  roomId: string,
  role: 'sender' | 'receiver'
): Promise<{ pc: RTCPeerConnection; dc: RTCDataChannel }> {
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })

  // Forward ICE candidates via signaling
  pc.onicecandidate = (event) => {
    if (event.candidate) {
      signaling.send({
        type: 'ice-candidate',
        roomId,
        payload: event.candidate.toJSON(),
      })
    }
  }

  // Apply incoming ICE candidates
  signaling.on('ice-candidate', async (msg) => {
    if (msg.payload) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(msg.payload as RTCIceCandidateInit))
      } catch (e) {
        console.warn('[webrtc] failed to add ICE candidate', e)
      }
    }
  })

  // Timeout: close the PC if it hasn't connected within the limit.
  // Closing changes connectionState → 'closed', which rejects waitFor* promises below.
  const timeoutId = setTimeout(() => {
    if (pc.connectionState !== 'connected') {
      console.warn('[webrtc] connection timeout, closing peer connection')
      pc.close()
    }
  }, CONNECT_TIMEOUT_MS)

  let dc: RTCDataChannel
  try {
    if (role === 'sender') {
      dc = pc.createDataChannel('file-transfer', { ordered: true })

      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      signaling.send({ type: 'offer', roomId, payload: offer })

      const answerMsg = await signaling.once('answer')
      await pc.setRemoteDescription(new RTCSessionDescription(answerMsg.payload as RTCSessionDescriptionInit))

      await waitForDataChannelOpen(dc, pc)
    } else {
      // receiver
      const offerMsg = await signaling.once('offer')
      await pc.setRemoteDescription(new RTCSessionDescription(offerMsg.payload as RTCSessionDescriptionInit))

      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      signaling.send({ type: 'answer', roomId, payload: answer })

      dc = await waitForDataChannel(pc)
    }
  } finally {
    clearTimeout(timeoutId)
  }

  return { pc, dc }
}

export async function getConnectionType(pc: RTCPeerConnection): Promise<ConnectionType> {
  const stats = await pc.getStats()
  for (const report of stats.values()) {
    if (report.type === 'candidate-pair' && report.state === 'succeeded') {
      const localType = report.localCandidateType as string
      if (localType === 'relay') return 'relay'
      if (localType === 'host' || localType === 'srflx') return 'direct'
    }
  }
  return 'unknown'
}

function waitForDataChannelOpen(dc: RTCDataChannel, pc: RTCPeerConnection): Promise<void> {
  if (dc.readyState === 'open') return Promise.resolve()
  return new Promise((resolve, reject) => {
    dc.onopen = () => resolve()
    dc.onerror = (e) => reject(new Error('连接建立失败: ' + String(e)))
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState
      if (s === 'failed' || s === 'closed') {
        reject(new Error('P2P 连接失败，可能由于网络限制无法直连'))
      }
    }
  })
}

function waitForDataChannel(pc: RTCPeerConnection): Promise<RTCDataChannel> {
  return new Promise((resolve, reject) => {
    pc.ondatachannel = (event) => {
      const dc = event.channel
      dc.onopen = () => resolve(dc)
    }
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState
      if (s === 'failed' || s === 'closed') {
        reject(new Error('P2P 连接失败，可能由于网络限制无法直连'))
      }
    }
  })
}
