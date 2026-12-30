import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { isImportableFile, parseFlexibleCsv, parseImportFile, summarizeCsvParse } from '../lib/csvImport';
import { matchLandingForTemplate } from '../lib/landingMatch';
import { EmailTemplatePreviewModal } from '../components/EmailTemplatePreview';
import { useAuth } from '../store/auth';

/** datetime-local 值：YYYY-MM-DDTHH:mm */
function toLocalInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatScheduleRange(start: string, end: string) {
  if (!start && !end) return '';
  const fmt = (v: string) => v.replace('T', ' ');
  if (start && end) return `${fmt(start)} ~ ${fmt(end)}`;
  return fmt(start || end);
}

function parseScheduleRange(raw: string | null | undefined): { start: string; end: string } | null {
  if (!raw) return null;
  const m = String(raw).match(
    /(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2})(?:.*?)(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2})/
  );
  if (!m) return null;
  return { start: m[1].replace(' ', 'T'), end: m[2].replace(' ', 'T') };
}

function defaultScheduleWindow() {
  const start = new Date();
  start.setHours(9, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 4);
  end.setHours(18, 0, 0, 0);
  return { start: toLocalInputValue(start), end: toLocalInputValue(end) };
}

const MAIL_PROVIDERS = [
  {
    id: '163',
    label: '网易 163',
    host: 'smtp.163.com',
    port: 465,
    encryption: 'SSL',
    hint: '需开启 SMTP，并使用「客户端授权码」而非登录密码',
    forceFromMatch: true,
  },
  {
    id: '126',
    label: '网易 126',
    host: 'smtp.126.com',
    port: 465,
    encryption: 'SSL',
    hint: '使用客户端授权码',
    forceFromMatch: true,
  },
  {
    id: 'qq',
    label: 'QQ 邮箱',
    host: 'smtp.qq.com',
    port: 465,
    encryption: 'SSL',
    hint: '使用 QQ 邮箱授权码',
    forceFromMatch: true,
  },
  {
    id: 'aliyun',
    label: '阿里企业邮',
    host: 'smtp.qiye.aliyun.com',
    port: 465,
    encryption: 'SSL',
    hint: '企业邮箱账号与密码（或授权码）',
    forceFromMatch: false,
  },
  {
    id: 'exmail',
    label: '腾讯企业邮',
    host: 'smtp.exmail.qq.com',
    port: 465,
    encryption: 'SSL',
    hint: '企业邮账号密码',
    forceFromMatch: false,
  },
  {
    id: 'custom',
    label: '自定义 SMTP',
    host: '',
    port: 465,
    encryption: 'SSL',
    hint: '自行填写主机与端口',
    forceFromMatch: false,
  },
] as const;

type MailMode = 'simulate' | 'existing' | 'new';

