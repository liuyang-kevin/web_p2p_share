'use client'
import { useCallback, useState } from 'react'
import Link from 'next/link'
import { FileDropzone } from '@/components/FileDropzone'
import { RoomCodeDisplay } from '@/components/RoomCodeDisplay'
import { NetworkHint } from '@/components/NetworkHint'
import { useFileSender, ConnectionItem, ConnectionStatus } from '@/lib/hooks/useFileSender'
import { formatBytes, formatSpeed } from '@/lib/utils'
import { ConnectionType } from '@/lib/webrtc/PeerConnection'

export default function SendPage() {
  const { state, startTransfer, reset, releaseRoom, disconnectOne } = useFileSender()
  const [selectedFile, setSelectedFile] = useState<File | null>(null)

  const handleFile = useCallback(
    (file: File) => {
      setSelectedFile(file)
      startTransfer(file)
    },
    [startTransfer]
  )

  const handleReset = () => {
    setSelectedFile(null)
    reset()
  }

  const doneCount = state.connections.filter((c) => c.status === 'done').length

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <main className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-gray-400 hover:text-gray-600 transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
          </Link>
          <h1 className="text-xl font-bold text-gray-900">发送文件</h1>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
          {/* ── Idle: file picker ── */}
          {state.phase === 'idle' && <FileDropzone onFile={handleFile} />}

          {/* ── Creating room spinner ── */}
          {state.phase === 'creating-room' && (
            <StatusCard icon="spinner" title="正在创建房间..." />
          )}

          {/* ── Active room: room code + connection list ── */}
          {state.phase === 'waiting-peer' && state.roomId && (
            <div className="space-y-4">
              <StatusCard
                icon="waiting"
                title={
                  doneCount > 0
                    ? `已完成 ${doneCount} 次传输，等待下一位`
                    : '等待接收方加入'
                }
                subtitle={
                  state.receiversCount
                    ? `当前 ${state.receiversCount} 个接收端在线`
                    : '将房间码或链接发给接收方'
                }
              />
              <RoomCodeDisplay roomId={state.roomId} />
              {selectedFile && <FileInfo name={selectedFile.name} size={selectedFile.size} />}
              {state.connections.length > 0 && (
                <ConnectionList connections={state.connections} onDisconnect={disconnectOne} />
              )}
              <button
                onClick={releaseRoom}
                className="w-full py-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-sm font-medium transition-colors"
              >
                关闭房间
              </button>
              <NetworkHint />
            </div>
          )}

          {/* ── Done: summary ── */}
          {state.phase === 'done' && (
            <div className="space-y-4">
              <StatusCard
                icon="done"
                title="房间已关闭"
                subtitle={doneCount > 0 ? `共完成 ${doneCount} 次传输` : '没有人下载过此文件'}
              />
              {state.connections.length > 0 && (
                <ConnectionList connections={state.connections} />
              )}
              <button
                onClick={handleReset}
                className="w-full py-2.5 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium transition-colors"
              >
                发送另一个文件
              </button>
            </div>
          )}

          {/* ── Error ── */}
          {state.phase === 'error' && (
            <div className="space-y-4">
              <StatusCard icon="error" title="传输失败" subtitle={state.error ?? undefined} />
              <button
                onClick={handleReset}
                className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-sm font-medium transition-colors"
              >
                重试
              </button>
            </div>
          )}
        </div>

        <p className="text-xs text-center text-gray-400">
          请保持此页面开启，关闭后对方将无法下载
        </p>
      </main>
    </div>
  )
}

// ─── Connection list ────────────────────────────────────────────────────────

