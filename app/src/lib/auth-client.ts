import type {ServerActivity,RewardStatus} from "./reward-types";
import type { StudyRecord } from "./types";
export interface MemberAssets {
 examTickets:number; examUsageDate:string|null; examFreeUsed:number; boostUntil:string|null;
 ownedSkins:string[]; ownedTitles:string[]; activeSkin:string; activeTitle:string|null;
}
export interface WalletState {
 assets?: MemberAssets;
 balance: number; revision: string; claims: string[];
 /** 오늘 서버가 확인해 지급한 광고 보상 횟수 (AdMob SSV) */
 adsToday?: number;
 state: {freezes: number; boughtTickets: number; freeTickets: number; month: string; premium: boolean; keptDays: string[]; premiumTickets?: number; premiumUntil?: string | null;
  /** 하나씩 쓰는 아이템 개수 (예전 서버에는 없음) */
  reviewTickets?: number; hints?: number; battleShields?: number};
}
export interface AuthSession {
  accessToken: string; refreshToken: string; expiresAt: number;
  /** hasPassword: 이메일로 가입해 비밀번호가 있는 계정인지 (예전 서버에는 없음) */
  user: { id: string; email: string | null; hasPassword?: boolean };
}
export interface AccountProfile {
  nickname: string; interests: string[]; level: 0 | 1 | 2 | 3;
  studyMinutes: number; reminderEnabled: boolean; reminderTime: string;
}
export interface SessionStorage {
  read(): Promise<string | null>; write(value: string): Promise<void>; remove(): Promise<void>;
}
export class AuthApiError extends Error {
  constructor(public code: string, public status = 0, public details: {record?: StudyRecord} = {}) { super(code); }
}
/** Pure client; platform token storage is injected. */
export function createAuthClient(url: string, storage: SessionStorage, fetcher: typeof fetch = fetch) {
  let session: AuthSession | null = null, epoch = 0;
  /** 마지막 로그인이 탈퇴 신청을 철회했는지 (한 번 읽으면 지워짐) */
  let restoredFlag = false;
  let refreshTask: Promise<AuthSession> | null = null;
  let writes = Promise.resolve();
  const listeners = new Set<(value: AuthSession | null) => void>();
  async function commit(value: AuthSession | null, expected = epoch) {
    if (expected !== epoch) throw new AuthApiError("session_changed");
    session = value;
    const write = writes.catch(() => {}).then(() => value ? storage.write(JSON.stringify(value)) : storage.remove());
    writes = write;
    await write;
    if (expected === epoch) for (const listener of listeners) listener(value);
  }
  async function request(path: string, body?: unknown, token?: string, method?: "GET" | "POST" | "PUT" | "DELETE", timeoutMs = 10000) {
    const ctrl = new AbortController(), timeout = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const response = await fetcher(`${url}${path}`, {
        method: method ?? (body === undefined ? "GET" : "POST"),
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl.signal,
      });
      if (response.status === 204) return null;
      const data = await response.json();
      if (!response.ok) throw new AuthApiError(typeof data?.error === "string" ? data.error : "server_error", response.status, data);
      return data;
    } catch (error) {
      if (error instanceof AuthApiError) throw error;
      throw new AuthApiError("network_error");
    } finally { clearTimeout(timeout); }
  }
  function parse(data: { accessToken?: unknown; refreshToken?: unknown; expiresIn?: unknown; user?: AuthSession["user"]; restored?: unknown }): AuthSession {
    if (data?.restored === true) restoredFlag = true;
    if (typeof data?.accessToken !== "string" || typeof data.refreshToken !== "string" || typeof data.expiresIn !== "number" ||
      data.expiresIn <= 0 || typeof data.user?.id !== "string") throw new AuthApiError("invalid_response");
    return { accessToken: data.accessToken, refreshToken: data.refreshToken, expiresAt: Date.now() + data.expiresIn * 1000, user: data.user };
  }
  async function refresh() {
    if (refreshTask) return refreshTask;
    const current = session, version = epoch;
    if (!current) throw new AuthApiError("unauthorized", 401);
    refreshTask = (async () => {
      try {
        const next = parse(await request("/auth/refresh", { refreshToken: current.refreshToken }));
        await commit(next, version); return next;
      } catch (error) {
        if (version === epoch && error instanceof AuthApiError && error.status === 401) await commit(null, version);
        throw error;
      }
    })();
    try { return await refreshTask; } finally { refreshTask = null; }
  }
  async function ensure(checkServer = true): Promise<AuthSession> {
    if (!session) throw new AuthApiError("unauthorized", 401);
    if (session.expiresAt <= Date.now() + 30000) return refresh();
    const current = session, version = epoch;
    if (!checkServer) return current; // The target API validates this token and account itself.
    try {
      await request("/auth/me", undefined, current.accessToken);
      if (version !== epoch) throw new AuthApiError("session_changed");
      return current;
    } catch (error) {
      if (error instanceof AuthApiError && error.status === 401) {
        if (version !== epoch) throw new AuthApiError("session_changed");
        return refresh();
      }
      throw error;
    }
  }
  async function authorized(path: string, body?: unknown, method?: "GET" | "POST" | "PUT" | "DELETE", timeoutMs?: number) {
    const version = epoch;
    const current = await ensure(false);
    try { const result = await request(path, body, current.accessToken, method, timeoutMs); if (version !== epoch) throw new AuthApiError("session_changed"); return result; }
    catch (error) {
      if (!(error instanceof AuthApiError) || error.status !== 401 || version !== epoch) throw error;
      const next = await refresh();
      const result = await request(path, body, next.accessToken, method, timeoutMs); if (version !== epoch) throw new AuthApiError("session_changed"); return result;
    }
  }
  return {
    getUserId() { return session?.user.id ?? null; },
    /** 방금 로그인으로 탈퇴 신청이 철회됐는지 (한 번만 true) */
    takeRestored() { const v = restoredFlag; restoredFlag = false; return v; },
    /** 비밀번호 찾기: 가입한 이메일이면 6자리 코드를 메일로 (가입 여부는 알려 주지 않음) */
    async forgotPassword(email: string) { await request("/auth/password/forgot", { email }); },
    async resetPassword(email: string, code: string, password: string) { await request("/auth/password/reset", { email, code, password }); },
    /** 퀴즈 AI 새 문제 (API 서버가 퀴즈 AI 서버를 대신 부름, 새로 만들고 검수까지 기다리므로 오래 걸림) */
    async getSpeedStats(): Promise<{best:number;plays:number;day:string;xpToday:number;totalXp:number;bonusXp?:number}> {return authorized("/me/speed/stats");},
    async apiRequest(path: string, body?: unknown, method?: "GET" | "POST" | "PUT" | "DELETE") { return authorized(path, body, method); },
    async rewardStatus():Promise<RewardStatus>{return authorized('/me/rewards');},
    async issueActivity(body:{requestId:string;purpose:'study'|'recall'|'review'|'exam';topicId?:string;certId?:string;studySec?:number;reviewSource?:'exam'}):Promise<ServerActivity>{return authorized('/me/activities',body,'POST');},
    async getActivity(id:string):Promise<ServerActivity>{return authorized('/me/activities/'+id);},
    async activityEvent(id:string,event:'pause'|'resume'|'quiz'|'extend',requestId:string):Promise<ServerActivity>{return authorized('/me/activities/'+id+'/events',{event,requestId},'POST');},
    async activityAnswer(id:string,position:number,answer:number|boolean):Promise<ServerActivity>{return authorized('/me/activities/'+id+'/answers',{position,answer},'POST');},
    async completeActivity(id:string,answers:(number|boolean)[]):Promise<ServerActivity>{return authorized('/me/activities/'+id+'/complete',{answers},'POST');},
    async abandonActivity(id:string):Promise<ServerActivity>{return authorized('/me/activities/'+id+'/abandon',{},'POST');},
    async recordVisibility(id:string,hidden:boolean):Promise<{record:StudyRecord}>{return authorized('/me/records/'+id+'/visibility',{hidden},'PUT');},
    async getWallet(): Promise<WalletState> { return authorized("/me/wallet"); },
    async walletOperation(requestId: string, action: string, payload: Record<string, unknown> = {}): Promise<WalletState> {
      return authorized("/me/wallet/operations", {requestId, action, payload}, "POST");
    },
    async uploadRecords(records: StudyRecord[]): Promise<{results: {id: string; ok: boolean; record?: StudyRecord; error?: string}[]}> {
      return authorized("/me/records", {records}, "PUT");
    },
    async recordSnapshot(): Promise<{records: StudyRecord[]; cursor: string}> {return authorized("/me/records/snapshot");},
    async saveRecordMemo(id: string, memo: string, baseChangeSeq: string): Promise<{record: StudyRecord}> {
      return authorized("/me/records/" + id + "/memo", {memo, baseChangeSeq}, "PUT");
    },
    async deleteRecord(id: string) {await authorized("/me/records/" + id, undefined, "DELETE");},
    async getProfile(): Promise<AccountProfile | null> {
      try { return (await authorized("/me/profile")).profile; }
      catch (error) { if (error instanceof AuthApiError && error.status === 404) return null; throw error; }
    },
    async saveProfile(value: AccountProfile): Promise<AccountProfile> {
      return (await authorized("/me/profile", value, "PUT")).profile;
    },
    async deleteAccount() {
      const result = await authorized("/me", undefined, "DELETE");
      ++epoch; await commit(null); return result;
    },
    async cancelDeletion(email: string, password: string): Promise<AuthSession> {
      await request("/auth/cancel-deletion", { email, password });
      const version = ++epoch, next = parse(await request("/auth/login", { email, password }));
      await commit(next, version); return next;
    },
    subscribe(listener: (value: AuthSession | null) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async signIn(email: string, password: string) {
      const version = ++epoch, next = parse(await request("/auth/login", { email, password }));
      await commit(next, version); return next;
    },
    /** 카카오 로그인: 서버가 돌려준 일회용 코드 + 앱이 만든 verifier로 세션을 받음 */
    async kakaoExchange(code: string, verifier: string) {
      const version = ++epoch, next = parse(await request("/auth/kakao/exchange", { code, verifier }));
      await commit(next, version); return next;
    },
    async signUp(email: string, password: string) {
      const version = ++epoch, next = parse(await request("/auth/signup", { email, password }));
      await commit(next, version); return next;
    },
    async restore() {
      const version = epoch, raw = await storage.read();
      if (!raw || version !== epoch) return session;
      try {
        const saved = JSON.parse(raw) as AuthSession;
        if (typeof saved.accessToken !== "string" || typeof saved.refreshToken !== "string" ||
          typeof saved.expiresAt !== "number" || typeof saved.user?.id !== "string") throw new Error("bad session");
        session = saved;
      } catch { await commit(null, version); return null; }
      try { return await ensure(); }
      catch (error) {
        if (error instanceof AuthApiError && error.status === 401) return null;
        if (error instanceof AuthApiError && error.code === "network_error") return session;
        throw error;
      }
    },
    ensure, refresh,
    /** 비밀번호를 바꿀 수 있는 계정인지 (카카오로만 가입했으면 false) */
    hasPassword() { return !!session && session.user.hasPassword !== false; },
    /** 비밀번호 바꾸기. 다른 기기는 로그아웃되고 이 기기는 새 로그인으로 이어짐 */
    async changePassword(currentPassword: string, newPassword: string, pushToken: string | null) {
      const current = await ensure(false), version = epoch;
      // 바꾸는 동안 다른 요청이 옛 토큰으로 로그아웃되지 않게, 토큰 갱신이 이 작업을 기다리게 함
      const task = (async () => {
        const next = parse(await request("/auth/password", { currentPassword, newPassword, pushToken }, current.accessToken));
        await commit(next, version); return next;
      })();
      refreshTask = task;
      try { await task; } finally { if (refreshTask === task) refreshTask = null; }
    },
    /** 모든 기기 로그아웃. 서버가 처리한 뒤에만 이 기기도 로그아웃함 (실패하면 로그인 유지) */
    async signOutAll() {
      await authorized("/auth/logout-all", {}, "POST");
      ++epoch; await commit(null);
    },
    async signOut() {
      const current = session; ++epoch;
      try { if (current) await request("/auth/logout", { refreshToken: current.refreshToken }); }
      finally { await commit(null); }
    },
  };
}
