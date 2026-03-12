'use client'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { TransferProgress } from '@/components/TransferProgress'
import { NetworkHint } from '@/components/NetworkHint'
import { useFileReceiver } from '@/lib/hooks/useFileReceiver'
import { formatBytes } from '@/lib/utils'
import { Suspense } from 'react'

function ReceiveContent() {
  const searchParams = useSearchParams()
  const prefilledRoom = searchParams.get('room') ?? ''

  const { state, joinRoom, reset } = useFileReceiver()
  const [roomInput, setRoomInput] = useState(prefilledRoom.toUpperCase())
  const hasAutoJoined = useRef(false)

  // Auto-join if room code is in URL
  useEffect(() => {
    if (prefilledRoom && !hasAutoJoined.current) {
      hasAutoJoined.current = true
      joinRoom(prefilledRoom.toUpperCase())
    }
  }, [prefilledRoom, joinRoom])

  const handleJoin = () => {
    const code = roomInput.trim().toUpperCase()
    if (code.length === 6) joinRoom(code)
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <main className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-gray-400 hover:text-gray-600 transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
          </Link>
          <h1 className="text-xl font-bold text-gray-900">接收文件</h1>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
          {state.phase === 'idle' && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500">输入发送方提供的 6 位房间码</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value.toUpperCase().slice(0, 6))}
                  onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                  placeholder="A3K9PQ"
                  maxLength={6}
                  className="flex-1 px-4 py-2.5 border border-gray-200 rounded-xl text-center text-xl font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-300 uppercase"
                />
                <button
                  onClick={handleJoin}
                  disabled={roomInput.length !== 6}
                  className="px-5 py-2.5 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-200 disabled:text-gray-400 text-white rounded-xl text-sm font-medium transition-colors"
                >
                  连接
                </button>
              </div>
              <NetworkHint />
            </div>
          )}

          {state.phase === 'connecting' && (
            <StatusCard icon="spinner" title="正在连接..." subtitle={`房间: ${roomInput}`} />
          )}

          {state.phase === 'waiting-transfer' && (
            <div className="space-y-3">
              <StatusCard icon="waiting" title="已连接，等待发送方开始传输" />
              {state.fileName && (
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
                  <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <svg className="w-4 h-4 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                        d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{state.fileName}</p>
                    {state.fileSize && <p className="text-xs text-gray-400">{formatBytes(state.fileSize)}</p>}
                  </div>
                </div>
              )}
            </div>
          )}

          {state.phase === 'receiving' && (
            <div className="space-y-4">
              <StatusCard icon="transferring" title="接收中" subtitle={state.fileName ?? undefined} />
              <TransferProgress
                progress={state.progress}
                speedBps={state.speedBps}
                fileSize={state.fileSize}
                connectionType={state.connectionType}
              />
            </div>
          )}

          {state.phase === 'done' && (
            <div className="space-y-4">
              <StatusCard icon="done" title="下载完成" subtitle={state.fileName ?? undefined} />
              {state.fileSize && (
                <p className="text-xs text-gray-400 text-center">{formatBytes(state.fileSize)}</p>
              )}
              <button
                onClick={reset}
                className="w-full py-2.5 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium transition-colors"
              >
                接收另一个文件
              </button>
            </div>
          )}

          {state.phase === 'error' && (
            <div className="space-y-4">
              <StatusCard icon="error" title="连接失败" subtitle={state.error ?? undefined} />
              <p className="text-xs text-gray-400">请确认发送方页面仍处于开启状态，然后重试。</p>
              <NetworkHint />
              <button
                onClick={reset}
                className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-sm font-medium transition-colors"
              >
                重试
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

export default function ReceivePage() {
  return (
    <Suspense>
      <ReceiveContent />
    </Suspense>
  )
}

type IconType = 'spinner' | 'waiting' | 'transferring' | 'done' | 'error'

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
    transferring: (
      <svg className="w-6 h-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
          d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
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
