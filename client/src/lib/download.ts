/** 可靠触发浏览器文件下载（需挂到 DOM，并延迟 revoke） */

export function safeDownloadFilename(name: string, ext: string) {
  const base = String(name || '演练分析报告')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const e = ext.startsWith('.') ? ext : `.${ext}`;
  return `${base || '演练分析报告'}${e}`;
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  // 部分浏览器需稍后再释放，否则下载会被取消
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 2000);
}

export async function fetchBlobDownload(
  url: string,
  filename: string,
  init?: RequestInit
): Promise<void> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `导出失败 (${res.status})`;
    try {
      const data = await res.clone().json();
      if (data?.message) message = data.message;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const type = (blob.type || '').toLowerCase();
  if (type.includes('application/json') || type.includes('text/json')) {
    const text = await blob.text();
    try {
      const data = JSON.parse(text);
      throw new Error(data.message || '导出失败');
    } catch (e: any) {
      if (e?.message && e.message !== '导出失败') throw e;
      throw new Error('导出失败：服务器返回了错误信息');
    }
  }
  triggerBlobDownload(blob, filename);
}
