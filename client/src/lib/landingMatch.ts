/** 根据邮件模板自动匹配落地页 */

type LandingLike = { id: string; name: string; description?: string };
type TemplateLike = { id?: string; name?: string; category?: string; subject?: string; tags?: string[] | string };

const RULES: { email: RegExp; landing: RegExp }[] = [
  { email: /microsoft|m365|365|outlook|sharepoint|onedrive|azure|微软/i, landing: /Microsoft\s*365|M365|微软|Outlook|SharePoint/i },
  { email: /企业微信|企微|wecom|wxwork|wechat\s*work/i, landing: /企业微信|企微/i },
  { email: /vpn|sso|零信任|堡垒|远程/i, landing: /VPN|SSO|零信任/i },
  { email: /\boa\b|办公自动化|审批|门户|水蜜桃|演示/i, landing: /\bOA\b|办公|门户|水蜜桃|演示/i },
  { email: /薪资|工资|人事|hr\b|社保|个税/i, landing: /薪资|工资|HR|人事/i },
  { email: /快递|丰巢|包裹|驿站|物流/i, landing: /快递|丰巢|包裹|物流/i },
  { email: /电子签|签署|合同|法务/i, landing: /电子签|签署|合同/i },
  { email: /erp|付款|应付|财务系统/i, landing: /ERP|财务|付款/i },
  { email: /webmail|邮箱登录|邮件系统/i, landing: /Webmail|邮箱|邮件登录/i },
  { email: /密码重置|改密|账号锁定|it\b|helpdesk/i, landing: /密码|IT|重置|改密/i },
  { email: /github|代码仓库|gitlab/i, landing: /密码|IT|登录|验证/i },
];

function haystack(t: TemplateLike) {
  const tags = Array.isArray(t.tags) ? t.tags.join(' ') : String(t.tags || '');
  return `${t.name || ''} ${t.category || ''} ${t.subject || ''} ${tags}`;
}

export function matchLandingForTemplate(
  template: TemplateLike | null | undefined,
  landings: LandingLike[]
): LandingLike | null {
  if (!template || !landings?.length) return null;
  const hay = haystack(template);

  const hayTokens = hay
    .split(/[\s/｜|·,，、\-_/]+/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 2);
  const affinityOf = (l: LandingLike) => {
    const ln = `${l.name} ${l.description || ''}`;
    let v = 0;
    for (const t of hayTokens) {
      if (ln.includes(t)) v += t.length >= 4 ? 2 : 1;
    }
    return v;
  };
  let ruleBest: LandingLike | null = null;
  let ruleBestScore = -1;
  for (const rule of RULES) {
    if (!rule.email.test(hay)) continue;
    for (const l of landings) {
      if (!rule.landing.test(`${l.name} ${l.description || ''}`)) continue;
      const sc = affinityOf(l);
      if (sc > ruleBestScore) {
        ruleBestScore = sc;
        ruleBest = l;
      }
    }
  }
  if (ruleBest) return ruleBest;

  // 名称关键字相交
  const tokens = hay
    .split(/[\s/｜|·,，、\-_/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  let best: LandingLike | null = null;
  let bestScore = 0;
  for (const l of landings) {
    const ln = `${l.name} ${l.description || ''}`;
    let score = 0;
    for (const t of tokens) {
      if (ln.includes(t)) score += t.length >= 4 ? 2 : 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = l;
    }
  }
  return bestScore >= 2 ? best : null;
}