function ConnectionList({
  connections,
  onDisconnect,
}: {
  connections: ConnectionItem[]
  onDisconnect?: (id: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">
        连接记录（{connections.length}）
      </p>
      <div className="rounded-xl border border-gray-100 overflow-hidden divide-y divide-gray-100">
        {connections.map((item, i) => (
          <ConnectionRow
            key={item.id}
            index={i}
            item={item}
            onDisconnect={onDisconnect ? () => onDisconnect(item.id) : undefined}
          />
        ))}
      </div>
    </div>
  )
}

function ConnectionRow({
  index,
  item,
  onDisconnect,
}: {
  index: number
  item: ConnectionItem
  onDisconnect?: () => void
}) {
  return (
    <div className="px-3 py-2.5 bg-gray-50 text-xs">
      <div className="flex items-center gap-2">
        <span className="text-gray-400 font-mono w-6 flex-shrink-0">#{index + 1}</span>
        <ConnectionStatusIcon status={item.status} />
        <div className="flex-1 min-w-0">
          <ConnectionRowContent item={item} />
        </div>
        {onDisconnect && (
          <button
            onClick={onDisconnect}
            className="text-gray-300 hover:text-gray-500 transition-colors flex-shrink-0 ml-1"
            title={item.status === 'transferring' || item.status === 'connecting' ? '断开连接' : '从列表移除'}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
      {item.status === 'transferring' && (
        <div className="mt-1.5 ml-8">
          <div className="w-full bg-gray-200 rounded-full h-1">
            <div
              className="bg-blue-500 h-1 rounded-full transition-all duration-300"
              style={{ width: `${Math.round(item.progress * 100)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

function ConnectionRowContent({ item }: { item: ConnectionItem }) {
  if (item.status === 'connecting') {
    return <span className="text-gray-500">正在建立 P2P 连接...</span>
  }
  if (item.status === 'transferring') {
    return (
      <div className="flex items-center justify-between gap-2">
        <span className="text-gray-700">
          传输中 {Math.round(item.progress * 100)}%
        </span>
        <span className="text-gray-400">{formatSpeed(item.speedBps)}</span>
      </div>
    )
  }
  if (item.status === 'done') {
    return (
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-gray-600">传输完成</span>
        {item.completedAt && (
          <span className="text-gray-400">
            {new Date(item.completedAt).toLocaleTimeString('zh-CN', { hour12: false })}
          </span>
        )}
        <ConnTypeTag type={item.connectionType} />
      </div>
    )
  }
  // error
  return (
    <span className="text-red-500 truncate block" title={item.error}>
      {item.error || '连接失败'}
    </span>
  )
}

function ConnectionStatusIcon({ status }: { status: ConnectionStatus }) {
  if (status === 'connecting') {
    return (
      <svg className="w-3.5 h-3.5 text-blue-400 animate-spin flex-shrink-0" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
    )
  }
  if (status === 'transferring') {
    return (
      <svg className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
      </svg>
    )
  }
  if (status === 'done') {
    return (
      <svg className="w-3.5 h-3.5 text-green-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
      </svg>
    )
  }
  return (
    <svg className="w-3.5 h-3.5 text-red-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  )
}

function ConnTypeTag({ type }: { type: ConnectionType }) {
  if (type === 'direct') {
    return <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-medium">P2P</span>
  }
  if (type === 'relay') {
    return <span className="px-1.5 py-0.5 rounded bg-yellow-100 text-yellow-700 font-medium">中继</span>
  }
  return null
}

// ─── File info ───────────────────────────────────────────────────────────────

function FileInfo({ name, size }: { name: string; size: number }) {
  return (
    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
      <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
        <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
        </svg>
      </div>
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate">{name}</p>
        <p className="text-xs text-gray-400">{formatBytes(size)}</p>
      </div>
    </div>
  )
}

// ─── Status card ─────────────────────────────────────────────────────────────

type IconType = 'spinner' | 'waiting' | 'done' | 'error'

function StatusCard({ icon, title, subtitle }: { icon: IconType; title: string; subtitle?: string }) {
  const icons: Record<IconType, React.ReactNode> = {
    spinner: (
      <svg className="w-6 h-6 text-blue-500 animate-spin" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
    ),
    waiting: (
      <svg className="w-6 h-6 text-yellow-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    done: (
      <svg className="w-6 h-6 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    error: (
      <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
      </svg>
    ),
  }

  return (
    <div className="flex items-center gap-3">
      {icons[icon]}
      <div>
        <p className="font-medium text-gray-800">{title}</p>
        {subtitle && <p className="text-xs text-gray-400 truncate max-w-xs">{subtitle}</p>}
      </div>
    </div>
  )
}
