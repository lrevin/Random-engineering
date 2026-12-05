# 뽑공 인수인계 (새 PC · 새 Claude 세션용)

> 새 세션에서 이 파일을 먼저 읽으면, GitHub 저장소만으로 바로 이어서 개발 · 빌드할 수 있게 정리했습니다.
> 기준: `develop` 브랜치, 2026-12-02 (마지막 기능 병합 `3e257b0`)

- **GitHub:** https://github.com/lrevin/Random-engineering
- **기본 작업 브랜치:** `develop` (`main`은 발표 · 배포용)
- **운영 서버:** https://ppobgong.kro.kr (AWS EC2 + RDS MySQL)

---

## 1. 프로젝트 한눈에

경동대학교 컴퓨터공학과 2026 캡스톤 **뽑공 (뽑는 공학 공부)**.
공학 11개 + 과학 5개 분야, **1,054개 개념** 중 하나를 슬롯머신으로 뽑아 위키백과 · 공식 문서로 15분 공부하고 **퀴즈 7문제**(AI 4 + 문제 은행 3)로 확인하는 모바일 학습 앱.

| 담당 | 이름 | 범위 |
|---|---|---|
| 팀장 | 이재빈 | 앱 · 콘텐츠 · 디자인 · 테스트 (Claude와 함께 개발) |
| 팀원 | 김창원 | DB · API 서버 · EC2 배포 (Flyway 마이그레이션) |
| 팀원 | 강건우 | 자체 LLM 퀴즈 서버 (강의실 PC, Ollama qwen3:14b + gemma3:12b) |
| 팀원 | 김주안 | 문제 은행 (1,054주제 × 30문제 = 31,620문제, 완료) |

### 폴더 구조
| 폴더 | 내용 |
|---|---|
| `app/` | React Native 0.86 · Expo SDK 57 · TypeScript · expo-router. 화면은 `src/app`, 공용 로직은 `src/lib`, 컴포넌트는 `src/components` |
| `app/src/data/quizbank/` | 앱에 내장된 문제 은행 JSON + `index.ts` (스크립트로 생성) |
| `api/server/` | Node.js 22 API 서버 (`node:http`, mysql2, jose JWT, bcryptjs) |
| `api/mysql/` | 서비스 로직 · 통합 테스트 · `migrations/V1~V15` (Flyway) |
| `api/llm-server/` | 강의실 PC용 LLM 출제 서버 (Python, 위키백과 근거 + 검수) |
| `scripts/` | 문제 은행 · 주제 데이터 도구 (`quizbank.py check / index / plan`) |
| `docs/` | 배포 순서 `DEPLOY.md`, 팀 규칙 `TEAM_RULES.md`, 발표 자료 `presentation/` |

### 핵심 흐름
1. 공부 시작 → 서버가 학습(attempt)을 만들고 같은 트랜잭션에서 LLM 작업(`quiz_jobs`)을 넣음
2. EC2 워커가 SSH 역방향 터널(EC2 `127.0.0.1:18788` → 강의실 PC)로 AI 4문제를 받음 (draft 상태로 저장)
3. 퀴즈를 열면 서버가 7문제를 발급: 이번 학습의 AI 문제 → 공개 AI 문제 → 문제 은행 → 연습 문제 순서로 채움
4. 채점 · XP · 톱니바퀴는 서버가 확인 (`server_verified`)

---

## 2. 최근 개발 내용 (마지막 작업들)

