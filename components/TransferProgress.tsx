'use client'
import { formatBytes, formatSpeed } from '@/lib/utils'
import { ConnectionType } from '@/lib/webrtc/PeerConnection'

interface Props {
  progress: number // 0–1
  speedBps: number
  fileSize: number | null
  connectionType: ConnectionType
}

export function TransferProgress({ progress, speedBps, fileSize, connectionType }: Props) {
  const pct = Math.round(progress * 100)
  const received = fileSize ? fileSize * progress : null

  return (
    <div className="w-full space-y-2">
      <div className="flex justify-between text-sm text-gray-600">
        <span>{pct}%</span>
        <span className="flex items-center gap-2">
          {speedBps > 0 && <span>{formatSpeed(speedBps)}</span>}
          {received !== null && fileSize && (
            <span className="text-gray-400">
              {formatBytes(received)} / {formatBytes(fileSize)}
            </span>
          )}
        </span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-2.5">
        <div
          className="bg-blue-500 h-2.5 rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      {connectionType !== 'unknown' && (
        <p className="text-xs text-gray-400">
          连接方式：{connectionType === 'relay' ? '中继 (TURN)' : '直连 (P2P)'}
        </p>
      )}
    </div>
  )
}
