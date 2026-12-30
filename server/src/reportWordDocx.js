/**
 * 使用 docx（Word OOXML）原生排版生成正式钓鱼演练报告。
 * 相对 html-to-docx：可控字号/行距/首行缩进/表头配色/分页/页码。
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  LevelFormat,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  convertInchesToTwip,
} from 'docx';

const BRAND = '1F4E79';
const BRAND_SOFT = 'E8EEF6';
const ZEBRA = 'F5F8FC';
const INK = '1A2332';
const MUTED = '5A6A7A';
const PAGE_WIDTH = 11906; // A4 twips
const MARGIN_X = convertInchesToTwip(1);
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: 'C5D4E0' };
const borders = { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder };
const noBorder = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

function txt(v) {
  if (v == null || v === '') return '—';
  return String(v);
}

function formatCnDate(d = new Date()) {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const CN = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const year = String(y)
    .split('')
    .map((c) => CN[Number(c)] || c)
    .join('');
  return `${year}年${m}月`;
}

function run(text, opts = {}) {
  return new TextRun({
    text: txt(text),
    font: 'Microsoft YaHei',
    size: opts.size ?? 21, // 10.5pt
    bold: !!opts.bold,
    color: opts.color || INK,
  });
}

function emptyLine(after = 120) {
  return new Paragraph({
    spacing: { after },
    children: [],
  });
}

function bodyPara(text, { indent = true, bold = false, center = false } = {}) {
  return new Paragraph({
    alignment: center ? AlignmentType.CENTER : AlignmentType.JUSTIFIED,
    spacing: { after: 160, line: 360, lineRule: 'auto' },
    indent: indent && !center ? { firstLine: 480 } : undefined,
    children: [run(text, { bold, size: 21 })],
  });
}

function mixedPara(parts, { indent = true } = {}) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { after: 160, line: 360, lineRule: 'auto' },
    indent: indent ? { firstLine: 480 } : undefined,
    children: parts.map((p) =>
      typeof p === 'string' ? run(p) : run(p.text, { bold: p.bold, size: p.size || 21, color: p.color })
    ),
  });
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 200 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 12, color: BRAND, space: 8 },
    },
    children: [run(text, { bold: true, size: 32, color: BRAND })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 280, after: 140 },
    children: [run(text, { bold: true, size: 26, color: BRAND })],
  });
}

function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 220, after: 100 },
    children: [run(text, { bold: true, size: 22, color: '2A3F55' })],
  });
}

function tocItem(text, level = 0) {
  return new Paragraph({
    spacing: { after: 80, line: 320, lineRule: 'auto' },
    indent: { left: level * 360 },
    children: [run(text, { size: 21, color: level ? MUTED : INK })],
  });
}

function cell(text, { header = false, soft = false, zebra = false, width, center = false, bold = false } = {}) {
  const bg = header ? BRAND : soft ? BRAND_SOFT : zebra ? ZEBRA : 'FFFFFF';
  const color = header ? 'FFFFFF' : INK;
  return new TableCell({
    borders,
    width: width ? { size: width, type: WidthType.DXA } : undefined,
    shading: { type: ShadingType.CLEAR, fill: bg },
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 60, bottom: 60, left: 80, right: 80 },
    children: [
      new Paragraph({
        alignment: center || header ? AlignmentType.CENTER : AlignmentType.LEFT,
        children: [run(text, { bold: header || bold, size: header ? 18 : 18, color })],
      }),
    ],
  });
}

function dataTable(headers, rows) {
  const cols = Math.max(headers.length, 1);
  const colW = Math.floor(CONTENT_WIDTH / cols);
  const widths = Array.from({ length: cols }, () => colW);
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((h, i) =>
      cell(h, { header: true, width: widths[i], center: true })
    ),
  });
  const dataRows = (rows?.length ? rows : [headers.map(() => '暂无数据')]).map(
    (r, ri) =>
      new TableRow({
        children: headers.map((_, ci) =>
          cell(r[ci], {
            zebra: ri % 2 === 1,
            width: widths[ci],
            center: ci > 0,
          })
        ),
      })
  );
  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: widths,
    rows: [headerRow, ...dataRows],
  });
}

function kvTable(pairs) {
  const labelW = Math.floor(CONTENT_WIDTH * 0.28);
  const valueW = CONTENT_WIDTH - labelW;
  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: [labelW, valueW],
    rows: (pairs || []).map(
      ([k, v], i) =>
        new TableRow({
          children: [
            cell(k, { soft: i % 2 === 0, zebra: i % 2 === 1, width: labelW, bold: true }),
            cell(v, { zebra: i % 2 === 1, width: valueW }),
          ],
        })
    ),
  });
}

function bullet(text, ref = 'bullets') {
  return new Paragraph({
    numbering: { reference: ref, level: 0 },
    spacing: { after: 100, line: 340, lineRule: 'auto' },
    children: [run(text, { size: 21 })],
  });
}

function numbered(text, ref = 'numbers') {
  return new Paragraph({
    numbering: { reference: ref, level: 0 },
    spacing: { after: 100, line: 340, lineRule: 'auto' },
    children: [run(text, { size: 21 })],
  });
}

function pageBreakPara() {
  return new Paragraph({ children: [new PageBreak()] });
}

function labelCarrier(v) {
  const map = {
    link: '链接钓鱼',
    attachment: '附件钓鱼',
    form: '表单钓鱼',
    qrcode: '二维码钓鱼',
    sms: '短信钓鱼',
  };
  return map[v] || v || '—';
}

function labelRank(v) {
  const map = { staff: '员工', manager: '经理', executive: '高管', 员工: '员工', 经理: '经理', 高管: '高管' };
  return map[v] || v || '—';
}

function rate(num, den) {
  const n = Number(num) || 0;
  const d = Number(den) || 0;
  return d ? +((n / d) * 100).toFixed(1) : 0;
}

/**
 * @returns {Promise<Buffer>}
 */
