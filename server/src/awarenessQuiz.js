/** 落地页提交后 · 现场钓鱼邮件安全意识测验（服务端判分） */
export const AWARENESS_QUIZ = [
  {
    id: 'q1',
    q: '收到「账号即将过期，请立即登录验证」的邮件时，最稳妥的做法是？',
    options: [
      '点击邮件内链接尽快登录，避免账号被锁',
      '通过官方入口或书签自行打开系统，再核对是否真有通知',
      '把账号密码回复给发件人以便对方协助处理',
      '转发同事帮忙点击验证',
    ],
    answer: 1,
  },
  {
    id: 'q2',
    q: '如何快速识别仿冒发件人？',
    options: [
      '显示名是「信息技术部」就一定真实',
      '只需看邮件主题是否紧急',
      '核对完整发件域名，警惕形近字、额外子域或陌生域名',
      '只要有公司 Logo 就是官方邮件',
    ],
    answer: 2,
  },
  {
    id: 'q3',
    q: '在不明网页中被要求输入企业账号密码时，应当？',
    options: [
      '先提交再观察页面是否跳转成功',
      '使用弱密码试一下风险',
      '停止输入，关闭页面，并向安全/IT 举报',
      '用个人邮箱密码代替企业密码提交',
    ],
    answer: 2,
  },
  {
    id: 'q4',
    q: '涉及转账、改密、紧急审批的邮件，正确流程是？',
    options: [
      '按邮件要求立刻办理，以免延误业务',
      '电话向本人或既定审批渠道二次确认后再处理',
      '在邮件里回复「已处理」即可',
      '让实习生代为点击链接完成',
    ],
    answer: 1,
  },
  {
    id: 'q5',
    q: '发现可疑钓鱼邮件后，推荐的第一动作是？',
    options: [
      '先点开链接确认是不是假的',
      '直接删除且不告知任何人',
      '使用公司举报入口/插件上报，并保留原邮件',
      '把完整邮件转发给所有同事「提醒」',
    ],
    answer: 2,
  },
];

export const AWARENESS_PASS_SCORE = 60;

export function quizPublic() {
  return AWARENESS_QUIZ.map(({ id, q, options }) => ({ id, q, options }));
}

export function scoreAwarenessQuiz(answers = []) {
  const total = AWARENESS_QUIZ.length;
  let correct = 0;
  const detail = AWARENESS_QUIZ.map((item, i) => {
    const chosen = Number(answers[i]);
    const ok = chosen === item.answer;
    if (ok) correct += 1;
    return { id: item.id, chosen: Number.isFinite(chosen) ? chosen : -1, correct: item.answer, ok };
  });
  const score = total ? Math.round((correct / total) * 100) : 0;
  const passed = score >= AWARENESS_PASS_SCORE;
  return { score, correct, total, passed, pass_score: AWARENESS_PASS_SCORE, detail };
}