| 커밋 | 내용 |
|---|---|
| `3e257b0` / `e5b90c2` | 설정 화면 정리(로그인 계정 줄 삭제, 프리미엄이면 프로필 금색 테두리 + 왕관), 무료 회원이 프리미엄 기능을 누르면 화면 가운데 안내(`components/PremiumNotice.tsx`), 프로필 수정에서 입어 보는 자리에 구매 버튼 + 확인 창, 미리 보기 배경을 카드 전체에, 배틀 대기실 · 프로필 · 퀘스트 하단 가림 수정 |
| 〃 | **시연용 뽑공 프리미엄 티켓**: 설정 > 뽑공 프리미엄 티켓 > 티켓 사용하기 → 30일 프리미엄 즉시 전환. 서버 지갑 상태(`premiumTickets`, `premiumUntil`), 지갑 작업 `use_premium_ticket`, `admin:grant --premium-tickets N` |
| 〃 | **V15 마이그레이션**: 시연 계정(UID `JRY9FFXG`)을 일반 회원 + 톱니바퀴 1,500 + 티켓 1장으로 (데이터만, 표 변경 없음) |
| `86b5235` | 김주안 문제 은행 완료 병합 (물리 50주제 + 자료구조 · 정보보안 보충, 전체 31,620문제) |
| `34de165` | 로드맵 화면 속도 개선 (1.1~1.6초 → 약 0.4초, 나눠 그리기 + memo) |
| `db378f4` | `docs/presentation/` 최종 발표 PPT · PDF, 3주차 보고서 |

### 배포 대기 (김창원)
- 위 변경은 **GitHub develop에는 있지만 운영 EC2에 배포되었는지 확인 필요**.
- 배포 순서는 `docs/DEPLOY.md` 그대로: 새 릴리스 폴더 → DB 백업 → `npm run db:migrate` (V15 Success 확인) → 서비스 전환.
- 문제 은행 새 문제를 서버 DB에 넣는 `npm run db:import`도 실행됐는지 확인.
- 리허설로 티켓을 써 버렸다면: `npm run admin:grant -- JRY9FFXG --premium off --premium-tickets 1`

---

## 3. 새 PC에서 앱 빌드하기 (Windows 기준)

### 준비물
- Git
- **Node.js 22 LTS** (CI와 같은 버전)
- **JDK 17** (Android 빌드)
- **Android Studio** + Android SDK + 에뮬레이터 (Pixel 6 AVD 권장)
- Python 3.12 (문제 은행 도구를 쓸 때만)

### 받기 · 설치
```bash
git clone https://github.com/lrevin/Random-engineering.git ppobgong-unify
cd ppobgong-unify
git checkout develop
cd app
npm ci
```

### 서버 주소 설정
`app/.env.example`을 `app/.env.local`로 복사합니다. 운영 서버 주소는 공개 주소라 예시 파일 값 그대로 쓰면 됩니다.
```bash
cp .env.example .env.local
```
- `EXPO_PUBLIC_API_URL=https://ppobgong.kro.kr` (운영 서버, 기본)
- 로컬 API 서버로 시험할 때만 `http://10.0.2.2:8788`(에뮬레이터) 또는 `http://localhost:8788` + `adb reverse`

### 개발용 앱 설치 · 실행
`app/android/`는 저장소에 없고(.gitignore), 처음 빌드할 때 자동으로 만들어집니다.
```bash
npx expo run:android
```
이후에는 설치된 개발용 앱에 코드만 다시 보냅니다.
```bash
npx expo start --dev-client --port 8092
```
- 포트를 8092로 쓰는 이유: 같은 PC에서 다른 프로젝트(BuildUp)가 8081을 씀
- 에뮬레이터와 PC 연결: `adb reverse tcp:8092 tcp:8092`
- 앱 직접 열기: `adb shell am start -a android.intent.action.VIEW -d "ppobgong://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8092" com.ppobgong.app`
- `CI=1`로 Metro를 켜면 코드 변경이 자동 반영되지 않으므로, 바꾼 뒤 Metro를 다시 켬

### 에뮬레이터가 검은 화면 · 멈춤일 때
하드웨어 그래픽에서 문제가 생기면 소프트웨어 그래픽으로 켭니다 (느리지만 안정적).
```bash
emulator -avd Pixel_6 -no-boot-anim -no-snapshot-load -gpu swiftshader_indirect
```