export default function CampaignCreate() {
  const navigate = useNavigate();
  const { id: routeEditId } = useParams<{ id?: string }>();
  const [step, setStep] = useState(1);
  const [bootLoading, setBootLoading] = useState(!!routeEditId);
  const [templates, setTemplates] = useState<any[]>([]);
  const [landings, setLandings] = useState<any[]>([]);
  const [landingCatalog, setLandingCatalog] = useState<any[]>([]);
  const [landingHint, setLandingHint] = useState('');
  const [csvHint, setCsvHint] = useState('');
  const [draftId, setDraftId] = useState<string | null>(routeEditId || null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [depts, setDepts] = useState<string[]>([]);
  const [smtpList, setSmtpList] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [mailHint, setMailHint] = useState('');
  const [mailBusy, setMailBusy] = useState(false);
  const [mailMode, setMailMode] = useState<MailMode>('simulate');
  const [providerId, setProviderId] = useState<(typeof MAIL_PROVIDERS)[number]['id']>('163');
  const [mailForm, setMailForm] = useState({
    name: '网易163投递通道',
    host: 'smtp.163.com',
    port: 465,
    encryption: 'SSL',
    username: '',
    password: '',
    sender_name: '系统通知',
    sender_email: '',
    reply_to: '',
    rate_limit: 30,
  });
  const initialWindow = defaultScheduleWindow();
  const [scheduleStart, setScheduleStart] = useState(initialWindow.start);
  const [scheduleEnd, setScheduleEnd] = useState(initialWindow.end);
  const [form, setForm] = useState({
    name: '',
    description: '',
    plan_goals: '',
    plan_scope: '',
    plan_schedule: formatScheduleRange(initialWindow.start, initialWindow.end),
    auth_ref: '',
    auth_approver: '',
    auth_date: new Date().toISOString().slice(0, 10),
    legal_confirmed: false,
    carrier_type: 'link',
    template_id: '',
    landing_page_id: '',
    smtp_config_id: '',
    sender_name: 'IT服务台',
    sender_email: 'it-support@corp-mail.local',
    reply_to: 'monitor@security.local',
    subject: '',
    body_html: '',
    send_type: 'immediate',
    send_time: '',
    batch_size: 50,
    batch_interval: 5,
    rate_limit: 30,
    cooldown_days: 30,
    loop_enabled: false,
    force_cooldown: false,
    target_filter: {
      departments: [] as string[],
      rank_levels: [] as string[],
      emails: [] as string[],
    },
  });
  const [preview, setPreview] = useState<any>(null);
  const [tplPreview, setTplPreview] = useState<any>(null);
  const [tplPreviewUrl, setTplPreviewUrl] = useState('');
  const authToken = useAuth((s) => s.token);

  // 预览时把「当前演练实际绑定的落地页」传给预览弹窗，邮件里的按钮可直接体验跳转
  async function openTplPreview(t: any) {
    setTplPreview(t);
    setTplPreviewUrl('');
    try {
      const matched = matchLandingForTemplate(t, landings);
      if (matched && authToken) {
        setTplPreviewUrl(`${window.location.origin}/api/landing-pages/${matched.id}/preview?t=${encodeURIComponent(authToken)}`);
      }
    } catch {
      /* 匹配失败则退回占位链接 */
    }
  }
  const [recommendHint, setRecommendHint] = useState('');
  const [audienceTab, setAudienceTab] = useState<'filter' | 'manual' | 'import'>('filter');
  const [emailText, setEmailText] = useState('');
  const [csvPaste, setCsvPaste] = useState('');
  const [audienceMsg, setAudienceMsg] = useState('');
  const [audienceBusy, setAudienceBusy] = useState(false);

  const usableSmtp = useMemo(
    () =>
      (smtpList || []).filter(
        (s) => s.status !== 'disabled' && !String(s.host || '').includes('example.local')
      ),
    [smtpList]
  );

  const selectedProvider = MAIL_PROVIDERS.find((p) => p.id === providerId) || MAIL_PROVIDERS[0];

  function updateSchedule(nextStart: string, nextEnd: string) {
    setScheduleStart(nextStart);
    setScheduleEnd(nextEnd);
    setForm((f) => ({ ...f, plan_schedule: formatScheduleRange(nextStart, nextEnd) }));
  }

  function applyProvider(id: (typeof MAIL_PROVIDERS)[number]['id']) {
    const p = MAIL_PROVIDERS.find((x) => x.id === id) || MAIL_PROVIDERS[0];
    setProviderId(id);
    setMailForm((f) => ({
      ...f,
      name: `${p.label}投递通道`,
      host: p.host || f.host,
      port: p.port,
      encryption: p.encryption,
    }));
  }

  function setMailDeliveryMode(mode: MailMode) {
    setMailMode(mode);
    setMailHint('');
    if (mode === 'simulate') {
      setForm((f) => ({ ...f, smtp_config_id: '' }));
      setMailHint('模拟发送不会进入真实收件箱，仅写入平台送达日志');
    }
  }

  /** 绑定真实通道时尽量关闭全局模拟开关（仅管理员可写系统设置，失败可忽略） */
  async function preferRealDelivery() {
    try {
      await api('/settings/system', {
        method: 'PUT',
        body: JSON.stringify({ simulate_send: 'false' }),
      });
    } catch {
      /* operator 可能无权限；mailer 已改为有 SMTP 即真实投递 */
    }
  }

  async function refreshSmtp() {
    const list = await api('/settings/smtp');
    setSmtpList(list);
    return list as any[];
  }

  async function saveInternetMailbox(andTest = false) {
    setMailBusy(true);
    setMailHint('');
    setError('');
    try {
      if (!mailForm.host || !mailForm.username || !mailForm.password) {
        throw new Error('请填写 SMTP 主机、邮箱账号与授权码/密码');
      }
      const senderEmail = mailForm.sender_email || mailForm.username;
      const payload = {
        ...mailForm,
        port: Number(mailForm.port) || 465,
        sender_email: senderEmail,
        reply_to: mailForm.reply_to || senderEmail,
      };
      const created = await api<{ id: string }>('/settings/smtp', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const list = await refreshSmtp();
      const id = created.id;
      setForm((f) => ({
        ...f,
        smtp_config_id: id,
        sender_email: selectedProvider.forceFromMatch ? senderEmail : f.sender_email,
        reply_to: mailForm.reply_to || senderEmail,
      }));
      setMailMode('existing');
      await preferRealDelivery();
      if (andTest) {
        await api(`/settings/smtp/${id}/test`, { method: 'POST', body: '{}' });
        setMailHint(
          `已保存并连通：${payload.name}（${list.find((x) => x.id === id)?.host || payload.host}）。将真实发信。`
        );
      } else {
        setMailHint(`已保存并选用：${payload.name}。将真实发信。`);
      }
      setMailForm((f) => ({ ...f, password: '' }));
    } catch (e: any) {
      setMailHint(e.message || '保存失败');
      setError(e.message || '互联网邮箱配置失败');
    } finally {
      setMailBusy(false);
    }
  }

  async function deleteSmtpChannel(id: string, name?: string) {
    if (!id) return;
    if (!window.confirm(`确认删除通道「${name || id}」？此操作不可恢复。`)) return;
    setMailBusy(true);
    setMailHint('');
    setError('');
    try {
      await api(`/settings/smtp/${id}/remove`, { method: 'POST', body: '{}' });
      if (form.smtp_config_id === id) {
        setForm((f) => ({ ...f, smtp_config_id: '' }));
      }
      await refreshSmtp();
      setMailHint(`已删除通道：${name || id}`);
    } catch (e: any) {
      const msg = e.message || '删除失败';
      setMailHint(msg);
      setError(msg);
    } finally {
      setMailBusy(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [t, l, catalog, d, s] = await Promise.all([
          api('/templates'),
          api('/landing-pages'),
          api('/landing-pages/catalog'),
          api('/persons/departments'),
          api('/settings/smtp'),
        ]);
        if (cancelled) return;
        setTemplates(Array.isArray(t) ? t : (t as any)?.list || []);
        setLandings(Array.isArray(l) ? l : (l as any)?.list || []);
        setLandingCatalog(Array.isArray(catalog) ? catalog : []);
        setDepts(Array.isArray(d) ? d : []);
        setSmtpList(Array.isArray(s) ? s : []);

        if (routeEditId) {
          const camp = await api<any>(`/campaigns/${routeEditId}`);
          if (cancelled) return;
          if (!['draft', 'paused', 'pending'].includes(camp.status)) {
            navigate(`/campaigns/${routeEditId}`, { replace: true });
            return;
          }
          const filter = camp.target_filter || {};
          const emails = Array.isArray(filter.emails) ? filter.emails.map(String) : [];
          const deptsSel = Array.isArray(filter.departments) ? filter.departments.map(String) : [];
          const ranks = Array.isArray(filter.rank_levels) ? filter.rank_levels.map(String) : [];
          const parsedSched = parseScheduleRange(camp.plan_schedule);
          if (parsedSched) {
            setScheduleStart(parsedSched.start);
            setScheduleEnd(parsedSched.end);
          }
          setForm((f) => ({
            ...f,
            name: camp.name || '',
            description: camp.description || '',
            plan_goals: camp.plan_goals || '',
            plan_scope: camp.plan_scope || '',
            plan_schedule: camp.plan_schedule || f.plan_schedule,
            auth_ref: camp.auth_ref || '',
            auth_approver: camp.auth_approver || '',
            auth_date: camp.auth_date || f.auth_date,
            legal_confirmed: !!camp.legal_confirmed,
            carrier_type: camp.carrier_type || 'link',
            template_id: camp.template_id || '',
            landing_page_id: camp.landing_page_id || '',
            smtp_config_id: camp.smtp_config_id || '',
            sender_name: camp.sender_name || f.sender_name,
            sender_email: camp.sender_email || f.sender_email,
            reply_to: camp.reply_to || f.reply_to,
            subject: camp.subject || '',
            body_html: camp.body_html || '',
            send_type: camp.send_type === 'scheduled' ? 'scheduled' : 'immediate',
            send_time: camp.send_time || '',
            batch_size: camp.batch_size ?? 50,
            batch_interval: camp.batch_interval ?? 5,
            rate_limit: camp.rate_limit ?? 30,
            cooldown_days: camp.cooldown_days ?? 30,
            loop_enabled: !!camp.loop_enabled,
            force_cooldown: false,
            target_filter: {
              departments: deptsSel,
              rank_levels: ranks,
              emails,
            },
          }));
          setDraftId(routeEditId);
          if (camp.smtp_config_id) setMailMode('existing');
          else setMailMode('simulate');
          if (emails.length) {
            setEmailText(emails.join('\n'));
            setAudienceTab('manual');
            setAudienceMsg(`已恢复草稿受众邮箱 ${emails.length} 个`);
          } else if (deptsSel.length || ranks.length) {
            setAudienceTab('filter');
            setAudienceMsg('已恢复草稿部门/职级筛选');
          }
          if (camp.landing_page_id) {
            const lp = (l as any[]).find((x) => x.id === camp.landing_page_id);
            if (lp) setLandingHint(`已恢复关联落地页「${lp.name}」`);
          }
          setSaveMsg('已载入草稿，可继续完善后保存或完成创建');
          try {
            const savedStep = Number(localStorage.getItem(`phish_draft_step_${routeEditId}`) || '');
            if (savedStep >= 1 && savedStep <= 5) setStep(savedStep);
          } catch {
            /* ignore */
          }
          // 预估受众
          try {
            const data = await api('/campaigns/preview-targets', {
              method: 'POST',
              body: JSON.stringify({
                target_filter: { departments: deptsSel, rank_levels: ranks, emails },
                cooldown_days: camp.cooldown_days ?? 30,
                force_cooldown: false,
              }),
            });
            if (!cancelled) setPreview(data);
          } catch {
            /* ignore preview errors on load */
          }
          return;
        }

        // 新建：默认带入首个模板与落地页；有可用 SMTP 时默认真实通道
        const smtpArr = Array.isArray(s) ? s : [];
        const firstSmtp = smtpArr.find((x: any) => x.status !== 'disabled') || smtpArr[0];
        if (firstSmtp) {
          setMailMode('existing');
          setForm((f) => ({ ...f, smtp_config_id: firstSmtp.id }));
          setMailHint(`已默认选用邮箱通道「${firstSmtp.name}」，启动后将真实发信`);
        } else {
          setMailMode('simulate');
          setMailHint('尚未配置 SMTP：当前为模拟发送。请点「配置互联网邮箱」后才会真实投递');
        }
        if (t[0]) {
          const matched = matchLandingForTemplate(t[0], l);
          setForm((f) => ({
            ...f,
            template_id: t[0].id,
            subject: t[0].subject,
            body_html: t[0].body_html,
            sender_name: t[0].sender_name || f.sender_name,
            sender_email: t[0].sender_email || f.sender_email,
            landing_page_id: matched?.id || l[0]?.id || f.landing_page_id,
          }));
          if (matched) setLandingHint(`已按邮件模板自动关联落地页「${matched.name}」`);
          else if (l[0]) setLandingHint(`已默认关联落地页「${l[0].name}」`);
        } else if (l[0]) {
          setForm((f) => ({ ...f, landing_page_id: l[0].id }));
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(e.message || '加载失败');
          if (routeEditId) setSaveMsg(e.message || '草稿加载失败');
        }
      } finally {
        if (!cancelled) setBootLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [routeEditId, navigate]);

  function applyLanding(landing: { id: string; name: string } | null, reason = '') {
    if (!landing) return;
    setForm((f) => ({ ...f, landing_page_id: landing.id }));
    setLandingHint(reason || `已关联落地页「${landing.name}」`);
  }

  function pickTemplate(id: string) {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    const matched = matchLandingForTemplate(t, landings);
    setForm((f) => ({
      ...f,
      template_id: id,
      subject: t.subject,
      body_html: t.body_html,
      sender_name: t.sender_name || f.sender_name,
      sender_email: t.sender_email || f.sender_email,
      reply_to: t.reply_to || t.sender_email || f.reply_to,
      landing_page_id: matched?.id || f.landing_page_id,
    }));
    if (matched) {
      setLandingHint(`已按邮件模板自动关联落地页「${matched.name}」`);
    } else {
      // 尝试按名称从目录快捷模板中创建并关联
      const catalogHit = landingCatalog.find(
        (c) =>
          (t.name && String(c.name).includes(String(t.name).slice(0, 4))) ||
          (t.category && String(c.name).includes(String(t.category)))
      );
      if (catalogHit) {
        void ensureLandingFromCatalog(catalogHit);
      } else {
        setLandingHint('未自动匹配到落地页，请在下方点选落地页模板完成关联');
      }
    }
  }

  async function ensureLandingFromCatalog(item: any) {
    setLandingHint('正在关联落地页模板…');
    setError('');
    try {
      // 优先用 template_key 从目录落库，保证 HTML/字段完整
      let list = Array.isArray(landings) ? landings : [];
      let hit =
        list.find((l) => l.name === item.name) ||
        list.find((l) => item.key && String(l.template_key || '') === String(item.key));

      if (!hit) {
        const created = await api<{ id: string }>('/landing-pages', {
          method: 'POST',
          body: JSON.stringify({
            name: item.name,
            description: item.description,
            html_content: item.html_content,
            form_fields: item.form_fields || [],
            redirect_type: 'education',
            status: 'published',
            template_key: item.key || undefined,
          }),
        });
        list = await api('/landing-pages');
        if (!Array.isArray(list)) list = (list as any)?.list || [];
        setLandings(list);
        hit =
          list.find((l) => l.id === created.id) ||
          list.find((l) => l.name === item.name);
      }

      if (!hit) throw new Error('落地页创建后未找到，请到「落地页」页同步内置模板后再试');

      setForm((f) => ({ ...f, landing_page_id: hit!.id }));
      setLandingHint(`已点选「${item.name}」并自动关联落地页`);
    } catch (e: any) {
      setLandingHint(e.message || '关联落地页失败');
      setError(e.message || '关联落地页失败');
    }
  }

  async function smartPickTemplate() {
    try {
      const qs = new URLSearchParams();
      if (form.target_filter.departments.length) {
        qs.set('departments', form.target_filter.departments.join(','));
      }
      const data = await api<{
        avg_risk: number;
        recommended_difficulty: string;
        reason: string;
        primary: any;
        templates: any[];
      }>(`/templates/recommend?${qs.toString()}`);
      if (data.primary) {
        const t = data.primary;
        setTemplates((prev) => {
          const ids = new Set(prev.map((x) => x.id));
          const merged = [...prev];
          for (const x of data.templates || []) {
            if (!ids.has(x.id)) merged.push(x);
          }
          return merged;
        });
        setForm((f) => ({
          ...f,
          template_id: t.id,
          subject: t.subject,
          body_html: t.body_html,
          sender_name: t.sender_name || f.sender_name,
          sender_email: t.sender_email || f.sender_email,
          landing_page_id: matchLandingForTemplate(t, landings)?.id || f.landing_page_id,
        }));
        const matched = matchLandingForTemplate(t, landings);
        if (matched) setLandingHint(`智能选模后已自动关联落地页「${matched.name}」`);
        setRecommendHint(
          `${data.reason}（受众均分 ${data.avg_risk} → 难度 ${data.recommended_difficulty}）已选用「${t.name}」`
        );
      } else {
        setRecommendHint('暂无可用模板');
      }
    } catch (e: any) {
      setRecommendHint(e.message || '智能选模失败');
    }
  }

  function toggleDept(d: string) {
    setForm((f) => {
      const set = new Set(f.target_filter.departments);
      set.has(d) ? set.delete(d) : set.add(d);
      return { ...f, target_filter: { ...f.target_filter, departments: [...set], emails: [] } };
    });
  }

  function parseEmailList(text: string) {
    const set = new Set<string>();
    for (const part of text.split(/[\s,;，；\n\r]+/)) {
      const email = part.trim().toLowerCase();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) set.add(email);
    }
    return [...set];
  }

  function parseCsvText(text: string) {
    return parseFlexibleCsv(text).normalized;
  }

  async function importAudienceRows(rows: Record<string, string>[], parseMeta?: string) {
    setAudienceBusy(true);
    setAudienceMsg('');
    setError('');
    try {
      if (!rows.length) throw new Error('表格无有效数据行');
      const res = await api<{ success: number; skipped: number; emails: string[] }>('/persons/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      const emails = res.emails?.length
        ? res.emails
        : rows
            .map((r) => String(r.email || r.邮箱 || r.mail || '').trim().toLowerCase())
            .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
      const list = [...new Set(emails)];
      if (!list.length) throw new Error('未解析到有效邮箱，请检查是否含邮箱列（支持中英表头自动识别）');
      applyAudienceEmails(
        list,
        `${parseMeta ? `${parseMeta}；` : ''}表格导入完成：可投放 ${list.length} 人（新建 ${res.success}，已存在/跳过 ${res.skipped}）`
      );
      setAudienceTab('manual');
      await previewTargetsWithFilter({ departments: [], rank_levels: [], emails: list });
    } catch (e: any) {
      setError(e.message);
      setAudienceMsg(e.message);
    } finally {
      setAudienceBusy(false);
    }
  }

  async function onAudienceFile(file: File | null) {
    if (!file) return;
    if (!isImportableFile(file)) {
      setAudienceMsg('请上传 Excel（.xlsx/.xls）或 CSV / TSV / TXT');
      setError('请上传 Excel（.xlsx/.xls）或 CSV / TSV / TXT');
      return;
    }
    try {
      const parsed = await parseImportFile(file);
      const sum = summarizeCsvParse(parsed);
      const kind = parsed.source === 'excel' ? 'Excel' : `分隔符「${sum.delimiterLabel}」`;
      setCsvHint(
        `已识别 ${kind} · 映射 ${sum.mapLabel} · 有效邮箱 ${sum.emailCount} 个` +
          (sum.warnings.length ? `（提示：${sum.warnings.join('；')}）` : '')
      );
      if (!sum.emailCount) {
        throw new Error('文件已打开但没有有效邮箱，请检查数据行');
      }
      await importAudienceRows(
        parsed.normalized,
        `自动识别：${parsed.source === 'excel' ? 'Excel' : `分隔符 ${sum.delimiterLabel}`}，列映射 ${sum.mapLabel || '邮箱列探测'}`
      );
    } catch (e: any) {
      setAudienceMsg(e.message || '文件识别失败');
      setError(e.message || '文件识别失败');
    }
  }

  function applyAudienceEmails(emails: string[], note = '') {
    setForm((f) => ({
      ...f,
      target_filter: {
        departments: [],
        rank_levels: [],
        emails,
      },
    }));
    setEmailText(emails.join('\n'));
    setAudienceMsg(note || `已选定 ${emails.length} 个邮箱受众`);
  }

  async function applyManualEmails() {
    setAudienceBusy(true);
    setAudienceMsg('');
    setError('');
    try {
      const emails = parseEmailList(emailText);
      if (!emails.length) throw new Error('请输入至少一个有效邮箱');
      const rows = emails.map((email) => ({
        email,
        name: email.split('@')[0],
        department: '演练受众',
        position: '员工',
        rank_level: 'staff',
      }));
      const res = await api<{ success: number; skipped: number; emails: string[] }>('/persons/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      const list = res.emails?.length ? res.emails : emails;
      applyAudienceEmails(
        list,
        `手动邮箱已生效 ${list.length} 人（新建 ${res.success}，已存在 ${res.skipped}）`
      );
      await previewTargetsWithFilter({ departments: [], rank_levels: [], emails: list });
    } catch (e: any) {
      setError(e.message);
      setAudienceMsg(e.message);
    } finally {
      setAudienceBusy(false);
    }
  }

  async function previewTargetsWithFilter(filter = form.target_filter) {
    try {
      const data = await api('/campaigns/preview-targets', {
        method: 'POST',
        body: JSON.stringify({
          target_filter: filter,
          cooldown_days: form.cooldown_days,
          force_cooldown: form.force_cooldown,
        }),
      });
      setPreview(data);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function previewTargets() {
    await previewTargetsWithFilter(form.target_filter);
  }

  function rememberWizardStep(id: string, s = step) {
    try {
      localStorage.setItem(`phish_draft_step_${id}`, String(s));
    } catch {
      /* ignore quota */
    }
  }

  async function saveDraft(opts?: { exit?: boolean }) {
    setError('');
    setSaveMsg('');
    setSaveBusy(true);
    try {
      const name =
        form.name.trim() || `未命名演练 ${new Date().toLocaleString('zh-CN', { hour12: false })}`;
      const payload = {
        ...form,
        name,
        description: form.description || form.plan_goals || '',
        as_draft: true,
      };
      let id = draftId;
      if (draftId) {
        await api(`/campaigns/${draftId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!form.name.trim()) setForm((f) => ({ ...f, name }));
        setSaveMsg('草稿已更新。可在「演练列表」筛选草稿后继续编辑');
      } else {
        const data = await api<{ id: string }>('/campaigns', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        id = data.id;
        setDraftId(data.id);
        if (!form.name.trim()) setForm((f) => ({ ...f, name }));
        setSaveMsg('草稿已保存。可在「演练列表」中点选该草稿继续编辑');
        navigate(`/campaigns/${data.id}/edit`, { replace: true });
      }
      if (id) rememberWizardStep(id);
      if (opts?.exit) {
        navigate('/campaigns');
        return;
      }
    } catch (e: any) {
      setError(e.message || '保存草稿失败');
    } finally {
      setSaveBusy(false);
    }
  }

  async function submit() {
    setError('');
    setSaveMsg('');
    if (!form.name.trim()) {
      setError('请填写演练名称');
      setStep(1);
      return;
    }
    if (!scheduleStart || !scheduleEnd) {
      setError('请通过日历选择计划时间窗的开始与结束时间');
      setStep(1);
      return;
    }
    if (scheduleEnd < scheduleStart) {
      setError('计划时间窗结束时间不能早于开始时间');
      setStep(1);
      return;
    }
    if (mailMode !== 'simulate' && !form.smtp_config_id) {
      setError('请选用或配置互联网邮箱通道，或改回「模拟发送」');
      setStep(1);
      return;
    }
    if (!form.subject.trim() || !form.body_html.trim()) {
      setError('请完善邮件主题与正文');
      setStep(2);
      return;
    }
    if (form.send_type === 'scheduled' && !String(form.send_time || '').trim()) {
      setError('定时发送请选择投放日期与时间');
      setStep(4);
      return;
    }
    if (parseEmailList(emailText).length > 0 && !(form.target_filter.emails?.length > 0)) {
      setError('检测到已输入邮箱但未加入受众，请在受众步骤点击「确认」');
      setStep(3);
      setAudienceTab('manual');
      return;
    }
    try {
      let id = draftId;
      if (draftId) {
        await api(`/campaigns/${draftId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
      } else {
        const data = await api<{ id: string }>('/campaigns', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        id = data.id;
        setDraftId(data.id);
      }
      setSaveMsg('已完成创建，正在进入下一阶段…');
      navigate(`/campaigns/${id}`, { replace: true, state: { fromCreate: true } });
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div className="mx-auto max-w-4xl page-shell">
      {bootLoading && <div className="alert-ok mb-4 animate-fade-up">正在载入草稿数据…</div>}
      <div className="animate-fade-up">
        <div className="mb-2 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-mint-400/85">
          <span className="h-1 w-1 rounded-full bg-mint-400 shadow-glow-sm animate-pulse-soft" />
          Campaign Wizard
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="page-title">{draftId ? '继续编辑演练草稿' : '创建演练'}</h1>
            <p className="page-desc">
              准备规划 → 发信伪装 → 载体制作 → 定向受众 → 发送策略 → 汇总确认
              {draftId ? ' · 已关联历史草稿数据，可随时保存进度' : ' · 创建未完成时可随时保存为草稿'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-ghost btn-sm"
              disabled={saveBusy || bootLoading}
              onClick={() => saveDraft()}
            >
              {saveBusy ? '保存中…' : draftId ? '保存进度' : '保存草稿'}
            </button>
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={saveBusy || bootLoading}
              onClick={() => saveDraft({ exit: true })}
              title="保存为草稿并返回演练列表，稍后可继续编辑"
            >
              保存并返回列表
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {['规划', '载体', '受众', '策略', '汇总'].map((label, i) => {
          const s = i + 1;
          const done = step > s;
          const active = step === s;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setStep(s)}
              className={`rounded-xl border px-1 py-2.5 text-center transition sm:px-2 sm:py-3 ${
                active
                  ? 'border-mint-500/40 bg-gradient-to-b from-mint-500/20 to-transparent text-mint-200 shadow-glow-sm'
                  : done
                    ? 'border-mint-500/20 bg-mint-500/10 text-mint-300/80'
                    : 'border-white/10 bg-white/[0.03] text-sand-200/45 hover:border-white/20'
              }`}
            >
              <div className="font-mono text-[9px] sm:text-[10px]">0{s}</div>
              <div className="mt-0.5 text-[10px] font-medium sm:text-xs md:text-sm">{label}</div>
            </button>
          );
        })}
      </div>

      <div className="card space-y-5 p-5 sm:p-7">
        {step === 1 && (
          <>
            <div>
              <label className="label">演练名称</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="label">计划时间窗</label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 text-xs text-sand-200/50">开始</div>
                    <input
                      className="input"
                      type="datetime-local"
                      value={scheduleStart}
                      max={scheduleEnd || undefined}
                      onChange={(e) => {
                        const start = e.target.value;
                        const end = scheduleEnd && start && scheduleEnd < start ? start : scheduleEnd;
                        updateSchedule(start, end);
                      }}
                    />
                  </div>
                  <div>
                    <div className="mb-1 text-xs text-sand-200/50">结束</div>
                    <input
                      className="input"
                      type="datetime-local"
                      value={scheduleEnd}
                      min={scheduleStart || undefined}
                      onChange={(e) => {
                        const end = e.target.value;
                        const start = scheduleStart && end && scheduleStart > end ? end : scheduleStart;
                        updateSchedule(start, end);
                      }}
                    />
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-sand-200/45">
                  将保存为：{form.plan_schedule || '未选择'}
                </p>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="label">显示发件人名称（可伪装）</label>
                <input
                  className="input"
                  value={form.sender_name}
                  onChange={(e) => setForm({ ...form, sender_name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">显示发件人邮箱</label>
                <input
                  className="input"
                  value={form.sender_email}
                  onChange={(e) => setForm({ ...form, sender_email: e.target.value })}
                />
              </div>
              <div className="md:col-span-2">
                <label className="label">回复地址（可与展示发件人分离）</label>
                <input
                  className="input"
                  value={form.reply_to}
                  onChange={(e) => setForm({ ...form, reply_to: e.target.value })}
                />
              </div>
            </div>

            <div className="rounded-xl border border-mint-500/20 bg-mint-500/5 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-sand-100">互联网邮箱配置</div>
                  <p className="mt-0.5 text-xs text-sand-200/50">
                    真实投递需绑定 SMTP；163/QQ 等请用客户端授权码。系统设置里的「模拟发送」也需为 false。
                  </p>
                </div>
              </div>
              <div className="mb-3 flex flex-wrap gap-2">
                {(
                  [
                    ['simulate', '模拟发送'],
                    ['existing', '选用已有通道'],
                    ['new', '配置互联网邮箱'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={mailMode === id ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
                    onClick={() => setMailDeliveryMode(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {mailMode === 'simulate' && (
                <p className="text-xs text-amber-200/80">
                  注意：模拟发送不会进入真实收件箱，只写平台送达日志。要真实发信请改选「选用已有通道」或「配置互联网邮箱」。
                </p>
              )}

              {mailMode === 'existing' && (
                <div className="space-y-2">
                  <label className="label">投递通道</label>
                  {!usableSmtp.length && (
                    <p className="text-xs text-amber-200/80">暂无可用通道，请切换到「配置互联网邮箱」。</p>
                  )}
                  <div className="space-y-2">
                    {usableSmtp.map((s) => {
                      const selected = form.smtp_config_id === s.id;
                      return (
                        <div
                          key={s.id}
                          className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 ${
                            selected
                              ? 'border-mint-500/40 bg-mint-500/10'
                              : 'border-white/10 bg-white/[0.03]'
                          }`}
                        >
                          <button
                            type="button"
                            className="min-w-0 flex-1 text-left text-sm text-sand-100"
                            onClick={() => {
                              setForm((f) => ({
                                ...f,
                                smtp_config_id: s.id,
                                sender_email: s.sender_email || s.username || f.sender_email,
                                reply_to: s.reply_to || s.sender_email || s.username || f.reply_to,
                              }));
                              setMailHint(`已选用：${s.name}（启动后将真实发信）`);
                              void preferRealDelivery();
                            }}
                          >
                            <div className="font-medium">
                              {selected ? '✓ ' : ''}
                              {s.name}
                            </div>
                            <div className="truncate text-xs text-sand-200/50">
                              {s.username || s.sender_email} · {s.host}
                              {s.last_test_result ? `（${s.last_test_result}）` : ''}
                            </div>
                          </button>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            disabled={mailBusy}
                            onClick={async () => {
                              setMailBusy(true);
                              try {
                                await api(`/settings/smtp/${s.id}/test`, {
                                  method: 'POST',
                                  body: '{}',
                                });
                                setMailHint(`连通成功：${s.name}`);
                                await refreshSmtp();
                              } catch (e: any) {
                                setMailHint(e.message || '测试失败');
                              } finally {
                                setMailBusy(false);
                              }
                            }}
                          >
                            测试
                          </button>
                          <button
                            type="button"
                            className="btn-ghost btn-sm text-rose-300 hover:text-rose-200"
                            disabled={mailBusy}
                            onClick={() => deleteSmtpChannel(s.id, s.name)}
                          >
                            删除
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {mailMode === 'new' && (
                <div className="space-y-3">
                  <div>
                    <label className="label">邮箱服务商</label>
                    <div className="flex flex-wrap gap-2">
                      {MAIL_PROVIDERS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className={providerId === p.id ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
                          onClick={() => applyProvider(p.id)}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-sand-200/45">{selectedProvider.hint}</p>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="label">通道名称</label>
                      <input
                        className="input"
                        value={mailForm.name}
                        onChange={(e) => setMailForm({ ...mailForm, name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="label">加密</label>
                      <select
                        className="input"
                        value={mailForm.encryption}
                        onChange={(e) => setMailForm({ ...mailForm, encryption: e.target.value })}
                      >
                        <option value="SSL">SSL</option>
                        <option value="TLS">TLS</option>
                        <option value="NONE">NONE</option>
                      </select>
                    </div>
                    <div>
                      <label className="label">SMTP 主机</label>
                      <input
                        className="input"
                        value={mailForm.host}
                        onChange={(e) => setMailForm({ ...mailForm, host: e.target.value })}
                        placeholder="smtp.example.com"
                      />
                    </div>
                    <div>
                      <label className="label">端口</label>
                      <input
                        className="input"
                        type="number"
                        value={mailForm.port}
                        onChange={(e) => setMailForm({ ...mailForm, port: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="label">邮箱账号</label>
                      <input
                        className="input"
                        value={mailForm.username}
                        onChange={(e) => {
                          const username = e.target.value;
                          setMailForm((f) => ({
                            ...f,
                            username,
                            sender_email: f.sender_email || username,
                          }));
                        }}
                        placeholder="name@163.com"
                      />
                    </div>
                    <div>
                      <label className="label">授权码 / 密码</label>
                      <input
                        className="input"
                        type="password"
                        value={mailForm.password}
                        onChange={(e) => setMailForm({ ...mailForm, password: e.target.value })}
                        placeholder="客户端授权码"
                        autoComplete="new-password"
                      />
                    </div>
                    <div>
                      <label className="label">SMTP 默认发件显示名</label>
                      <input
                        className="input"
                        value={mailForm.sender_name}
                        onChange={(e) => setMailForm({ ...mailForm, sender_name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="label">SMTP 默认发件邮箱</label>
                      <input
                        className="input"
                        value={mailForm.sender_email}
                        onChange={(e) => setMailForm({ ...mailForm, sender_email: e.target.value })}
                        placeholder="通常与账号相同"
                      />
                    </div>
                  </div>
                  {selectedProvider.forceFromMatch && (
                    <p className="text-xs text-amber-200/75">
                      该服务商通常要求邮件 From 与登录账号一致；保存后会同步到上方「显示发件人邮箱」。
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      disabled={mailBusy}
                      onClick={() => saveInternetMailbox(true)}
                    >
                      {mailBusy ? '处理中…' : '保存并测试连通'}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      disabled={mailBusy}
                      onClick={() => saveInternetMailbox(false)}
                    >
                      仅保存并选用
                    </button>
                  </div>
                </div>
              )}

              {mailHint && (
                <div className="mt-3 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-xs text-mint-100">
                  {mailHint}
                </div>
              )}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <label className="label">载体类型</label>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'link', label: '链接类（仿登录页）' },
                  { id: 'attachment', label: '附件类（仅行为统计）' },
                  { id: 'inline_form', label: '内嵌表单类' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={form.carrier_type === c.id ? 'btn-primary' : 'btn-ghost'}
                    onClick={() => setForm({ ...form, carrier_type: c.id })}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="label !mb-0">选择模板</label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    disabled={!form.template_id}
                    onClick={() => {
                      const t = templates.find((x) => x.id === form.template_id);
                      if (t) openTplPreview(t);
                    }}
                  >
                    预览当前模板
                  </button>
                  <button type="button" className="btn-ghost btn-sm" onClick={smartPickTemplate}>
                    按受众风险智能选模
                  </button>
                </div>
              </div>
              <select className="input" value={form.template_id} onChange={(e) => pickTemplate(e.target.value)}>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.difficulty}/{t.category}] {t.name}
                  </option>
                ))}
              </select>
              {recommendHint && <div className="alert-ok mt-2 text-xs">{recommendHint}</div>}
              {templates.length > 0 && (
                <div className="mt-3 max-h-40 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-2">
                  {templates.map((t) => (
                    <div
                      key={t.id}
                      className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs ${
                        form.template_id === t.id ? 'bg-mint-500/15 text-mint-100' : 'text-sand-200/70'
                      }`}
                    >
                      <button
                        type="button"
                        className="min-w-0 flex-1 truncate text-left hover:text-sand-50"
                        onClick={() => pickTemplate(t.id)}
                      >
                        [{t.difficulty}] {t.name}
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-sm shrink-0 !px-2 !py-0.5"
                        onClick={() => openTplPreview(t)}
                      >
                        预览
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="label">邮件主题</label>
              <input className="input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
            </div>
            <div>
              <label className="label">邮件正文 HTML（支持 {'{{name}}'} {'{{track_link}}'} 等变量）</label>
              <textarea
                className="input min-h-[180px] font-mono text-xs"
                value={form.body_html}
                onChange={(e) => setForm({ ...form, body_html: e.target.value })}
              />
            </div>
            {(form.carrier_type === 'link' || form.carrier_type === 'inline_form') && (
              <div className="space-y-3">
                <div>
                  <label className="label">落地页（点选模板将自动关联）</label>
                  <select
                    className="input"
                    value={form.landing_page_id}
                    onChange={(e) => {
                      const id = e.target.value;
                      const hit = landings.find((l) => l.id === id);
                      setForm({ ...form, landing_page_id: id });
                      if (hit) setLandingHint(`已关联落地页「${hit.name}」`);
                    }}
                  >
                    {landings.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                  {landingHint && <div className="alert-ok mt-2 text-xs">{landingHint}</div>}
                </div>
                {landingCatalog.length > 0 && (
                  <div>
                    <div className="label">快捷选用落地页模板（点选后自动关联）</div>
                    <div className="flex flex-wrap gap-2">
                      {landingCatalog.slice(0, 12).map((t) => {
                        const selected = landings.some(
                          (l) =>
                            l.id === form.landing_page_id &&
                            (l.name === t.name || (t.key && String(l.template_key || '') === String(t.key)))
                        );
                        return (
                          <button
                            key={t.key}
                            type="button"
                            className={selected ? 'btn-primary btn-sm' : 'chip'}
                            onClick={() => ensureLandingFromCatalog(t)}
                            title={t.description}
                          >
                            {selected ? '✓ ' : ''}
                            {t.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['filter', '按部门/职级'],
                  ['manual', '手动输入邮箱'],
                  ['import', '表格批量导入'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={audienceTab === id ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
                  onClick={() => setAudienceTab(id)}
                >
                  {label}
                </button>
              ))}
              <a
                className="btn-ghost btn-sm"
                href="/演练受众导入模板.xlsx"
                download="演练受众导入模板.xlsx"
              >
                下载表格模板（Excel）
              </a>
            </div>

            {audienceTab === 'filter' && (
              <>
                <div>
                  <label className="label">按部门筛选（不选则全员；与手动邮箱互斥）</label>
                  <div className="flex flex-wrap gap-2">
                    {depts.map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={form.target_filter.departments.includes(d) ? 'btn-primary' : 'btn-ghost'}
                        onClick={() => toggleDept(d)}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="label">按职级筛选</label>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['staff', '员工'],
                        ['manager', '经理'],
                        ['executive', '高管'],
                      ] as const
                    ).map(([r, label]) => (
                      <button
                        key={r}
                        type="button"
                        className={form.target_filter.rank_levels.includes(r) ? 'btn-primary' : 'btn-ghost'}
                        onClick={() =>
                          setForm((f) => {
                            const set = new Set(f.target_filter.rank_levels);
                            set.has(r) ? set.delete(r) : set.add(r);
                            return {
                              ...f,
                              target_filter: {
                                ...f.target_filter,
                                rank_levels: [...set],
                                emails: [],
                              },
                            };
                          })
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-sand-200/50">
                  示例：财务部 + 转账模板 = 鱼叉式精准演练；运维 + 系统升级告警模板同理。
                </p>
              </>
            )}

            {audienceTab === 'manual' && (
              <div className="space-y-3">
                <div>
                  <label className="label">手动输入邮箱</label>
                  <textarea
                    className="input min-h-[140px] font-mono text-xs"
                    placeholder={'每行一个，或用逗号/分号分隔，例如：\nheyc@example.com\nalice@company.com, bob@company.com'}
                    value={emailText}
                    onChange={(e) => setEmailText(e.target.value)}
                  />
                  <p className="mt-1 text-xs text-sand-200/45">
                    不在通讯录中的邮箱会自动建档（部门：演练受众）。保存后仅投放这些邮箱。
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  disabled={audienceBusy}
                  onClick={applyManualEmails}
                >
                  {audienceBusy ? '处理中…' : '确认'}
                </button>
              </div>
            )}

            {audienceTab === 'import' && (
              <div className="space-y-3 rounded-xl border border-mint-500/20 bg-mint-500/5 p-4">
                <div className="text-sm font-semibold text-sand-100">表格批量导入</div>
                <p className="text-xs text-sand-200/55">
                  必填列：
                  <span className="text-mint-200">姓名、邮箱、部门</span>
                  。岗位、职级、公司、办公地点、工号均为可选。推荐直接上传{' '}
                  <span className="text-mint-200">Excel（.xlsx）</span>
                  ；CSV 会自动识别 UTF-8 / GBK 与逗号/分号分隔。
                </p>
                <div className="overflow-x-auto rounded-lg border border-white/10 bg-black/20">
                  <table className="min-w-full text-left text-xs text-sand-200/80">
                    <thead className="bg-white/5 text-sand-100">
                      <tr>
                        {['姓名', '邮箱', '部门'].map((h) => (
                          <th key={h} className="px-3 py-2 font-medium">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-t border-white/5">
                        <td className="px-3 py-1.5">张三</td>
                        <td className="px-3 py-1.5">zhangsan@example.com</td>
                        <td className="px-3 py-1.5">财务部</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a className="btn-ghost btn-sm" href="/演练受众导入模板.xlsx" download="演练受众导入模板.xlsx">
                    下载 Excel 模板.xlsx
                  </a>
                  <a className="btn-ghost btn-sm" href="/演练受众导入模板.csv" download="演练受众导入模板.csv">
                    下载 CSV 模板
                  </a>
                  <label className="btn-primary btn-sm cursor-pointer">
                    {audienceBusy ? '导入中…' : '选择 Excel / CSV 文件'}
                    <input
                      type="file"
                      accept=".xlsx,.xls,.xlsm,.csv,text/csv,.txt,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                      className="hidden"
                      disabled={audienceBusy}
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        onAudienceFile(f).finally(() => {
                          e.target.value = '';
                        });
                      }}
                    />
                  </label>
                </div>
                {csvHint && (
                  <div className="rounded-lg border border-mint-500/20 bg-mint-500/10 px-3 py-2 text-xs text-mint-100">
                    {csvHint}
                  </div>
                )}
                <textarea
                  className="input min-h-[100px] font-mono text-xs"
                  placeholder={'也可直接粘贴 CSV 内容（含表头），例如：\n姓名,邮箱,部门\n张三,a@b.com,财务部'}
                  value={csvPaste}
                  onChange={(e) => setCsvPaste(e.target.value)}
                />
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={audienceBusy}
                  onClick={() => {
                    const parsed = parseFlexibleCsv(csvPaste);
                    const sum = summarizeCsvParse(parsed);
                    setCsvHint(
                      `已识别分隔符「${sum.delimiterLabel}」· 映射 ${sum.mapLabel} · 有效邮箱 ${sum.emailCount} 个`
                    );
                    importAudienceRows(
                      parsed.normalized,
                      `粘贴识别：分隔符 ${sum.delimiterLabel}，列映射 ${sum.mapLabel || '邮箱列探测'}`
                    );
                  }}
                >
                  从粘贴内容导入
                </button>
              </div>
            )}

            {(form.target_filter.emails?.length || 0) > 0 && (
              <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 p-3 text-sm text-sky-100">
                当前按邮箱定点投放{' '}
                <span className="font-semibold">{form.target_filter.emails.length}</span> 人
                <div className="mt-1 max-h-20 overflow-y-auto font-mono text-xs text-sky-100/70">
                  {form.target_filter.emails.join(', ')}
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm mt-2"
                  onClick={() => {
                    applyAudienceEmails([]);
                    setAudienceMsg('已清除邮箱受众，可改用部门筛选');
                    setAudienceTab('filter');
                  }}
                >
                  清除邮箱受众
                </button>
              </div>
            )}

            {audienceMsg && (
              <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-xs text-mint-100">
                {audienceMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-ghost" onClick={previewTargets}>
                预估受众 / 冷却期检测
              </button>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.force_cooldown}
                  onChange={(e) => setForm({ ...form, force_cooldown: e.target.checked })}
                />
                强制刷新冷却期（计入审计）
              </label>
            </div>
            {preview && (
              <div className="rounded-xl bg-white/5 p-4 text-sm">
                <div>
                  预估投放 <span className="text-mint-300 font-semibold">{preview.target_count}</span> 人
                  {preview.cooldown_skipped > 0 && (
                    <span className="text-amber-300"> · 冷却跳过 {preview.cooldown_skipped} 人</span>
                  )}
                </div>
                <div className="mt-2 text-xs text-sand-200/50">
                  样例：
                  {(preview.sample || [])
                    .map((p: any) => `${p.name}<${p.email}>`)
                    .join('、') || '无'}
                </div>
              </div>
            )}
          </>
        )}

        {step === 4 && (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="label">发送方式</label>
                <select
                  className="input"
                  value={form.send_type}
                  onChange={(e) => {
                    const send_type = e.target.value;
                    setForm((f) => {
                      let send_time = f.send_time;
                      if (send_type === 'scheduled' && !send_time) {
                        const d = new Date();
                        d.setMinutes(0, 0, 0);
                        d.setHours(d.getHours() + 1);
                        send_time = toLocalInputValue(d);
                      }
                      if (send_type === 'immediate') send_time = '';
                      return { ...f, send_type, send_time };
                    });
                  }}
                >
                  <option value="immediate">立即发送</option>
                  <option value="scheduled">定时发送</option>
                </select>
              </div>
              <div>
                <label className="label">速率限制（封/分钟）</label>
                <input
                  className="input"
                  type="number"
                  value={form.rate_limit}
                  onChange={(e) => setForm({ ...form, rate_limit: Number(e.target.value) })}
                />
              </div>
              {form.send_type === 'scheduled' && (
                <div className="md:col-span-2 animate-fade-up rounded-xl border border-mint-500/25 bg-mint-500/5 p-4">
                  <label className="label">定时投放时间</label>
                  <input
                    className="input max-w-md"
                    type="datetime-local"
                    value={
                      form.send_time
                        ? String(form.send_time).includes('T')
                          ? String(form.send_time).slice(0, 16)
                          : String(form.send_time).replace(' ', 'T').slice(0, 16)
                        : ''
                    }
                    min={toLocalInputValue(new Date())}
                    onChange={(e) => setForm({ ...form, send_time: e.target.value })}
                    autoFocus
                  />
                  <p className="mt-2 text-xs text-sand-200/50">
                    选择「定时发送」后需指定投放时刻；到达时间后系统将自动开始投递。
                    {form.send_time
                      ? ` 当前：${String(form.send_time).replace('T', ' ')}`
                      : ''}
                  </p>
                </div>
              )}
              <div>
                <label className="label">批次大小</label>
                <input
                  className="input"
                  type="number"
                  value={form.batch_size}
                  onChange={(e) => setForm({ ...form, batch_size: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="label">批次间隔（分钟）</label>
                <input
                  className="input"
                  type="number"
                  value={form.batch_interval}
                  onChange={(e) => setForm({ ...form, batch_interval: Number(e.target.value) })}
                />
              </div>
              <div>
                <label className="label">冷却期（天）</label>
                <input
                  className="input"
                  type="number"
                  value={form.cooldown_days}
                  onChange={(e) => setForm({ ...form, cooldown_days: Number(e.target.value) })}
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.loop_enabled}
                    onChange={(e) => setForm({ ...form, loop_enabled: e.target.checked })}
                  />
                  启用循环演练计划（配置项保留）
                </label>
              </div>
            </div>
          </>
        )}

        {step === 5 && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl bg-white/5 p-4 space-y-1">
              <div>名称：{form.name || '（未填写）'}</div>
              <div>时间窗：{form.plan_schedule || '—'}</div>
              <div>发件人：{form.sender_name} &lt;{form.sender_email}&gt;</div>
              <div>载体：{form.carrier_type} · 主题：{form.subject}</div>
              <div>
                受众：
                {(form.target_filter.emails?.length || 0) > 0
                  ? `邮箱定点 ${form.target_filter.emails.length} 人`
                  : form.target_filter.departments.join(', ') || '全员'}
                {form.target_filter.rank_levels?.length
                  ? ` · 职级 ${form.target_filter.rank_levels
                      .map((r) => ({ staff: '员工', manager: '经理', executive: '高管' }[r] || r))
                      .join('/')}`
                  : ''}
              </div>
              <div>
                邮箱通道：
                {form.smtp_config_id
                  ? `${usableSmtp.find((s) => s.id === form.smtp_config_id)?.name ||
                      smtpList.find((s) => s.id === form.smtp_config_id)?.name ||
                      '已绑定'}（真实 SMTP）`
                  : '模拟发送（收件箱不会收到）'}
              </div>
              <div className="text-xs text-sand-200/55">
                创建完成后在详情页点「启动投放」即自动发布并开始发信。
              </div>
              <div>
                发送：
                {form.send_type === 'scheduled'
                  ? `定时 ${String(form.send_time || '未选').replace('T', ' ')}`
                  : '立即发送'}
                {' · '}速率 {form.rate_limit}/分钟
              </div>
            </div>
          </div>
        )}

        {error && <div className="alert-err">{error}</div>}
        {saveMsg && <div className="alert-ok">{saveMsg}</div>}

        {tplPreview && (
          <EmailTemplatePreviewModal
            template={tplPreview}
            previewLandingUrl={tplPreviewUrl || undefined}
            onClose={() => setTplPreview(null)}
            actions={
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={() => {
                  if (tplPreview.id) pickTemplate(tplPreview.id);
                  setTplPreview(null);
                }}
              >
                选用此模板
              </button>
            }
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button className="btn-ghost" disabled={step === 1} onClick={() => setStep((s) => s - 1)}>
            上一步
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-ghost"
              disabled={saveBusy || bootLoading}
              onClick={() => saveDraft()}
              title="创建未完成也可随时保存为草稿，稍后在演练列表点选继续"
            >
              {saveBusy ? '保存中…' : draftId ? '保存进度' : '保存草稿'}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={saveBusy || bootLoading}
              onClick={() => saveDraft({ exit: true })}
              title="保存后返回演练列表，草稿可再次打开编辑"
            >
              保存并返回列表
            </button>
            {step < 5 ? (
              <button type="button" className="btn-ghost" onClick={() => setStep((s) => s + 1)}>
                下一步
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={submit}>
                完成
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