export async function buildNativeWordBuffer(report, { board = false, modules } = {}) {
  const ALL = [
    'overview',
    'department',
    'risk_people',
    'timeline',
    'carrier',
    'device',
    'funnel',
    'geo',
    'recommendations',
    'history',
  ];
  const selected = new Set(Array.isArray(modules) && modules.length ? modules : ALL);
  selected.add('overview');
  const has = (m) => selected.has(m);

  const docMeta = report.document || {};
  const st = report.stats || {};
  const aw = report.awareness || {};
  const bm = report.benchmarks || {};
  const hidePii = !!board;
  const carrier = labelCarrier(report.overview?.carrier_type);
  const org = docMeta.org_name || '本组织';
  const vendor = docMeta.vendor || 'PhishDrill 安全意识演练平台';
  const reportName = `${org}钓鱼演练报告`;
  const sent = Number(st.sent) || 0;
  const opened = Number(st.opened) || 0;
  const clicked = Number(st.clicked) || 0;
  const submitted = Number(st.submitted) || 0;
  const reported = Number(st.reported) || 0;
  const clickOfSent = st.click_rate ?? 0;
  const submitOfClick = clicked ? rate(submitted, clicked) : 0;

  const children = [];

  // —— 封面 ——
  children.push(emptyLine(600));
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [run('文档属性：受控文件', { bold: true, size: 22, color: BRAND })],
    })
  );
  children.push(emptyLine(800));
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [run(org, { bold: true, size: 44, color: BRAND })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 600 },
      children: [run('钓鱼演练报告', { bold: true, size: 44, color: BRAND })],
    })
  );
  children.push(emptyLine(900));
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [run(vendor, { size: 24, color: MUTED })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [run(formatCnDate(), { size: 24 })],
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200 },
      children: [
        run(`综合风险等级：${report.risk_level || '低'}`, { bold: true, size: 20, color: BRAND }),
        run(`　·　${hidePii ? '董事会简版' : '运营完整版'}`, { size: 20, color: MUTED }),
      ],
    })
  );
  children.push(pageBreakPara());

  // —— 保密声明 ——
  children.push(h1('保密声明'));
  children.push(
    bodyPara(
      report.confidentiality ||
        `本报告由${vendor}与${org}钓鱼演练服务项目组共同制作完成，内容包含组织安全意识测评及相关商业秘密信息。查阅本报告即表示阅读者同意对其内容保密；未经书面许可，不得复制、泄露或散布。`
    )
  );
  children.push(emptyLine(200));

  // —— 文档信息 ——
  children.push(h1('文档信息'));
  children.push(
    kvTable([
      ['文档名称', reportName],
      ['版本编号', docMeta.version || 'V1.0'],
      ['保密级别', docMeta.classification || '受控文件'],
      ['演练名称', report.overview?.name || '—'],
      ['综合风险等级', report.risk_level || '低'],
      ['报告版本类型', hidePii ? '董事会简版（已隐藏个人明细）' : '运营完整版'],
      ['适用范围', docMeta.scope || '信息技术 / 信息安全 / 管理层参阅'],
      ['测评工具', vendor],
      ['演练周期', docMeta.period || '—'],
      ['生成时间', report.generated_at || '—'],
      [
        '授权编号 / 审批人',
        `${report.overview?.auth_ref || '—'} / ${report.overview?.auth_approver || '—'}`,
      ],
      ['合规映射', (report.framework || []).join(' / ') || '—'],
    ])
  );
  children.push(pageBreakPara());

  // —— 目录 ——
  children.push(h1('目录'));
  children.push(tocItem('1. 服务概述'));
  children.push(tocItem('1.1 项目概述', 1));
  children.push(tocItem('1.2 演练基本信息', 1));
  children.push(tocItem('1.3 服务流程', 1));
  children.push(tocItem('1.4 测试环境与目标', 1));
  children.push(tocItem('1.5 测评工具', 1));
  children.push(tocItem('2. 测试过程详述'));
  children.push(tocItem('2.1 场景与载体', 1));
  children.push(tocItem('2.2 结果收集', 1));
  children.push(tocItem('3. 统计及分析'));
  children.push(tocItem('3.1 数据统计', 1));
  if (has('department')) children.push(tocItem('3.2 部门 / 岗位 / 职级分析', 1));
  if (has('history')) children.push(tocItem('3.2.2 历史对比', 1));
  children.push(tocItem('3.3 测试结论', 1));
  if (has('recommendations')) children.push(tocItem('4. 总结与建议'));
  if (!hidePii && has('risk_people')) children.push(tocItem('5. 附件'));
  children.push(pageBreakPara());

  // —— 1 服务概述 ——
  children.push(h1('1. 服务概述'));
  children.push(h2('1.1 项目概述'));
  children.push(
    bodyPara(
      `本次模拟钓鱼攻击测试工作经${org}授权开展。演练目标：${
        report.overview?.plan_goals || '提升员工对仿冒邮件的识别与举报能力，检验组织人力防火墙有效性'
      }。覆盖范围：${
        report.overview?.plan_scope || `${report.overview?.target_count || 0} 人`
      }。计划时间窗：${report.overview?.plan_schedule || '—'}。`
    )
  );
  children.push(
    bodyPara(
      '本次测试发送的邮件正文、落地页链接均不包含真实恶意载荷，不涉及对生产系统的攻击行为；员工提交的凭证类信息仅用于授权安全意识测评取证，不得用于绩效考核或公开羞辱，并应在报告出具后按策略及时清理。'
    )
  );

  children.push(h2('1.2 演练基本信息'));
  children.push(
    kvTable([
      ['演练名称', report.overview?.name],
      ['显示发件人', report.overview?.sender],
      ['邮件主题', report.overview?.subject],
      ['载体类型', carrier],
      ['目标人数 / 实际送达', `${report.overview?.target_count ?? 0} / ${sent}`],
    ])
  );

  children.push(h2('1.3 服务流程'));
  children.push(bodyPara('邮件钓鱼演练流程定义为如下阶段：', { indent: false }));
  children.push(
    dataTable(
      ['阶段', '说明'],
      (report.process_stages || []).map((s) => [s.name, s.desc])
    )
  );

  children.push(h2('1.4 测试环境与目标'));
  children.push(
    dataTable(
      ['测评目标', '测评人数'],
      [[`${org}约定范围内人员`, report.overview?.target_count ?? sent]]
    )
  );

  children.push(h2('1.5 测评工具'));
  children.push(
    kvTable([
      ['工具名称', vendor],
      ['工具用途', '邮件批量发送、钓鱼页面构建、行为采集、数据分析与报告输出'],
    ])
  );

  // —— 2 ——
  children.push(h1('2. 测试过程详述'));
  children.push(h2('2.1 场景与载体'));
  children.push(
    bodyPara(
      `根据组织沟通场景与热点事件，定制钓鱼邮件主题并完成落地页关联。本场场景主题为「${
        report.overview?.subject || '—'
      }」，载体类型为「${carrier}」，发件伪装为「${report.overview?.sender || '—'}」。`
    )
  );
  children.push(
    dataTable(
      ['载体类型', '送达', '打开率', '点击率', '中招率', '举报率'],
      [
        [
          carrier,
          sent,
          `${st.open_rate ?? 0}%`,
          `${st.click_rate ?? 0}%`,
          `${st.submit_rate ?? 0}%`,
          `${st.report_rate ?? 0}%`,
        ],
      ]
    )
  );

  children.push(h2('2.2 结果收集'));
  children.push(
    mixedPara([
      '本场共发送 ',
      { text: String(sent), bold: true },
      ' 封演练邮件。截止 ',
      report.overview?.finished_at || report.generated_at || '报告生成时',
      '，打开邮件 ',
      { text: String(opened), bold: true },
      ' 人，点击仿冒链接 ',
      { text: String(clicked), bold: true },
      ` 人（占送达 ${clickOfSent}%），提交数据（中招） `,
      { text: String(submitted), bold: true },
      clicked ? ` 人（占点击 ${submitOfClick}%）` : ' 人',
      '，主动举报 ',
      { text: String(reported), bold: true },
      ` 人，完成即时教育 ${st.educated ?? 0} 人，附件下载 ${st.downloaded ?? 0} 人。`,
    ])
  );

  // —— 3 ——
  children.push(h1('3. 统计及分析'));
  children.push(h2('3.1 数据统计'));
  children.push(bodyPara('核心漏斗与转化如下：', { indent: false }));
  if (has('funnel')) {
    children.push(
      dataTable(
        ['阶段', '人数', '占送达'],
        (report.funnel || []).map((r) => [r.stage, r.value, `${r.rate}%`])
      )
    );
  } else {
    children.push(
      dataTable(
        ['指标', '数值'],
        [
          ['送达', sent],
          ['打开', opened],
          ['点击', clicked],
          ['中招', submitted],
          ['举报', reported],
        ]
      )
    );
  }
  children.push(
    mixedPara([
      '易感比例（Phish-prone）为 ',
      { text: `${st.phish_prone_rate ?? 0}%`, bold: true },
      '；韧性因子（举报相对中招）为 ',
      { text: String(st.resilience_factor ?? '—'), bold: true },
      `（${st.resilience_label || '—'}）。对照行业公开基准（基线易感约 ${bm.baseline_ppp ?? 34.3}%），本场易感比例${
        (bm.ppp_vs_baseline ?? 0) <= 0 ? '优于或接近' : '高于'
      }基线。`,
    ])
  );

  if ((report.quadrant || []).length && has('funnel')) {
    children.push(
      bodyPara('行为四象限（是否中招 × 是否举报）用于差异化处置，避免全员同质化复训：', {
        indent: false,
      })
    );
    children.push(
      dataTable(
        ['象限', '人数', '占送达', '处置建议'],
        (report.quadrant || []).map((q) => [q.name, q.count, `${q.rate}%`, q.action])
      )
    );
  }

  if (has('department')) {
    children.push(h2('3.2 部门 / 岗位 / 职级分析'));
    children.push(bodyPara('部门风险对比（含举报维度）：', { indent: false }));
    children.push(
      dataTable(
        ['部门', '送达', '打开', '点击', '中招', '举报', '点击率', '中招率', '举报率'],
        (report.dimensions?.department || []).map((r) => [
          r.name,
          r.sent,
          r.opened,
          r.clicked,
          r.submitted,
          r.reported ?? 0,
          `${r.click_rate}%`,
          `${r.submit_rate}%`,
          `${r.report_rate ?? 0}%`,
        ])
      )
    );
    children.push(bodyPara('岗位维度：', { indent: false }));
    children.push(
      dataTable(
        ['岗位', '送达', '点击', '中招', '点击率', '中招率'],
        (report.dimensions?.position || []).map((r) => [
          r.name,
          r.sent,
          r.clicked,
          r.submitted,
          `${r.click_rate}%`,
          `${r.submit_rate}%`,
        ])
      )
    );
    children.push(bodyPara('职级维度：', { indent: false }));
    children.push(
      dataTable(
        ['职级', '送达', '点击', '中招', '中招率'],
        (report.dimensions?.rank || []).map((r) => [
          labelRank(r.name),
          r.sent,
          r.clicked,
          r.submitted,
          `${r.submit_rate}%`,
        ])
      )
    );
  }

  if (has('device') || has('timeline') || has('geo')) {
    children.push(h2('3.2.1 补充维度'));
    if (has('device')) {
      children.push(bodyPara('设备与网络：', { indent: false }));
      children.push(
        dataTable(
          ['操作系统', '浏览器', '网络', '事件数', '点击', '中招'],
          (report.dimensions?.device || []).map((r) => [
            r.os,
            r.browser,
            r.network_type,
            r.events,
            r.clicks,
            r.submits,
          ])
        )
      );
    }
    if (has('timeline')) {
      children.push(bodyPara('时间分布（按小时）：', { indent: false }));
      children.push(
        dataTable(
          ['时段', '打开', '点击', '中招'],
          (report.dimensions?.timeline || []).map((r) => [r.hour, r.opens, r.clicks, r.submits])
        )
      );
    }
    if (has('geo')) {
      const geo = report.dimensions?.geo?.length
        ? report.dimensions.geo
        : [{ name: '暂无地理扩展数据', events: 0, clicks: 0, submits: 0 }];
      children.push(bodyPara('访问来源（IP 网段）：', { indent: false }));
      children.push(
        dataTable(
          ['来源/网段', '事件数', '点击', '中招'],
          geo.map((r) => [r.name, r.events, r.clicks, r.submits])
        )
      );
    }
  }

  if (has('history')) {
    children.push(h2('3.2.2 历史对比分析'));
    if (report.trend) {
      const t = report.trend;
      children.push(
        dataTable(
          ['指标', `上场（${t.previous_campaign}）`, '本场', '变化（百分点）'],
          [
            ['易感比例', `${t.previous.phish_prone_rate}%`, `${st.phish_prone_rate}%`, t.delta.phish_prone_rate],
            ['点击率', `${t.previous.click_rate}%`, `${st.click_rate}%`, t.delta.click_rate],
            ['中招率', `${t.previous.submit_rate}%`, `${st.submit_rate}%`, t.delta.submit_rate],
            ['举报率', `${t.previous.report_rate}%`, `${st.report_rate}%`, t.delta.report_rate],
          ]
        )
      );
    } else {
      children.push(bodyPara('暂无已结束的历史演练可供对比，建议建立季度基线后持续跟踪趋势。'));
    }
  }

  children.push(h2('3.3 测试结论'));
  children.push(bodyPara('根据本次钓鱼邮件测试结果进行分析，被测人员中：', { indent: false }));
  children.push(
    bullet(
      `${aw.strong?.rate ?? 0}% 的人员${aw.strong?.label || '安全意识较强（未点击链接）'}（${aw.strong?.count ?? 0} 人）`
    )
  );
  children.push(
    bullet(
      `${aw.medium?.rate ?? 0}% 的人员${aw.medium?.label || '安全意识一般（点击后未提交）'}（${aw.medium?.count ?? 0} 人）`
    )
  );
  children.push(
    bullet(
      `${aw.weak?.rate ?? 0}% 的人员${aw.weak?.label || '安全意识薄弱（填写并提交）'}（${aw.weak?.count ?? 0} 人）`
    )
  );
  children.push(
    bodyPara(
      `最高风险部门为「${report.insights?.top_risk_department?.name || '—'}」，最高风险岗位为「${
        report.insights?.top_risk_position?.name || '—'
      }」。重复点击 ${st.repeat_clickers ?? 0} 人。综合风险等级评定为「${report.risk_level || '低'}」。`
    )
  );
  children.push(
    bodyPara('总体来看，建议针对薄弱人群实施差异化培训与复测，并对全体人员保持常态化安全意识教育。')
  );

  // —— 4 ——
  if (has('recommendations')) {
    children.push(h1('4. 总结与建议'));
    children.push(h2('4.1 整改行动（优先）'));
    for (const r of report.recommendations || []) children.push(numbered(r, 'rec'));
    children.push(h2('4.2 钓鱼邮件攻击防范建议'));
    for (const r of report.prevention_tips || []) children.push(numbered(r, 'tips'));
    children.push(h2('4.3 下阶段路线图'));
    for (const r of report.roadmap || []) children.push(numbered(r, 'roadmap'));
    children.push(h2('4.4 培训闭环'));
    children.push(
      bodyPara(
        `已分配培训 ${report.training?.assigned ?? 0} 人，已完成 ${report.training?.completed ?? 0} 人，待完成 ${
          report.training?.pending ?? 0
        } 人，平均分 ${report.training?.avg_score ?? '—'}。`
      )
    );
    if (report.quiz?.taken) {
      children.push(
        bodyPara(
          `落地页即时测验：参与 ${report.quiz.taken} 人，及格率 ${report.quiz.pass_rate}%，均分 ${
            report.quiz.avg_score ?? '—'
          }。`
        )
      );
    }
  }

  // —— 5 ——
  if (!hidePii && has('risk_people')) {
    children.push(h1('5. 附件'));
    children.push(h2('附件1：点击钓鱼链接人员清单'));
    children.push(
      dataTable(
        ['序号', '姓名', '邮箱', '部门', '岗位', '点击时间'],
        (report.appendices?.clickers || []).map((p, i) => [
          i + 1,
          p.name,
          p.email,
          p.department,
          p.position,
          p.clicked_at || '',
        ])
      )
    );
    children.push(h2('附件2：提交数据（中招）人员清单'));
    children.push(
      dataTable(
        ['序号', '姓名', '邮箱', '部门', '岗位', '提交时间'],
        (report.appendices?.submitters || []).map((p, i) => [
          i + 1,
          p.name,
          p.email,
          p.department,
          p.position,
          p.submitted_at || '',
        ])
      )
    );
  }

  children.push(emptyLine(240));
  children.push(
    mixedPara(
      [
        { text: '伦理与使用说明：', bold: true },
        report.ethics_note ||
          '本报告仅用于安全意识提升与风险治理，不得用于绩效考核或公开羞辱；附件名单请按最小必要原则查阅。',
      ],
      { indent: false }
    )
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 300 },
      children: [
        run(
          `— ${docMeta.classification || '受控文件'} · ${docMeta.version || 'V1.0'} · ${vendor} —`,
          { size: 18, color: MUTED }
        ),
      ],
    })
  );

  const document = new Document({
    creator: 'PhishDrill',
    title: reportName,
    description: report.overview?.name || '钓鱼邮件演练正式报告',
    styles: {
      default: {
        document: {
          run: { font: 'Microsoft YaHei', size: 21, color: INK },
          paragraph: { spacing: { after: 120, line: 360, lineRule: 'auto' } },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: 'bullets',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '•',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 420, hanging: 240 } } },
            },
          ],
        },
        {
          reference: 'numbers',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 420, hanging: 240 } } },
            },
          ],
        },
        {
          reference: 'rec',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 420, hanging: 240 } } },
            },
          ],
        },
        {
          reference: 'tips',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 420, hanging: 240 } } },
            },
          ],
        },
        {
          reference: 'roadmap',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 420, hanging: 240 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: convertInchesToTwip(1),
              right: convertInchesToTwip(1),
              bottom: convertInchesToTwip(1),
              left: convertInchesToTwip(1),
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                border: {
                  bottom: { style: BorderStyle.SINGLE, size: 6, color: BRAND, space: 4 },
                },
                spacing: { after: 80 },
                children: [
                  run(`${org} · 钓鱼演练报告（受控）`, { size: 16, color: MUTED }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: {
                  top: { style: BorderStyle.SINGLE, size: 6, color: 'C5D4E0', space: 4 },
                },
                spacing: { before: 80 },
                children: [
                  run(`${vendor}  ·  第 `, { size: 16, color: MUTED }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: 'Microsoft YaHei',
                    size: 16,
                    color: MUTED,
                  }),
                  run(' 页', { size: 16, color: MUTED }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(document);
}
