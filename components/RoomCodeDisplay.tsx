'use client'
import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'

interface Props {
  roomId: string
}

export function RoomCodeDisplay({ roomId }: Props) {
  const [copied, setCopied] = useState(false)

  const shareUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/receive?room=${roomId}`
    : ''

  const copy = async () => {
    await navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="w-full space-y-3">
      <div className="flex items-center justify-center gap-3">
        {roomId.split('').map((char, i) => (
          <span
            key={i}
            className="w-10 h-12 flex items-center justify-center bg-gray-100 rounded-lg text-2xl font-mono font-bold text-gray-800 border border-gray-200"
          >
            {char}
          </span>
        ))}
      </div>

      {shareUrl && (
        <div className="flex flex-col items-center gap-1 py-2">
          <div className="p-3 bg-white rounded-xl border border-gray-200 shadow-sm">
            <QRCodeSVG value={shareUrl} size={160} />
          </div>
          <p className="text-xs text-gray-400">扫码快速打开接收页面</p>
        </div>
      )}

      <p className="text-xs text-center text-gray-500">将此房间码告知对方，或直接分享链接</p>
      <button
        onClick={copy}
        className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm text-gray-700 transition-colors"
      >
        {copied ? (
          <>
            <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            已复制链接
          </>
        ) : (
          <>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            复制分享链接
          </>
        )}
      </button>
    </div>
  )
}
