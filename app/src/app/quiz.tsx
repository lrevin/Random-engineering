import * as Crypto from "expo-crypto";
import {mysqlAuth,authErrorMessage,isConnectionFailure} from "@/lib/auth";
import {AuthApiError} from "@/lib/auth-client";
import * as Haptics from "expo-haptics";
import { Redirect, router } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Badge, Btn, levelTone, Row, T, tap } from "@/components/ui";
import { levelText, topicById } from "@/data";
import { useApp } from "@/lib/app-state";
import { confirmQuit } from "@/lib/confirm";
import { answerText, loadQuiz, loadOfflineQuiz, type QuizQuestion } from "@/lib/quiz";
import { boostActive } from "@/lib/booster";
import { changeGuestItem, useItems } from "@/lib/items";
import { calcRp, domainMastery, userLevel } from "@/lib/rank";
import { sfx } from "@/lib/sfx";
import { calcStreak, DAILY_XP_STUDY_LIMIT, dailyXpDone } from "@/lib/stats";
import type { WrongAnswer } from "@/lib/types";
import { radius, raised, screenBg, shadow, useColors } from "@/theme";
import { Icon } from "@/components/Icon";
import { Explain } from "@/components/Explain";
import { ArrangeBoard } from "@/components/ArrangeBoard";

export const isCorrect = (q: QuizQuestion, a: number | boolean | undefined) => a !== undefined && a === q.answer;
export { answerText };

export default function Quiz() {
  const { active } = useApp();
  if (!active || active.stage !== "quiz") return <Redirect href="/" />;
  return <QuizInner />;
}

