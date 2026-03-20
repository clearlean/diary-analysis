# 자기명제 일기

일기를 쓰면 AI가 자기명제를 추출하고, 일관된 자기 체계를 만들어가는 웹 앱입니다.

## 기술 스택

- **Next.js 14** (App Router)
- **OpenRouter API** (GPT-4o-mini)
- **Tailwind CSS**
- **localStorage** (데이터 저장)
- **Vercel** (배포)

## 핵심 기능

- Structured Output: 일기에서 경험/감정/자기명제를 JSON 스키마로 추출
- Function Calling: 기존 명제 검색 → 강화/충돌/신규 판별
- 2차 분석 루프: 엄밀화 질문 답변 → 명제 정제
- 명제 카드 관리: 승인/수정/삭제
- 일기 히스토리 타임라인
- JSON 내보내기/가져오기

## 시작하기

### 1. 패키지 설치

```bash
npm install
```

### 2. 환경 변수 설정

```bash
cp .env.example .env.local
```

`.env.local` 파일을 열고 OpenRouter API 키를 입력하세요:

```
OPENROUTER_API_KEY=sk-or-v1-your-actual-key
```

API 키는 https://openrouter.ai/keys 에서 발급받을 수 있습니다.

### 3. 개발 서버 실행

```bash
npm run dev
```

http://localhost:3000 에서 확인할 수 있습니다.

## Vercel 배포

1. GitHub에 레포지토리 생성 및 push
2. [Vercel](https://vercel.com)에서 해당 레포 import
3. Environment Variables에 `OPENROUTER_API_KEY` 추가
4. Deploy

## 프로젝트 구조

```
src/
├── app/
│   ├── api/
│   │   ├── analyze/route.js   # 1차 분석 (SO + FC)
│   │   └── refine/route.js    # 2차 정제
│   ├── globals.css
│   ├── layout.js
│   └── page.js                # 메인 3탭 SPA
└── lib/
    ├── prompts.js             # 시스템 프롬프트 + FC 정의
    ├── storage.js             # localStorage CRUD
    ├── types.js               # 타입 정의 (JSDoc)
    └── utils.js               # 유틸리티
```
