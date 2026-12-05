/** 문제 오류 신고 (POST /question-reports). 둘러보기도 보낼 수 있음 */
import { API_URL } from "./api";
import { mysqlAuth } from "./auth";
import { AuthApiError } from "./auth-client";

export type ReportReason = "answer" | "explain" | "text";
export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: "answer", label: "정답이 틀려요" },
  { id: "explain", label: "해설이 이상해요" },
  { id: "text", label: "문제 글이 이상해요" },
];

export async function reportQuestion(topicId: string, q: string, reason: ReportReason): Promise<void> {
  const body = { topicId, q, reason };
  if (mysqlAuth.getUserId()) { await mysqlAuth.apiRequest("/question-reports", body, "POST"); return; }
  const res = await fetch(`${API_URL}/question-reports`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new AuthApiError("server_error", res.status);
}
