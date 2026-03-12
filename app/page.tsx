import Link from 'next/link'

export default function Home() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <main className="w-full max-w-md space-y-6 text-center">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-gray-900">P2P 文件传输</h1>
          <p className="text-gray-500 text-sm">
            文件直接在浏览器之间传输，不经过服务器存储。<br />
            发送方离线后，文件即不可下载。
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Link
            href="/send"
            className="flex flex-col items-center gap-3 p-6 bg-white rounded-2xl border border-gray-200 shadow-sm hover:shadow-md hover:border-blue-300 transition-all"
          >
            <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
              <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
              </svg>
            </div>
            <div>
              <p className="font-semibold text-gray-800">发送文件</p>
              <p className="text-xs text-gray-400 mt-0.5">生成房间码分享</p>
            </div>
          </Link>

          <Link
            href="/receive"
            className="flex flex-col items-center gap-3 p-6 bg-white rounded-2xl border border-gray-200 shadow-sm hover:shadow-md hover:border-green-300 transition-all"
          >
            <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center">
              <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
            </div>
            <div>
              <p className="font-semibold text-gray-800">接收文件</p>
              <p className="text-xs text-gray-400 mt-0.5">输入房间码下载</p>
            </div>
          </Link>
        </div>

        <div className="space-y-2 text-xs text-gray-400">
          <p>基于 WebRTC DataChannel · 端到端加密 · 零服务器存储</p>
          <p>
            开源项目 ·{' '}
            <a
              href="https://github.com/liuyang-kevin/web_p2p_share"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:text-blue-500 underline"
            >
              GitHub
            </a>
          </p>
        </div>

        <div className="mt-4 p-4 bg-white/60 rounded-xl border border-gray-100 text-left text-xs text-gray-500 space-y-1.5">
          <p className="font-medium text-gray-600">关于本项目</p>
          <p>
            一个基于 WebRTC 的浏览器端 P2P 文件传输工具。文件在设备之间直接传输，
            服务器仅用于信令协商，不存储任何文件数据。支持多接收方同时下载、
            房间码 / QR 码分享、实时传输进度显示。
          </p>
        </div>
      </main>
    </div>
  )
}
