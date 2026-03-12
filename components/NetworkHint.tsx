'use client'
import { useState } from 'react'

const SCENARIOS: { label: string; detail: string; level: 1 | 2 | 3 | 4 | 5 }[] = [
  {
    label: '同一局域网 / WiFi',
    detail: '直接 IP 连接，无需穿透',
    level: 5,
  },
  {
    label: '家庭宽带 ↔ 家庭宽带',
    detail: '普通 NAT，STUN 穿透成功率高',
    level: 4,
  },
  {
    label: '移动网络 ↔ 家庭宽带',
    detail: '运营商级 NAT，穿透成功率低',
    level: 2,
  },
  {
    label: '移动网络 ↔ 移动网络',
    detail: '双侧运营商 NAT，基本无法直连',
    level: 1,
  },
]

const LEVEL_CONFIG: Record<
  1 | 2 | 3 | 4 | 5,
  { label: string; bar: string; text: string }
> = {
  5: { label: '极高', bar: 'bg-green-500', text: 'text-green-600' },
  4: { label: '较高', bar: 'bg-green-400', text: 'text-green-600' },
  3: { label: '中等', bar: 'bg-yellow-400', text: 'text-yellow-600' },
  2: { label: '较低', bar: 'bg-orange-400', text: 'text-orange-600' },
  1: { label: '极低', bar: 'bg-red-400',    text: 'text-red-600'    },
}

export function NetworkHint() {
  const [open, setOpen] = useState(false)

  return (
    <div className="rounded-xl border border-gray-100 overflow-hidden text-xs">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-50 hover:bg-gray-100 transition-colors text-gray-500"
      >
        <span className="flex items-center gap-1.5">
          <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>P2P 连接成功率参考</span>
        </span>
        <svg
          className={`w-3.5 h-3.5 transition-transform flex-shrink-0 ${open ? 'rotate-180' : ''}`}
          fill="none" stroke="currentColor" viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="bg-gray-50 border-t border-gray-100 px-3 pb-3 space-y-3">
          <p className="text-gray-400 pt-2.5 leading-relaxed">
            本应用使用 <strong className="text-gray-600 font-medium">WebRTC 点对点直连</strong>，
            文件数据不经过服务器。能否建立连接取决于双方的网络环境：
          </p>

          <div className="divide-y divide-gray-100 rounded-lg border border-gray-100 overflow-hidden">
            {SCENARIOS.map((s) => {
              const cfg = LEVEL_CONFIG[s.level]
              return (
                <div key={s.label} className="flex items-center gap-3 px-3 py-2 bg-white">
                  <div className="flex-1 min-w-0">
                    <p className="text-gray-700 font-medium">{s.label}</p>
                    <p className="text-gray-400">{s.detail}</p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <div className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <div
                          key={i}
                          className={`w-1.5 h-3.5 rounded-sm ${
                            i <= s.level ? cfg.bar : 'bg-gray-200'
                          }`}
                        />
                      ))}
                    </div>
                    <span className={`w-6 text-right font-medium ${cfg.text}`}>
                      {cfg.label}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="text-gray-400 leading-relaxed space-y-1.5">
            <p>
              <strong className="text-gray-600 font-medium">为什么移动网络成功率低？</strong>
              移动运营商（4G/5G）普遍使用运营商级 NAT（对称型 NAT），
              对每个外部目标分配不同的端口，导致 STUN 打洞无法建立直连。
            </p>
            <p>
              <strong className="text-gray-600 font-medium">提高成功率的建议：</strong>
              尽量让双方都连接 WiFi；或将手机热点共享给另一方，使双方处于同一局域网。
            </p>
            <p className="text-gray-300">
              本服务不提供流量中转（TURN 中继），如需跨运营商传输请改用其他工具。
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
