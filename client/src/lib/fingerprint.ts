/**
 * 简易设备指纹（Canvas + 屏幕 + 时区 + 语言）
 * 仅用于演练去重统计，不做跨站追踪。
 */
export async function collectFingerprint(): Promise<string> {
  const parts: string[] = [];
  try {
    parts.push(navigator.userAgent || '');
    parts.push(navigator.language || '');
    parts.push(String(screen.width) + 'x' + String(screen.height));
    parts.push(String(screen.colorDepth || ''));
    parts.push(Intl.DateTimeFormat().resolvedOptions().timeZone || '');
    parts.push(String(navigator.hardwareConcurrency || ''));
    parts.push(String((navigator as any).deviceMemory || ''));

    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 50;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial';
      ctx.fillStyle = '#0aa852';
      ctx.fillRect(0, 0, 200, 50);
      ctx.fillStyle = '#fff';
      ctx.fillText('PhishDrill-FP', 10, 15);
      parts.push(canvas.toDataURL().slice(-64));
    }
  } catch {
    parts.push('fp-fallback');
  }

  const raw = parts.join('|');
  if (crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  }
  // fallback hash
  let h = 0;
  for (let i = 0; i < raw.length; i++) h = (Math.imul(31, h) + raw.charCodeAt(i)) | 0;
  return `h${Math.abs(h).toString(16)}`;
}
