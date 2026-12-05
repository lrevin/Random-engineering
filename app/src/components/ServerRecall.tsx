import * as Crypto from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { QuestionView } from "@/app/quiz";
import { topicById } from "@/data";
import { clearCachedActivity, finishedTopics, pickedOf, readCachedActivity, saveCachedActivity, type CachedActivity } from "@/lib/activity-cache";
import { useApp } from "@/lib/app-state";
import { authErrorMessage, mysqlAuth } from "@/lib/auth";
import { questDateKey } from "@/lib/quest-time";
import { recallRewards } from "@/lib/recall";
import type { ServerActivity } from "@/lib/reward-types";
import { useRewardStatus } from "@/lib/useRewardStatus";
import { showDialog } from "./Dialog";
import { RecallHome } from "./RecallHome";
import { RecallResult, type RecallRow } from "./RecallResult";
import { Badge, Row } from "./ui";

type Picked = (number | boolean | null)[];
const idsOf = (a: ServerActivity) => [...new Set(a.items.map((x) => x.topicId))];

/**
 * 회원 복습: 고른 주제의 문제를 서버가 내주고, 답은 휴대폰에 먼저 보관한 뒤 다 풀면 서버로 보냄.
 * 고른 주제만 내주지 못하는 예전 서버는 복습할 주제 전부를 한 묶음으로 주므로, 그 안에서 고른 주제만 풀고 묶음을 다 풀었을 때 보냄.
 */
export function ServerRecall({ field, onField }: { field: string | null; onField: (domain: string | null) => void }) {
  const { refreshWallet, questClaims } = useApp();
  const { rewards, error, refresh } = useRewardStatus();
  const owner = mysqlAuth.getUserId();
  const [session, setSession] = useState<CachedActivity | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  /** 풀고 있는 주제 (null = 목록) */
  const [scope, setScope] = useState<string | null>(null);
  const [result, setResult] = useState<{ rows: RecallRow[]; got: number } | null>(null);
  const lock = useRef(false);

  useEffect(() => {
    let alive = true;
    readCachedActivity("recall")
      .then((x) => { if (alive && mysqlAuth.getUserId() === owner) { setSession(x); setReady(true); } })
      .catch(() => { if (alive) setNotice("저장된 진행을 읽지 못했어요. 다시 열어 주세요."); });
    return () => { alive = false; };
  }, [owner]);

  const run = async (task: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setNotice("");
    try { await task(); } catch (e) { setScope(null); setResult(null); setNotice(authErrorMessage(e)); } finally { lock.current = false; setBusy(false); }
  };

  const rowsOf = (a: ServerActivity, picked: Picked, only?: string): RecallRow[] =>
    a.items.flatMap((x, i) => {
      const topic = topicById(x.topicId), answer = picked[i];
      return topic && answer !== null && (!only || x.topicId === only) ? [{ q: x.question, topic, answer }] : [];
    });

  const closed = async (a: ServerActivity, picked: Picked, got: number, only?: string) => {
    await clearCachedActivity("recall");
    setSession(null); setScope(null);
    setResult({ rows: rowsOf(a, picked, only), got });
    await refreshWallet(); await refresh();
  };

  /** 다 푼 답을 서버로 보냄 (같은 답을 다시 보내도 보상은 한 번) */
  const submit = async (a: ServerActivity, picked: Picked, only?: string) => {
    const before = a.wallet.claims;
    const done = await mysqlAuth.completeActivity(a.id, picked as (number | boolean)[]);
    const day = done.wallet.claims.filter((k) => k.startsWith("recall:") && !before.includes(k));
    const got = day.length ? recallRewards(day[0].split(":")[1]).reduce((n, x) => n + (day.includes(x.key) ? x.gears : 0), 0) : 0;
    await closed(done, picked, got, only);
  };

  /** null = 다 풀고 못 보낸 결과 보내기 */
  const start = (topicId: string | null) => run(async () => {
    const issue = async (x: CachedActivity) => {
      await saveCachedActivity(x); setSession(x); // 요청이 실패해도 같은 번호로 다시 보내게
      return x.activity ? mysqlAuth.getActivity(x.activity.id) : mysqlAuth.issueActivity(x.request);
    };
    const fresh = (): CachedActivity => ({ owner: owner!, request: { purpose: "recall", requestId: Crypto.randomUUID(), ...(topicId ? { topicId } : {}) }, answers: [] });
    let x = session ?? fresh();
    let a = await issue(x);
    // 전에 풀다 만 묶음에 이번에 고른 주제가 없으면 접고 새로 받음
    if (a.status === "issued" && topicId && !a.items.some((it) => it.topicId === topicId)) a = await mysqlAuth.abandonActivity(a.id);
    if (a.status === "abandoned") { x = fresh(); a = await issue(x); }
    if (a.status === "completed") return closed(a, a.answers, 0, topicId ?? undefined);
    x = { ...x, activity: a };
    await saveCachedActivity(x); setSession(x);
    const picked = pickedOf(x, a);
    if (picked.every((p) => p !== null)) return submit(a, picked);
    setResult(null); setScope(topicId);
  });

  const own = session?.owner === owner ? session : null;
  const act = own?.activity;
  const picked = own && act ? pickedOf(own, act) : [];
  const inScope = act && scope ? act.items.map((_, i) => i).filter((i) => act.items[i].topicId === scope) : [];
  const at = inScope.find((i) => picked[i] === null);

  const answer = (value: number | boolean) => run(async () => {
    if (!own || !act || at === undefined) return;
    const next = picked.map((p, i) => (i === at ? value : p));
    const x = { ...own, picked: next };
    await saveCachedActivity(x); setSession(x);
    if (next.every((p) => p !== null)) return submit(act, next, scope!);
    if (inScope.every((i) => next[i] !== null)) { setScope(null); setResult({ rows: rowsOf(act, next, scope!), got: 0 }); }
  });

  const doneIds = finishedTopics(own);
  const dueIds = (rewards ? rewards.recall.map((t) => t.topicId) : act ? idsOf(act) : null)?.filter((id) => !doneIds.includes(id)) ?? null;

  if (result) return <RecallResult {...result} dueIds={dueIds ?? []} busy={busy} onNext={(id) => { void start(id); }} onList={() => setResult(null)} />;

  if (act && at !== undefined) {
    const item = act.items[at], topic = topicById(item.topicId);
    return (
      <QuestionView
        key={`${act.id}:${at}`}
        q={item.question}
        index={inScope.filter((i) => picked[i] !== null).length}
        count={inScope.length}
        topicId={item.topicId}
        topicName={topic?.ko ?? item.topicId}
        badges={<Row gap={6}><Badge label="복습" tone="navy" />{topic && <Badge label={topic.categoryName} />}</Row>}
        saving={busy}
        onQuit={() => showDialog({
          icon: "door", title: "목록으로 나갈까요?", message: "다른 주제를 시작하면 지금 푼 답은 사라져요.",
          buttons: [{ text: "계속 풀기", style: "cancel" }, { text: "나가기", onPress: () => setScope(null) }],
        })}
        onNext={(a) => { void answer(a); }}
      />
    );
  }

  return (
    <RecallHome
      topicIds={dueIds}
      field={field}
      onField={onField}
      unsent={!!act && picked.every((p) => p !== null)}
      day={rewards?.day ?? questDateKey()}
      claims={questClaims}
      busy={!ready || busy}
      notice={notice || (rewards ? "" : error)}
      onRetry={() => { setNotice(""); void refresh(); }}
      onStart={(id) => { void start(id); }}
    />
  );
}