### 릴리스 APK
`npx expo run:android --variant release`. 릴리스 서명 키는 저장소에 없고 팀장이 따로 관리합니다. 서명 키가 없으면 개발용 빌드로 확인합니다.

### 웹으로 빠르게 확인
`npx expo start --port 8092` 실행 후 브라우저에서 `http://localhost:8092`. 로그인 없이 둘러보기(내장 문제 은행)로 대부분 화면을 볼 수 있습니다.

---

## 4. 검사 · 테스트

```bash
# 앱 (app/)
npm run typecheck
npm run lint
node --test tests/*.test.mjs

# 문제 은행 (저장소 루트)
python scripts/quizbank.py check     # 문제 0건이어야 함
python scripts/quizbank.py index     # 문제 파일을 바꿨을 때 index.ts 다시 생성

# 서버 단위 테스트 (api/server/)
npm ci
npm test                              # 85개
```
- 실제 MySQL 통합 테스트(`npm run premium-ticket:test`, `subscription:test` 등)는 `MYSQL_HOST/PORT/USER/DATABASE` 환경변수로 **시험용 DB**를 가리킨 뒤 실행. 운영 DB에 돌리지 않음.
- 로컬 시험 DB 만들기: MySQL 8.4 `mysqld --initialize-insecure` → DB 생성 → `api/mysql/migrations/V1~V15`를 번호 순서로 적용 → `node api/server/import-bank.mjs`, `node api/server/import-certificates.mjs`
- GitHub Actions가 올릴 때마다 앱 검사 · 문제 은행 검사 · 서버 테스트를 자동 실행.

---

## 5. 작업 규칙 (Claude가 지켜야 할 것)

- **항상 한국어**로 답하고 설명.
- **UI에 이모지 금지.** 아이콘은 `app/src/components/Icon.tsx`의 직접 그린 SVG 아이콘만 사용. 듀오링고식 구조를 참고.
- **잭팟 · 확률 보상 기능은 제안하지 않음.** 슬롯머신은 공부할 주제를 고르는 연출일 뿐.
- **커밋 · 푸시는 사용자가 요청할 때만.** 기능은 `feature/이름` 브랜치 → 검사 통과 → `develop`에 `--no-ff` 병합 → 요청 시 푸시. 커밋 끝에 Co-Authored-By 줄.
- **비밀 값은 저장소 · 앱 · 채팅에 넣지 않음.** 키는 사용자가 직접 파일에 넣고, Claude는 앞부분 형식만 확인. GitHub · 계정 인증은 사용자가 직접.
- 카드 번호 · 주민등록번호 등은 사용자가 직접 입력.
- **포트 8081(BuildUp Metro)을 끄지 않음.** 뽑공은 8092.
- 화면 변경은 **에뮬레이터 스크린샷으로 직접 확인**하고 보고.
- 앱은 특별한 요청이 없으면 **운영 서버**(`https://ppobgong.kro.kr`)에 붙여 실행.
- 문제 은행 작성은 김주안 담당 (현재 완료).
- 사용자가 만든 HWP · PPT를 고칠 때는 먼저 백업하고, 다시 생성해서 덮어쓰지 말고 필요한 부분만 수정.

---

## 6. 참고 문서

| 문서 | 내용 |
|---|---|
| `README.md` | 프로젝트 소개 · 기능 · 분야 목록 |
| `app/README.md` | 앱 실행 · 빌드 |
| `docs/DEPLOY.md` | 운영 배포 순서 (EC2 · RDS · LLM 터널) |
| `docs/TEAM_RULES.md` | 브랜치 · 폴더 · DB · 검사 약속 |
| `api/API_RULES.md` | API 목록 · 인증 · 오류 형식 · DB 변경 방법 |
| `api/llm-server/README.md` | LLM 퀴즈 서버 구조와 실행 |
| `docs/quiz-authoring.md` | 문제 은행 작성 기준 |
| `docs/presentation/` | 최종 발표 PPT · PDF, 3주차 보고서 |
