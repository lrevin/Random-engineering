import { router } from "expo-router";
import { showDialog } from "@/components/Dialog";
import type { Topic } from "@/data";
import { useApp } from "./app-state";
import { studyMinutesFor } from "./economy";
import { prefetchQuiz } from "./quiz";

/** 고른 주제로 바로 공부 시작. 진행 중인 주제가 있으면 안내만 하고 false */
export function useStartTopic() {
  const { prefs, premium, active, setActive } = useApp();
  return (t: Topic): boolean => {
    if (active) {
      showDialog({ icon: "hourglass", title: "진행 중인 주제가 있어요", message: "먼저 끝내거나 그만둔 뒤 시작할 수 있어요." });
      return false;
    }
    const min = studyMinutesFor(prefs.studyMinutes, premium);
    prefetchQuiz(t);
    setActive({
      topicId: t.id, stage: "study", memo: "",
      studyTotal: min * 60, studyLeft: min * 60, studyUsed: 0,
      quizOnly: false, quiz: null, result: null, startedAt: new Date().toISOString(), endAt: null,
    });
    router.replace("/study");
    return true;
  };
}