function QuizInner() {
  const { mode, active, setActive, records, addRecord, xp, keptDays, spendHint, walletBusy, walletNotice } = useApp();
  const hints = useItems()?.hint ?? 0;
  const [hintFailed, setHintFailed] = useState(false);
  const c = useColors();
  const a = active!;
  const topic = topicById(a.topicId);
  const quiz = a.quiz;
  const attemptId=useRef(a.serverAttemptId??a.localRecordId??Crypto.randomUUID());
  const [failed, setFailed] = useState(false);
  const [canGoOffline,setCanGoOffline]=useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const leavingRef = useRef(false);
  const pendingLoad = useRef<Promise<unknown> | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef=useRef(false);
  const [saveError,setSaveError]=useState("");

  // 문제 불러오기 (처음 한 번)
  useEffect(() => {
    if (quiz || !topic) return;
    let alive = true;
    const current = () => alive && !leavingRef.current;
    const update = (change: (session: NonNullable<typeof active>) => NonNullable<typeof active>) => {
      if (current()) setActive(x => x?.startedAt === a.startedAt && x.topicId === a.topicId ? change(x) : x);
    };
    const load=async()=>{
      if(a.offlineStudy)return loadOfflineQuiz(topic);
      if(mode==='user'&&a.quizOnly){
        // 이전 앱에서 완료 ID를 물려받은 재풀이도 새 ID로 복구한다.
        if(a.serverAttemptId && a.serverTracking){
          const prior=await mysqlAuth.getActivity(attemptId.current);
          if(!current())return null;
          if(prior.status!=='issued')attemptId.current=Crypto.randomUUID();
        }
        const id=attemptId.current;
        update(x=>({...x,serverAttemptId:id,serverTracking:false,serverPendingEvent:undefined}));
        await mysqlAuth.issueActivity({requestId:id,purpose:'study',topicId:topic.id,studySec:0});
        if(!current())return null;
        const value=await mysqlAuth.activityEvent(id,'quiz',id);
        if(!current())return null;
        if(!value.items.length)throw new AuthApiError('questions_unavailable',409);
        update(x=>({...x,serverTracking:true}));
        return {source:value.items.some(i=>i.question.src==='ai')?'ai' as const:value.items.some(i=>i.question.src==='offline')?'offline' as const:'bank' as const,questions:value.items.map(i=>i.question)};
      }
      return loadQuiz(topic);
    };
    const task=load()
      .then((set) => {
        if (!current() || !set) return;
        update(x=>({...x,localRecordId:x.localRecordId??attemptId.current,quiz:{source:set.source,questions:set.questions,answers:[]}}));
      })
      .catch(error => { if(current()){setLoadError(authErrorMessage(error));setCanGoOffline(isConnectionFailure(error));setFailed(true);} });
    pendingLoad.current=task;
    return () => { alive = false; };
  // 학습별 최초 로딩은 UUID를 보존하며 실행한다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz, topic, setActive, loadVersion]);

  const quit = () => confirmQuit(() => {
    if(leavingRef.current)return;
    leavingRef.current=true;setLeaving(true);setLoadError("");
    void (async()=>{
      // 발급 요청이 끝난 뒤 취소해야 늦게 생성된 시도가 서버에 남지 않는다.
      await pendingLoad.current;
      if(mode==='user'&&!a.offlineStudy&&(a.quizOnly||a.serverAttemptId)){
        try{await mysqlAuth.abandonActivity(attemptId.current);}
        catch(error){if(!(error instanceof AuthApiError && error.status===404))throw error;}
      }
      setActive(x=>x?.startedAt===a.startedAt && x.topicId===a.topicId?null:x);
      router.replace("/home");
    })().catch(error=>{leavingRef.current=false;setLeaving(false);setLoadError(authErrorMessage(error));setFailed(true);});
  });

  if (!topic) return null;

  if (!quiz) {
    return (
      <SafeAreaView style={{ flex: 1, ...screenBg(c), alignItems: "center", justifyContent: "center", gap: 14, padding: 24 }}>
        {failed ? (
          <>
            <T size={18} weight="semibold" center>{loadError || "문제를 불러오지 못했어요."}</T>
            {canGoOffline&&<Btn title="내장 문제로 오프라인 풀이" disabled={leaving} onPress={()=>{
              attemptId.current=Crypto.randomUUID();
              setActive(x=>x?{...x,offlineStudy:true,localRecordId:attemptId.current,serverAttemptId:undefined,serverTracking:false,serverPendingEvent:undefined}:x);
              setFailed(false);setLoadError("");setLoadVersion(x=>x+1);
            }}/>}
            <Btn title="다시 시도" variant="primary" disabled={leaving} onPress={() => { setFailed(false); setLoadError(""); setLoadVersion(x=>x+1); }} />
          </>
        ) : (
          <>
            <ActivityIndicator size="large" color={c.accent} />
            <T size={17} weight="semibold" center>“{topic.ko}” 퀴즈를 준비하고 있어요</T>
            <T size={14} color="muted" center>문제와 답안을 확인하고 있어요.</T>
          </>
        )}
        <Btn title={leaving ? "진행 상태 정리 중…" : "그만두고 홈으로"} disabled={leaving} onPress={quit} />
      </SafeAreaView>
    );
  }

  const idx = quiz.answers.length < quiz.questions.length ? quiz.answers.length : quiz.questions.length - 1;
  const q = quiz.questions[idx];

  const finish = async (answers: (number | boolean)[]) => {
    if (savingRef.current) return;
    savingRef.current=true;setSaving(true);setSaveError("");
    setActive(x=>x?.quiz?{...x,quiz:{...x.quiz,answers}}:x);
    const total = quiz.questions.length;
    const score = quiz.questions.filter((qq, i) => isCorrect(qq, answers[i])).length;
    const wrong: WrongAnswer[] = quiz.questions
      .filter((qq, i) => !isCorrect(qq, answers[i]))
      .map((qq) => ({ q: qq.q, answer: answerText(qq), explain: qq.explain }));
    const before = calcStreak(records, new Date(), keptDays);
    const streak = before.today ? before.streak : before.streak + 1;
    const priorAttempts = records.filter((r) => r.topicId === topic.id).length;
    const rp = calcRp({ topic, correct: score, total, priorAttempts, streak });
    // 경험치 2배 부스터가 켜져 있으면 받은 경험치만큼 한 번 더
    if (boostActive() && rp.total > 0) {
      rp.parts.push({ label: "경험치 2배 부스터", value: rp.total });
      rp.total *= 2;
    }
    if (dailyXpDone(records)) {
      rp.total = 0;
      rp.parts = [{ label: `오늘 ${DAILY_XP_STUDY_LIMIT}판 모두 받았어요`, value: 0 }];
    }
    const rpBefore = xp;
    const topicBefore = domainMastery(topic.domain, records);
    // 서버 발급 문제는 원래 ID, 내장 문제는 학습에 고정한 별도 ID를 사용한다.
    const recordId=a.serverTracking?a.serverAttemptId:(a.localRecordId??attemptId.current);
    setActive(x=>x?{...x,localRecordId:recordId}:x);
    try {
    const rec = await addRecord({
      attemptId:recordId,
      topicId: topic.id, topicKo: topic.ko, domain: topic.domain, category: topic.category, level: topic.level,
      items: quiz.questions.map((question,i)=>({question,answer:answers[i]??null})),
      memo: a.memo, score, total, rp: rp.total, wrong, studySec: a.quizOnly ? 0 : a.studyUsed, quizSource: quiz.source,
    });
    const topicAfter = domainMastery(topic.domain, [...records, rec]);
    setActive((x) => x ? {
      ...x, stage: "result", quiz: { ...quiz, answers },
      result: {
        recordId: rec.id, score:rec.score, total:rec.total, rp: rec.rp, parts: rec.xpParts ?? rp.parts, streak: rec.streak ?? streak,
        userLevelBefore: userLevel(rpBefore).level, userLevelAfter: userLevel(rpBefore + rec.rp).level,
        topicTierBefore: topicBefore.index, topicTierAfter: topicAfter.index,
      },
    } : x);
    router.replace("/result");
    } catch(error) {
      setSaveError(authErrorMessage(error)+' 완료 기록을 저장하지 못했어요. 화면을 닫지 말고 다시 시도해 주세요.');
    } finally {savingRef.current=false;setSaving(false);}
  };

  /** 힌트권 1개로 이 문제의 틀린 보기 2개를 지움 (앱을 껐다 켜도 남게 진행 상태에 저장) */
  const askHint = async () => {
    if (q.type !== "mc" || quiz.hidden?.[idx]) return;
    setHintFailed(false);
    if (mode === "user") { if (!await spendHint()) { setHintFailed(true); return; } }
    else changeGuestItem("hint", -1);
    const wrong = q.choices.map((_, i) => i).filter((i) => i !== q.answer);
    wrong.splice(Math.floor(Math.random() * wrong.length), 1);
    setActive((x) => (x?.quiz ? { ...x, quiz: { ...x.quiz, hidden: { ...x.quiz.hidden, [idx]: wrong } } } : x));
  };

  return <QuestionView
    key={idx}
    hint={{ count: hints, hidden: quiz.hidden?.[idx], busy: walletBusy, notice: hintFailed ? walletNotice : "", onUse: () => { void askHint(); } }}
    q={q}
    index={idx}
    count={quiz.questions.length}
    topicId={topic.id}
    topicName={topic.ko}
    badges={<Row gap={6}><Badge label={topic.categoryName} /><Badge label={levelText(topic.lv)} tone={levelTone(topic.level)} />{!!saveError&&<T color="accent">{saveError}</T>}</Row>}
    saving={saving}
    onQuit={quit}
    onNext={(answer) => {
      const answers = quiz.answers.length>=quiz.questions.length?quiz.answers:[...quiz.answers, answer];
      if (answers.length >= quiz.questions.length) finish(answers);
      else setActive((x) => (x && x.quiz ? { ...x, quiz: { ...x.quiz, answers } } : x));
    }}
  />;
}

export function QuestionView({ q, index, count, topicId, topicName, badges, saving, onQuit, onNext, hint }: {
  q: QuizQuestion; index: number; count: number; topicId: string; topicName: string;
  badges: ReactNode; saving: boolean;
  onQuit: () => void; onNext: (answer: number | boolean) => void;
  /** 힌트권 (공부 퀴즈에서만): 남은 개수 · 이 문제에서 지운 보기 */
  hint?: { count: number; hidden?: number[]; busy: boolean; notice: string; onUse: () => void };
}) {
  const c = useColors();
  const [picked, setPicked] = useState<number | boolean | null>(null);
  const answered = picked !== null;
  const correct = answered && picked === q.answer;

  const choose = (v: number | boolean) => {
    if (answered) return;
    setPicked(v);
    sfx(v === q.answer ? "correct" : "wrong");
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(v === q.answer ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
  };

  const optionStyle = (isThis: boolean, isAnswer: boolean) => {
    let border = c.line2, bg = c.paper, edge = c.paperEdge;
    if (answered && isAnswer) { border = c.success; bg = c.successSoft; edge = c.successDeep; }
    else if (answered && isThis) { border = c.accent; bg = c.accentSoft; edge = c.accentDeep; }
    return { borderColor: border, backgroundColor: bg, edge };
  };

  return (
    <SafeAreaView style={{ flex: 1, ...screenBg(c) }} edges={["top", "bottom"]}>
      {/* 상단: 닫기 + 진행 막대 */}
      <Row gap={12} style={{ paddingHorizontal: 20, paddingTop: 8, flexWrap: "nowrap" }}>
        <Pressable onPress={onQuit} hitSlop={10} accessibilityRole="button" accessibilityLabel="그만두기">
          <Icon name="close" size={22} color={c.muted} />
        </Pressable>
        <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: c.chip, overflow: "hidden" }}>
          <View style={{ width: `${((index + (answered ? 1 : 0)) / count) * 100}%`, height: "100%", backgroundColor: c.success, borderRadius: 6 }} />
        </View>
        <T size={14} weight="semibold" color="ink2">{index + 1}/{count}</T>
      </Row>

      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        <View style={{ gap: 6 }}>
          {badges}
          <T size={13} color="muted">
            {topicName} · {{ mc: "4지선다", ox: "O / X", order: "순서 맞추기", match: "짝 맞추기" }[q.type]}
            {q.src === "ai" ? " · AI 출제" : q.src === "bank" ? " · 기본 문제" : ""}
          </T>
          {q.src === "offline" && <T size={12} color="accent">연습 문제예요 (퀴즈 AI에 연결되면 새 문제로 바뀌어요)</T>}
        </View>
        {/* 짝 맞추기: 괄호 속 용어 목록은 아래 칸과 같아서 뺌 */}
        <T size={21} weight="bold" style={{ lineHeight: 31 }}>{q.type === "match" ? q.q.split("? (")[0] + "?" : q.q}</T>

        {hint && q.type === "mc" && (hint.hidden || hint.count > 0) ? (
          <Btn title={`힌트 ${hint.count}`} size="sm" icon={<Icon name="bulb" size={20} />} loading={hint.busy} disabled={answered || !!hint.hidden} onPress={hint.onUse} style={{ alignSelf: "flex-end" }} />
        ) : null}
        {hint?.notice ? <T size={13} color="accent">{hint.notice}</T> : null}

        {q.type === "order" || q.type === "match" ? (
          <ArrangeBoard q={q} picked={picked as number | null} onSubmit={choose} />
        ) : q.type === "mc" ? (
          <View style={{ gap: 10 }}>
            {q.choices.map((ch, i) => (
              <Pressable
                key={i}
                accessibilityRole="radio"
                disabled={!!hint?.hidden?.includes(i)}
                accessibilityState={{ selected: picked === i, disabled: answered || !!hint?.hidden?.includes(i) }}
                onPress={() => { tap(); choose(i); }}
                style={({ pressed }) => {
                  const { edge, ...o } = optionStyle(picked === i, i === q.answer);
                  const down = pressed && !answered;
                  return {
                    flexDirection: "row", gap: 12, alignItems: "center", padding: 16, borderRadius: radius.lg,
                    borderWidth: 2, ...o, ...raised(edge, down, 5), ...(!down ? shadow(c, 1) : null), ...(hint?.hidden?.includes(i) ? { opacity: 0.3 } : null),
                  };
                }}
              >
                <View style={{ width: 30, height: 30, borderRadius: 9, borderWidth: 1.5, borderBottomWidth: 3, borderColor: c.line2, backgroundColor: c.bg, alignItems: "center", justifyContent: "center" }}>
                  <T size={14} weight="bold" color="ink2">{i + 1}</T>
                </View>
                <T size={16} style={{ flex: 1 }}>{ch}</T>
              </Pressable>
            ))}
          </View>
        ) : (
          <Row gap={12} style={{ flexWrap: "nowrap" }}>
            {[true, false].map((v) => (
              <Pressable
                key={String(v)}
                accessibilityRole="radio"
                accessibilityLabel={v ? "O 맞다" : "X 틀리다"}
                accessibilityState={{ selected: picked === v, disabled: answered }}
                onPress={() => { tap(); choose(v); }}
                style={({ pressed }) => {
                  const { edge, ...o } = optionStyle(picked === v, v === q.answer);
                  const down = pressed && !answered;
                  return {
                    flex: 1, aspectRatio: 1.2, borderRadius: radius.lg, borderWidth: 2, alignItems: "center", justifyContent: "center",
                    ...o, ...raised(edge, down, 6), ...(!down ? shadow(c, 1) : null),
                  };
                }}
              >
                <T size={56} weight="bold" style={{ lineHeight: 66, color: v ? c.success : c.accent }}>{v ? "O" : "X"}</T>
              </Pressable>
            ))}
          </Row>
        )}
      </ScrollView>

      {/* 하단 피드백 (듀오링고식) */}
      {answered && (
        <View style={{ padding: 20, gap: 10, backgroundColor: correct ? c.successSoft : c.accentSoft, borderTopWidth: 2, borderTopColor: correct ? c.success : c.accent, boxShadow: `0px -4px 12px ${c.shadow}` }}>
          <Row gap={8} style={{ flexWrap: "nowrap" }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: correct ? c.success : c.accent }}>
              <Icon name={correct ? "check" : "close"} size={16} color="#ffffff" />
            </View>
            <T size={18} weight="bold" color={correct ? "success" : "accent"} style={{ flex: 1 }}>{correct ? "정답이에요!" : q.type === "mc" || q.type === "ox" ? `아쉬워요. 정답: ${answerText(q)}` : "아쉬워요. 바르게 놓으면 이래요"}</T>
          </Row>
          <Explain topicId={topicId} q={q.q} text={q.explain} size={15} />
          <Btn
            title={index + 1 >= count ? "결과 보기" : "다음 문제"}
            variant={correct ? "primary" : "accent"}
            size="lg"
            loading={saving}
            onPress={() => onNext(picked!)}
          />
        </View>
      )}
    </SafeAreaView>
  );
}
