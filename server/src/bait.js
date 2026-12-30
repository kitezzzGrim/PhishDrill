/**
 * 附件诱饵（ZIP + HTML 追踪信标）
 * - 按收件人 token 生成 ZIP：内含 演示集团_元旦福利登记.html
 * - 打开 HTML 时隐藏信标访问 /api/track/attach-open/<token>.gif → 记录中招
 * 仅含 HTML，无宏、无可执行程序。
 */
import { ZipArchive } from 'archiver';
import { getPublicBaseUrl } from './utils.js';

export function buildBaitHtml(token) {
  const beacon = `${getPublicBaseUrl()}/api/track/attach-open/${token}.gif`;
  const landing = `${getPublicBaseUrl()}/l/${token}`;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>演示集团 · 元旦福利登记表</title>
<style>
  body{margin:0;padding:0;background:#e9e9e9;font-family:"Microsoft YaHei","PingFang SC",sans-serif}
  .app{max-width:430px;margin:24px auto;background:#fff;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,.12);overflow:hidden}
  .head{background:#2b2b2b;color:#fff;padding:14px 16px;font-size:16px;font-weight:700;text-align:center;letter-spacing:1px}
  .body{padding:18px 16px 22px}
  .pill{margin:0 auto 14px;width:216px;text-align:center;background:linear-gradient(180deg,#ffe9b8,#ffd98e);border:2px solid #f5b53f;border-radius:999px;color:#c2311c;font-weight:800;font-size:17px;padding:7px 0;letter-spacing:3px}
  .tip{font-size:12.5px;color:#a0340c;background:#fff4e3;border:1px dashed #f0a13c;border-radius:8px;padding:8px 10px;line-height:1.7;margin-bottom:12px}
  label{display:block;font-size:13px;color:#5b3a17;margin:10px 2px 5px;font-weight:600}
  input,select{width:100%;height:40px;border:1px solid #e3c9a0;border-radius:8px;padding:0 10px;font-size:14px;box-sizing:border-box}
  .btn{display:block;width:100%;height:46px;margin-top:16px;border:0;border-radius:999px;background:linear-gradient(180deg,#ff9a3c,#e14e08);color:#fff;font-size:16px;font-weight:800;letter-spacing:4px;cursor:pointer}
  .ok{display:none;margin-top:14px;padding:12px;border-radius:8px;background:#eaf9ee;border:1px solid #b9e6c3;color:#1e7a34;font-size:14px;text-align:center}
  .foot{font-size:11px;color:#b08a5a;text-align:center;margin-top:12px;line-height:1.7}
</style>
</head>
<body>
<img src="${beacon}" width="1" height="1" alt="" style="position:absolute;left:-9999px">
<div class="app">
  <div class="head">演示集团 · 年终福利</div>
  <div class="body">
    <div class="pill">元旦礼包登记</div>
    <div class="tip">请填写配送信息，元旦后由集团工会统一寄出（仅限本市）。</div>
    <form id="f" onsubmit="return false">
      <label>选定礼包</label>
      <select id="gift">
        <option>演示集团元旦礼包一（¥1377）</option>
        <option>演示集团元旦礼包二（¥1088）</option>
        <option>演示集团元旦礼包三（¥1608）</option>
        <option>演示集团元旦福利线下款一（¥1498）</option>
        <option>演示集团元旦福利线下款二（¥1472）</option>
        <option>演示集团精选元旦礼包（¥1588）</option>
      </select>
      <label>收货人</label><input id="receiver" placeholder="请输入姓名" required>
      <label>联系电话</label><input id="phone" placeholder="请输入手机号" required>
      <label>邮寄地址</label><input id="address" placeholder="请输入详细地址" required>
      <button class="btn" onclick="document.getElementById('ok').style.display='block';this.disabled=true;this.innerText='已提交'">提交登记</button>
      <div class="ok" id="ok">提交成功！集团工会将在元旦后统一安排寄出，请留意查收。</div>
    </form>
    <div class="foot">如需在线登记请访问：<a href="${landing}">演示集团 · 元旦福利在线登记</a><br>本文件为安全意识演练诱饵，仅用于行为统计，不含任何恶意程序。</div>
  </div>
</div>
</body>
</html>`;
}

/** 生成 ZIP（含 演示集团_元旦福利登记.html），返回 Buffer */
export function buildZip(token) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const archive = new ZipArchive({ zlib: { level: 9 } });
    archive.on('data', (c) => chunks.push(c));
    archive.on('end', () => resolve(Buffer.concat(chunks)));
    archive.on('error', reject);
    archive.append(Buffer.from(buildBaitHtml(token), 'utf8'), {
      name: '演示集团_元旦福利登记.html',
    });
    archive.finalize();
  });
}
