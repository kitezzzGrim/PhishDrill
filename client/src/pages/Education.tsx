import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiUrl } from '../lib/api';

type QuizQ = { id: string; q: string; options: string[] };
type QuizResult = {
  score: number;
  correct: number;
  total: number;
  passed: boolean;
  pass_score: number;
  detail?: { id: string; chosen: number; correct: number; ok: boolean }[];
};

export default function Education() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const recalled = params.get('recalled') === '1';
  const nextUrl = params.get('next') || '';

  const [step, setStep] = useState<'tips' | 'quiz' | 'result'>('tips');
  const [questions, setQuestions] = useState<QuizQ[]>([]);
  const [passScore, setPassScore] = useState(60);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [reported, setReported] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadErr, setLoadErr] = useState('');

  const tips = useMemo(
    () => [
      '核对发件人域名是否与官方一致，警惕形近字仿冒。',
      '不要在邮件正文或不明页面直接填写账号密码。',
      '涉及转账、改密、紧急审批，务必电话向本人二次确认。',
      '悬停查看真实链接；发现可疑邮件立即举报。',
    ],
    []
  );

  useEffect(() => {
    if (!token) {
      setLoadErr('缺少演练令牌，仍可浏览要点，但无法提交成绩。');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(apiUrl(`/api/track/quiz?token=${encodeURIComponent(token)}`));
        const data = await res.json();
        if (cancelled) return;
        if (data.code !== 0) throw new Error(data.message || '加载测验失败');
        const qs: QuizQ[] = data.data?.questions || [];
        setQuestions(qs);
        setAnswers(Array(qs.length).fill(-1));
        setPassScore(data.data?.pass_score || 60);
        const nm = data.data?.template_name || data.data?.campaign_name;
        if (nm) document.title = nm;
        if (data.data?.prior) {
          setResult({
            score: data.data.prior.score,
            correct: 0,
            total: qs.length,
            passed: !!data.data.prior.passed,
            pass_score: data.data?.pass_score || 60,
          });
          setStep('result');
          setMsg('您此前已完成本次现场测验，成绩已在演练后台。');
        }
      } catch (e: any) {
        if (!cancelled) setLoadErr(e.message || '加载测验失败');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function submitQuiz() {
    if (!token) {
      setMsg('缺少令牌，无法回传成绩');
      return;
    }
    if (answers.some((a) => a < 0)) {
      setMsg('请完成全部 5 道单选题后再提交');
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      const res = await fetch(apiUrl('/api/track/quiz'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, answers }),
      });
      const data = await res.json();
      if (data.code !== 0) throw new Error(data.message || '提交失败');
      setResult(data.data);
      setStep('result');
      setMsg(data.message || '成绩已回传演练后台');
    } catch (e: any) {
      setMsg(e.message || '提交失败');
    } finally {
      setBusy(false);
    }
  }

  async function reportMail() {
    setBusy(true);
    try {
      const res = await fetch(apiUrl('/api/track/report'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          subject: '演练现场举报',
          body: `education-quiz report token=${token}`,
          source: 'education',
        }),
      });
      const data = await res.json();
      if (data.code !== 0) throw new Error(data.message || '举报失败');
      setReported(true);
      setMsg(data.message || '已记录举报');
    } catch (e: any) {
      setMsg(e.message || '举报失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-20 top-10 h-72 w-72 rounded-full bg-mint-500/15 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(15,23,42,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.04)_1px,transparent_1px)] bg-[size:56px_56px]" />
      </div>
      <div className="tech-frame relative w-full max-w-2xl p-6 shadow-glow animate-fade-up sm:p-8">
        <div className="rounded-xl border border-red-400/25 bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-200">
          {recalled ? '【演练页面已回收】' : '【本次为安全演练】'} 您刚才填写/提交的是钓鱼演练内容
        </div>

        {step === 'tips' && (
          <>
            <h1 className="mt-5 font-display text-2xl font-bold text-mint-300">钓鱼邮件演练复盘测验</h1>
            <p className="mt-2 text-sm leading-relaxed text-sand-200/70">
              请先阅读要点，随后完成 5 道单选题。提交后系统自动打分，并将成绩回传演练后台。
            </p>
            <ul className="mt-6 space-y-3 text-sm text-sand-100">
              {tips.map((t) => (
                <li
                  key={t}
                  className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-4 py-3 leading-relaxed"
                >
                  {t}
                </li>
              ))}
            </ul>
            {loadErr && <div className="alert-warn mt-4">{loadErr}</div>}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                className="btn-primary flex-1"
                disabled={!!loadErr && !questions.length}
                onClick={() => setStep('quiz')}
              >
                开始测验（5 题）
              </button>
              <button className="btn-ghost flex-1" onClick={reportMail} disabled={reported || busy}>
                {reported ? '已记录正确识别' : '举报可疑邮件'}
              </button>
            </div>
          </>
        )}

        {step === 'quiz' && (
          <>
            <div className="mt-5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-mint-400/80">
                  Drill Quiz
                </div>
                <h1 className="mt-1 font-display text-xl font-bold text-sand-50 sm:text-2xl">
                  现场单选题测验
                </h1>
              </div>
              <span className="badge-mint">及格线 {passScore} 分</span>
            </div>
            <div className="mt-5 space-y-4">
              {questions.map((q, i) => (
                <div key={q.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                  <div className="text-sm font-medium text-sand-50">
                    {i + 1}. {q.q}
                  </div>
                  <div className="mt-3 space-y-2">
                    {q.options.map((opt, oi) => (
                      <label
                        key={oi}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm transition ${
                          answers[i] === oi
                            ? 'border-mint-500/40 bg-mint-500/10 text-mint-100'
                            : 'border-white/[0.06] text-sand-200/80 hover:border-white/15'
                        }`}
                      >
                        <input
                          type="radio"
                          className="mt-0.5 accent-mint-400"
                          name={`q${i}`}
                          checked={answers[i] === oi}
                          onChange={() => {
                            const next = [...answers];
                            next[i] = oi;
                            setAnswers(next);
                          }}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {msg && <div className="alert-warn mt-4">{msg}</div>}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button className="btn-ghost flex-1" onClick={() => setStep('tips')} disabled={busy}>
                返回要点
              </button>
              <button className="btn-primary flex-1" onClick={submitQuiz} disabled={busy}>
                {busy ? '提交判分中…' : '提交并查看成绩'}
              </button>
            </div>
          </>
        )}

        {step === 'result' && result && (
          <>
            <h1 className="mt-5 font-display text-2xl font-bold text-mint-300">测验结果</h1>
            <div
              className={`mt-4 rounded-2xl border px-5 py-5 ${
                result.passed
                  ? 'border-mint-500/30 bg-mint-500/10'
                  : 'border-amber-400/30 bg-amber-500/10'
              }`}
            >
              <div className="font-display text-3xl font-semibold tabular-nums text-sand-50">
                {result.score}
                <span className="ml-1 text-base font-normal text-sand-200/50">分</span>
              </div>
              <p className="mt-2 text-sm text-sand-200/70">
                答对 {result.correct || '—'} / {result.total || 5} · 及格线 {result.pass_score} 分 ·{' '}
                {result.passed ? '已通过' : '未通过，建议复习要点后加强识别'}
              </p>
              <p className="mt-2 text-xs text-mint-300/90">成绩已回传演练后台，管理员可在演练详情中查看。</p>
            </div>
            {result.detail?.length ? (
              <div className="mt-4 space-y-2">
                {result.detail.map((d, i) => (
                  <div
                    key={d.id}
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      d.ok
                        ? 'border-mint-500/20 bg-mint-500/5 text-mint-200'
                        : 'border-red-400/20 bg-red-500/5 text-red-200'
                    }`}
                  >
                    第 {i + 1} 题：{d.ok ? '正确' : '错误'}
                    {!d.ok && questions[i] ? ` · 参考选项：${questions[i].options[d.correct]}` : ''}
                  </div>
                ))}
              </div>
            ) : null}
            {msg && <div className="alert-ok mt-4">{msg}</div>}
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button className="btn-ghost flex-1" onClick={reportMail} disabled={reported || busy}>
                {reported ? '已记录正确识别' : '举报可疑邮件'}
              </button>
              <Link className="btn-ghost flex-1 justify-center text-center" to={`/report?token=${token}`}>
                打开完整举报页
              </Link>
            </div>
            {nextUrl && (
              <a
                className="btn-primary mt-3 flex w-full justify-center"
                href={nextUrl}
                target="_blank"
                rel="noreferrer"
              >
                继续前往目标页面
              </a>
            )}
            {!result.passed && (
              <button
                className="btn-ghost mt-3 w-full"
                onClick={() => {
                  setStep('quiz');
                  setResult(null);
                  setAnswers(Array(questions.length).fill(-1));
                  setMsg('');
                }}
              >
                重新作答
              </button>
            )}
          </>
        )}

        <p className="mt-5 text-xs text-sand-200/40">
          提示：生产环境可部署 Outlook 举报插件，将邮件一键推送到 `/api/track/report`。
        </p>
      </div>
    </div>
  );
}
