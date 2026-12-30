/** PhishDrill 设计系统 v2 —— 浅色企业控制台主题
 * 旧主题 token（mint/sand/ink）整体映射到新色系：
 *   mint → 靛蓝（品牌主色）   sand → slate 深灰文字   ink → 白/浅灰表面
 * 这样既有页面里的工具类无需逐个改写即可完成换肤。
 * @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        mint: {
          50: '#eef2ff',
          100: '#4338ca',
          200: '#4f46e5',
          300: '#4f46e5',
          400: '#6366f1',
          500: '#4f46e5',
          600: '#4338ca',
          700: '#3730a3',
          800: '#312e81',
          900: '#1e1b4b',
        },
        sand: {
          50: '#0f172a',
          100: '#1e293b',
          200: '#475569',
          300: '#64748b',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
        },
        ink: {
          700: '#e2e8f0',
          800: '#f1f5f9',
          900: '#f8fafc',
          950: '#ffffff',
        },
        /* 状态色浅阶在浅色底上需要加深才能保持可读 */
        amber: { 100: '#78350f', 200: '#92400e', 300: '#b45309' },
        sky: { 100: '#0c4a6e', 200: '#075985', 300: '#0369a1' },
        red: { 200: '#991b1b', 300: '#b91c1c' },
        rose: { 200: '#9f1239', 300: '#be123c' },
      },
      fontFamily: {
        sans: "'Segoe UI','PingFang SC','Microsoft YaHei UI','Microsoft YaHei',system-ui,-apple-system,sans-serif",
        display: "'Segoe UI','PingFang SC','Microsoft YaHei UI','Microsoft YaHei',system-ui,-apple-system,sans-serif",
        mono: "Consolas,'Cascadia Mono','Courier New',monospace",
      },
      boxShadow: {
        'glow-sm': '0 1px 2px rgba(15,23,42,0.06)',
        glow: '0 10px 28px rgba(79,70,229,0.22)',
      },
    },
  },
  plugins: [],
};
