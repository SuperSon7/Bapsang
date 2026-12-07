# Bapsang (밥상머리) 아키텍처 & 온보딩 가이드

> 이 문서는 모노레포 전체 관점에서 새로 합류한 엔지니어가 빠르게 구조를 파악하고 작업을 시작할 수 있도록 정리한 온보딩 문서입니다.
> AWS 인프라 설계(트래픽 산정, 비용 분석, Spot/Graviton, VPC Endpoint, Lambda 분리 의사결정)는 [apps/backend/docs/ARCHITECTURE.md](../apps/backend/docs/ARCHITECTURE.md)를, 백엔드 엔지니어링 전략 초안은 [apps/backend/docs/BACKEND_DESIGN.md](../apps/backend/docs/BACKEND_DESIGN.md)를 참고하세요.

---

## 1. 서비스 요약

**밥상머리(Bapsang)** 는 사랑하는 사람의 요리법과 추억을 기록·공유하는 레시피 아카이빙 커뮤니티 서비스입니다. 프론트엔드는 프레임워크 없이 Vanilla JavaScript(ES Modules)와 Express 5 정적/라우팅 서버로 구성되어 있으며, 백엔드는 Java 21 / Spring Boot 3.3 기반 REST API 서버로 회원·인증(JWT), 게시글(레시피) CRUD 및 커서 기반 무한 스크롤, 계층형 댓글, Redis 기반 좋아요 카운팅, AWS S3 Presigned URL 이미지 처리, Thymeleaf 기반 약관 페이지를 제공합니다.

---

## 2. 구성 요소 다이어그램

> 운영 환경의 AWS 네트워크·오토스케일링 상세 구성은 [apps/backend/docs/ARCHITECTURE.md](../apps/backend/docs/ARCHITECTURE.md)를 참고하세요.

```mermaid
flowchart TB
    Browser["Browser (Vanilla JS / ES Modules / Axios)"]

    subgraph Edge["Ingress & Routing (Prod: ALB / Nginx) (추정)"]
        ALB["AWS ALB (vanicommu.click)"]
    end

    subgraph FrontendApp["apps/frontend (Port 3000)"]
        Nginx["Nginx (Static /public, Reverse Proxy)"]
        Express["Express 5 (server.js / PM2 cluster)"]
    end

    subgraph BackendApp["apps/backend (Port 8080)"]
        Filters["CORS Filter & JwtAuthenticationFilter"]
        Controllers["REST Controllers (/api/v1/*, /health, /api/loadtest/*) & Thymeleaf TermController"]
        Services["Domain Services (Auth, User, Post, Comment, Like, S3)"]
        Batch["LikeSyncScheduler (5분 주기 배치)"]
    end

    subgraph Serverless["External Image Service (image.vanicommu.click)"]
        Lambda["API Gateway + AWS Lambda (Presigned PUT URL 발급)"]
    end

    subgraph DataStores["Data & Storage"]
        MySQL[("MySQL (RDS / community DB)")]
        Redis0[("Redis DB 0 (Refresh Token, TTL 14d)")]
        Redis1[("Redis DB 1 (post:like:{postId})")]
        S3[("AWS S3 (vani-main-bucket)")]
    end

    Browser -->|"HTML / 정적 자산"| ALB
    Browser -->|"/api/v1/*"| ALB
    Browser -->|"POST /uploads/presign*"| Lambda
    Browser -->|"PUT/GET Presigned URL"| S3

    ALB -->|"페이지 요청 (추정)"| Nginx --> Express
    ALB -->|"/api/v1/*, /health, /terms-* (추정)"| Filters

    Filters --> Controllers --> Services
    Services --> MySQL
    Services --> Redis0
    Services --> Redis1
    Services -->|"Presigned GET/PUT 서명"| S3
    Batch -->|"KEYS post:like:* -> DB 반영"| Redis1
    Batch --> MySQL
    Lambda -->|"Presigned PUT 서명 (추정)"| S3
```

---

## 3. 디렉터리별 책임

| 경로 | 책임 | 비고 |
| --- | --- | --- |
| `apps/backend` | Spring Boot 3.3 REST API + Thymeleaf 약관 서버 | Gradle 8.14, Java 21 |
| `apps/backend/src/main/java/com/vani/week4/backend/auth` | 회원가입·로그인·토큰 재발급·로그아웃·JWT 필터·CORS | `JwtAuthenticationFilter`, `JwtTokenProvider`, `WebFilterConfig` |
| `apps/backend/src/main/java/com/vani/week4/backend/user` | 내 정보 조회/수정, 회원 탈퇴 | `UserController`, `UserService` |
| `apps/backend/src/main/java/com/vani/week4/backend/post` | 게시글 CRUD, 커서 페이징, 좋아요 수 동기화 배치 | `Post`, `PostContent`, `LikeSyncScheduler` |
| `apps/backend/src/main/java/com/vani/week4/backend/comment` | 계층형 댓글(루트+대댓글 트리) CRUD, 소프트 삭제 | `CommentTreeAssembler`로 N+1 회피 |
| `apps/backend/src/main/java/com/vani/week4/backend/interaction` | 게시글 좋아요 토글 및 Redis 카운트 조회 | `LikeService`, `LikeRepository` |
| `apps/backend/src/main/java/com/vani/week4/backend/infra` | S3 Presigned URL 발급(`UploadController`, `S3Service`), `/health` | 현재 프론트 업로드는 외부 Lambda 경유 |
| `apps/backend/src/main/java/com/vani/week4/backend/global` | `@CurrentUser` 리졸버, 전역 예외 처리, Redis/S3/Security/Web 설정 | `GlobalExceptionHandler`, `ErrorCode` |
| `apps/backend/src/main/java/com/vani/week4/backend/term` | 이용약관(`/terms-of-service`), 개인정보처리방침(`/privacy-policy`) | Thymeleaf SSR (`src/main/resources/templates`) |
| `apps/backend/src/main/java/com/vani/week4/backend/loadtest` | 대량 부하 테스트 시드/정리 API (`/api/loadtest/*`) | 프로파일 제한 미적용 (7절 보안 진단 참고) |
| `apps/backend/docs` | AWS 인프라 설계(`ARCHITECTURE.md`), 백엔드 설계(`BACKEND_DESIGN.md`) | 아키텍처·ERD 이미지 포함 |
| `apps/frontend` | Vanilla JS 클라이언트 + Express 5 페이지 서빙 서버 | 포트 3000, PM2/Nginx/Docker 배포 설정 포함 |
| `apps/frontend/server.js` | HTML 페이지 라우팅(`/`, `/landing`, `/ruined`, `/login`, `/post/:postId` 등) 및 `public/` 정적 서빙 | 로컬 `/api/v1` 프록시 없음 |
| `apps/frontend/public/src/core/api` | Axios 인스턴스(`apiClient`, `lambdaClient`), 401/T002 토큰 갱신 인터셉터 | `api.js`, `interceptors.js`, `lambdaClient.js` |
| `apps/frontend/public/src/features` | 도메인별 API 클라이언트 및 페이지(HTML/CSS/JS): `auth`, `posts`, `comments`, `user` | `authGuard.js`, `authStore.js` |
| `apps/frontend/public/src/shared` | 공통 레이아웃(헤더/푸터/사이드바), 토스트, 이미지/파일/로딩 유틸 | `layout.js`, `imageApi.js` |
| `apps/frontend/DESIGN.md` | 프론트엔드 디자인 시스템 토큰 및 규칙 | UI 변경 시 기준 문서 |
| `docs/` | 모노레포 공통 문서(`ARCHITECTURE.md`) 및 에이전트 워크플로우(`docs/agent/`) | `TEAM.md`, `WORKFLOWS.md`, `ORCA.md`, `BACKLOG-SEED.md` |
| `.agents/` | 멀티에이전트 공통 스킬(`.agents/skills/`, `.agents/shared-skills/`) 및 Claude 서브에이전트 정의 | `.claude/` 사본은 스크립트로 생성(git 미추적) |
| `scripts/agent/` | worktree 셋업, 스킬 동기화, 라벨 초기화, 스크린샷 캡처, 리뷰 통계 스크립트 | Node.js ESM(`.mjs`) |
| `.github/` | 루트 PR 템플릿(`PULL_REQUEST_TEMPLATE.md`) | 루트 `workflows/`는 아직 없음 |
| `orca.yaml` | Orca worktree 생성 시 자동 실행할 셋업 스크립트 정의 | `node scripts/agent/worktree-setup.mjs` |

---

## 4. 주요 데이터 모델과 관계

모든 주요 엔티티는 26자 **ULID** 문자열 PK(`com.github.f4b6a3:ulid-creator`)를 사용하며, `Like`는 `(user_id, post_id)` 복합키를 사용합니다.

```mermaid
erDiagram
    users ||--o{ user_auths : "has credentials"
    users ||--o{ posts : "writes"
    users ||--o{ comment : "writes"
    users ||--o{ user_post_like : "likes"
    posts ||--|| post_contents : "vertical split (MapsId)"
    posts ||--o{ comment : "has comments"
    posts ||--o{ user_post_like : "receives likes"

    users {
        varchar_26 id PK "ULID"
        varchar_10 nickname "NOT NULL (unique 제약 없음)"
        varchar profile_image_key "S3 objectKey"
        varchar_20 user_status "ACTIVE / DELETED 등"
        varchar_10 user_role "USER / ADMIN"
        datetime created_at
        datetime updated_at
        datetime deleted_at
    }

    user_auths {
        varchar_26 id PK "ULID (가입 시 userId와 동일)"
        varchar_26 user_id FK
        varchar_300 email "UNIQUE, NOT NULL"
        int provider "ProviderType (ordinal 저장)"
        varchar password_hash "BCrypt"
    }

    posts {
        varchar_26 id PK "ULID"
        varchar_26 user_id FK
        varchar_100 title
        int view_count
        int comment_count
        int like_count "5분 주기 Redis 동기화"
        varchar_20 post_status "ACTIVE 등"
        datetime created_at
        datetime updated_at
    }

    post_contents {
        varchar_26 post_id PK,FK "posts.id 공유"
        longtext content "HTML 이스케이프 저장"
        varchar post_image_key "S3 objectKey"
    }

    comment {
        varchar_26 id PK "ULID"
        varchar_26 user_id FK
        varchar_26 post_id FK
        varchar_26 parent_id "부모 댓글 ID (루트는 null)"
        int depth "0부터 시작, 최대 깊이 제한"
        varchar_26 comment_group "루트 댓글 ID 기준 그룹핑"
        varchar_1000 content
        varchar_20 comment_status "ACTIVE / DELETED (soft delete)"
        datetime created_at
        datetime updated_at
        datetime deleted_at
    }

    user_post_like {
        varchar_26 user_id PK,FK
        varchar_26 post_id PK,FK
    }
```

### Redis 키 구조 (`RedisConfig.java`)
- **DB 0 (`redisTemplate`)**: Refresh Token 저장 — Key: `{userId}`, Value: Refresh JWT 문자열, TTL: 14일
- **DB 1 (`likesRedisTemplate`)**: 게시글별 좋아요 카운트 캐시 — Key: `post:like:{postId}`, Value: 정수(문자열 직렬화), TTL 없음. `LikeSyncScheduler`가 5분마다 `KEYS post:like:*`로 전체 스캔하여 `posts.like_count`에 반영합니다.

### S3 오브젝트 키 구조 (`S3Service.java`)
- 임시 프로필 이미지: `temp/{uuid}.{ext}`
- 인증 사용자 이미지: `users/{userId}/{profile|post|misc}/{uuid}.{ext}`

---

## 5. 주요 요청 흐름

### 흐름 1: 레시피(게시글) 작성 → 이미지 업로드 → 저장 → 상세 조회

```mermaid
sequenceDiagram
    actor User as 사용자 (Browser)
    participant Lambda as Image Lambda (image.vanicommu.click)
    participant S3 as AWS S3
    participant API as Spring Boot (/api/v1)
    participant DB as MySQL
    participant Redis as Redis (DB 1)

    Note over User: 1) 게시글 작성 페이지 (/post -> create-post.js)
    opt 이미지 첨부 시
        User->>Lambda: POST /uploads/presign (Bearer AccessToken)
        Lambda-->>User: { presignedUrl, objectKey }
        User->>S3: PUT {presignedUrl} (이미지 바이너리 직접 업로드)
        S3-->>User: 200 OK
    end

    User->>API: POST /api/v1/posts { title, content, postImageKey }
    Note over API: JwtAuthenticationFilter 검증 -> @CurrentUser User 주입
    API->>DB: INSERT posts & post_contents (ULID 생성, HtmlUtils.htmlEscape)
    API->>S3: Presigned GET URL 서명 생성 (프로필/게시글 이미지, 유효 10시간)
    API->>Redis: GET post:like:{postId} (캐시 미스 시 DB count 후 SET)
    API-->>User: 201 Created (PostDetailResponse)

    Note over User: 2) 상세 페이지 이동 (/post/:postId -> postDetail.js)
    Note over User: 직후 이동 시 sessionStorage("tempPost") 우선 사용, 직접 진입 시 API 호출
    par 게시글 & 댓글 병렬 조회
        User->>API: GET /api/v1/posts/{postId}
        API->>DB: Post 조회 + viewCount++ + Like 여부 조회
        API->>S3: Presigned GET URL 생성
        API->>Redis: GET post:like:{postId}
        API-->>User: 200 OK (PostDetailResponse)
    and
        User->>API: GET /api/v1/posts/{postId}/comments
        API->>DB: 루트 댓글 커서 조회 + commentGroup IN 절로 대댓글 일괄 조회
        API-->>User: 200 OK (SliceResponse<CommentResponse>)
    end
```

### 흐름 2: 인증(로그인 → JWT 검증 → 만료 시 재발급) 및 좋아요 토글

```mermaid
sequenceDiagram
    actor User as 사용자 (Browser)
    participant API as Spring Boot (/api/v1)
    participant DB as MySQL
    participant Redis0 as Redis (DB 0: Token)
    participant Redis1 as Redis (DB 1: Likes)

    User->>API: POST /api/v1/auth/tokens { email, password }
    API->>DB: user_auths 조회 + BCrypt 검증 + User 상태 확인
    API->>Redis0: SET {userId} {refreshToken} EX 14d
    API-->>User: 201 Created (Authorization: Bearer access, Set-Cookie: refreshToken Path=/auth/refresh)
    Note over User: Browser가 accessToken을 localStorage에 저장

    User->>API: POST /api/v1/posts/{postId}/likes (Authorization: Bearer {access})
    alt Access Token 만료 시
        API-->>User: 401 Unauthorized { code: "T002" }
        User->>API: POST /api/v1/auth/refresh (withCredentials: true)
        Note over User,API: 현재 쿠키 Path(/auth/refresh)와 요청 경로(/api/v1/auth/refresh) 불일치로 실패 위험 (7절 참고)
    else Access Token 유효 시
        API->>DB: user_post_like INSERT 또는 DELETE
        API->>Redis1: INCR 또는 DECR post:like:{postId}
        API-->>User: 204 No Content
    end
```

---

## 6. 외부 의존성

| 구분 | 대상 | 용도 | 설정 위치 |
| --- | --- | --- | --- |
| **RDBMS** | MySQL 8.x (운영: AWS RDS, 테스트: H2 in-memory) | 주 데이터 저장소(`community` 스키마) | `apps/backend/src/main/resources/application*.yml` |
| **Cache / Session** | Redis (운영: AWS ElastiCache) | DB 0: Refresh Token / DB 1: 좋아요 카운트 | `RedisConfig.java`, `application*.yml` |
| **Object Storage** | AWS S3 (`ap-northeast-2`, `vani-main-bucket`) | 프로필/게시글 이미지 저장 및 Presigned GET/PUT URL 서명 | `S3Config.java`, `S3Service.java` |
| **Serverless API** | `https://image.vanicommu.click` (API Gateway + Lambda, 코드는 이 레포 외부) | 프론트엔드의 업로드용 Presigned URL 발급 (`/uploads/presign`, `/uploads/presign/temp`) | `apps/frontend/public/src/core/api/lambdaClient.js` |
| **Container Registry & Deploy** | AWS ECR(`658173955655`), S3, ASG / CodeDeploy (추정) | Docker 이미지 배포 및 인스턴스 갱신 | `apps/backend/docker-compose.yml`, `apps/frontend/docker-compose.yml`, 각 앱 `.github/workflows/` |
| **Browser CDN** | `https://unpkg.com/lucide@latest` | 아이콘 렌더링 (버전 미고정) | `apps/frontend/public/*.html` |

---

## 7. 현재 상태 진단

### 7.1 로컬 명령 실행 검증 결과 (2026-12-08 기준)

로컬 환경(Windows, Node `v20.16.0`, npm `10.8.1`, Gradle 8.14.3, Java 21 toolchain; 로컬 MySQL/Redis 미기동)에서 실제 실행 결과:

| 앱 | 명령 | 결과 | 상세 / 원인 |
| --- | --- | --- | --- |
| Backend | `.\gradlew.bat test -PincludeTags=unit` | **성공** (21/21) | `CommentServiceTest`(17) + `PostServiceTest`(4) 통과 |
| Backend | `.\gradlew.bat bootJar -x test` | **성공** | 실행 JAR 패키징 정상 (Gradle 9.0 deprecation 경고 존재) |
| Backend | `.\gradlew.bat test` | **실패** (22/24 통과, 2 실패) | `PostIntegrationTest` 2건이 `500` 반환 (`org.springframework.data.redis.RedisConnectionFailureException`). 통합 테스트가 `LikeService`를 통해 실제 `localhost:6379` Redis 접속을 시도함 |
| Backend | `.\gradlew.bat bootRun` | **미실행 (전제 조건 부재)** | `application.yml`에 `JWT_SECRET` 기본값이 없고 로컬 MySQL/Redis가 필요함 |
| Frontend | `npm test` | **성공** (2/2) | `app.test.js`의 더미 스모크 테스트(`1+1=2`, `true=true`)만 실행됨 |
| Frontend | `node server.js` | **성공** | 포트 3000 기동 후 `GET /`, `GET /landing` 모두 `200 OK` 응답 |

### 7.2 동작하지 않는 것 / 확인된 버그

1. **루트 GitHub Actions CI/CD 미동작**: 워크플로우 파일이 `apps/backend/.github/workflows/`와 `apps/frontend/.github/workflows/`에 남아 있어, 모노레포 루트 `.github/workflows/`가 비어 있음. 현재 PR 생성·머지 시 자동 테스트가 전혀 실행되지 않음.
2. **로컬 프론트–백엔드 연동 불가**: 프론트 `apiClient`는 상대경로 `/api/v1`을 호출하지만 `apps/frontend/server.js`에 프록시가 없고, 루트 개발용 `docker-compose`(MySQL/Redis)도 없음(`apps/backend/docker-compose.yml`은 운영 ECR 이미지 배포용).
3. **Refresh Token 쿠키 Path 불일치**: `AuthController`는 `api/v1/auth`에 매핑되어 있고 프론트 인터셉터도 `POST /api/v1/auth/refresh`를 호출하지만, `addTokenCookie()`가 쿠키 `Path`를 `/auth/refresh`로 발급함. 브라우저가 `/api/v1/auth/refresh`·`/api/v1/auth/logout` 요청에 쿠키를 전송하지 않아 토큰 재발급·서버측 로그아웃이 실패할 가능성이 높음(운영 ALB에서 경로 rewrite를 하지 않는 한 동작 불가, 확인 필요).
4. **회원 탈퇴 API 이중 불일치**: 프론트 `userApi.js`는 `PATCH /api/v1/user/me`를 호출하지만 백엔드 `UserController`는 `PATCH /api/v1/users/me/withdraw`임. 게다가 `UserController.withdrawUser`는 `@CurrentUser String userId`를 받는데 `CurrentUserArgumentResolver`는 항상 `User` 엔티티를 반환하므로 런타임 타입 불일치 예외가 발생함.
5. **토큰 만료 재시도 루프 가능성**: `interceptors.js`에서 `originalRequest._isRetry = true`를 설정하지만 조건문에서 `!originalRequest._isRetry`를 검사하지 않아, 재발급 후에도 `T002`가 반환되면 무한 루프 가능.
6. **게시글 수정 시 null 이미지 키 Presign 위험**: `PostService.updatePost()`(207행)는 `postImageKey`가 `null`일 때도 체크 없이 `s3Service.createPresignedGetUrl(...)`을 호출함.
7. **좋아요 Cold Cache 정합성 오류**: `LikeService.toggleLike()`는 Redis 키가 없을 때 DB에서 초기화하지 않고 바로 `increment`/`decrement`를 호출함(코드 내 TODO로도 인지됨). 캐시 만료·재시작 직후 취소 시 음수(`-1`)가 되거나 실제 카운트와 어긋남. 또한 `LikeSyncScheduler`는 운영 Redis를 블로킹할 수 있는 `KEYS post:like:*` 명령을 5분마다 실행함.
8. **본문/댓글 HTML 엔티티 이중 처리**: 백엔드(`PostService`, `CommentService`)가 저장 시 `HtmlUtils.htmlEscape()`로 이스케이프하고 프론트(`post.js`, `commentSection.js`)가 `textContent`로 렌더링하므로, `<`, `"`, `'` 등이 화면에 `&lt;`, `&quot;` 그대로 노출됨.
9. **미완성/더미 프론트 기능**: 메인 목록(`index.js`)의 카드 썸네일·카테고리·본문 요약은 백엔드 DTO(`PostSummaryResponse`)에 필드가 없어 랜덤 더미 데이터로 채워지며, 카테고리 필터 버튼도 UI만 동작함. `/ruined`(밥상 뒤집기) 페이지는 정적 더미 배열(`RUINED_POSTS`)로만 동작.
10. **비인증 임시 업로드 엔드포인트 차단**: `UploadController`의 `/api/v1/uploads/presign/temp`가 `JwtAuthenticationFilter.EXCLUDED_PATHS`에 없어 백엔드 직접 호출 시 401 반환(현재 프론트는 외부 Lambda 사용).
11. **문서–코드 괴리**:
    - `apps/backend/docs/BACKEND_DESIGN.md`는 Redis Set(`like:users:{postId}`), QueryDSL, Read Replica 라우팅을 기술하지만 실제 코드에는 미구현(Redis String `post:like:{postId}` + 순수 JPA + 단일 DataSource 사용).
    - `apps/frontend/nginx/conf.d/default.conf`에 `server_name vaincommu.click;` 오타(`vanicommu.click`).
    - `docs/agent/WORKFLOWS.md`가 참조하는 `docs/agent/examples/comment-refactoring.md`가 레포에 없음(`.gitignore` 제외).

### 7.3 오래된 의존성 및 런타임 불일치

| 영역 | 현재 상태 | 문제점 |
| --- | --- | --- |
| Frontend Docker (`Dockerfile`) | `FROM node:18-alpine` | Node.js 18은 2025년 4월 EOL |
| Frontend CI (`ci-pr.yml`) | `node-version: '21'` | Node.js 21은 비-LTS이며 EOL |
| Frontend `package.json` | `jest`가 `dependencies`에 포함, `name`/`repository`가 구 레포(`3-vani-kim-community-fe`) | `npm ci --omit=dev` 시에도 운영 Docker 이미지에 Jest가 포함됨 |
| Frontend HTML | `https://unpkg.com/lucide@latest` | 버전 미고정 CDN으로 브레이킹 체인지 위험 |
| Backend `build.gradle` | Spring Boot `3.3.5`, `springdoc 2.5.0`, `jjwt 0.11.5`, `aws-sdk-s3 2.20.26` | 최신 패치 대비 구버전 (특히 `aws-sdk-s3` 2.20.x, Spring Boot 3.3.x) |
| Backend Gradle | Gradle 8.14.3 실행 시 Gradle 9.0 비호환 경고 발생 | 추후 업그레이드 시 정리 필요 |

### 7.4 테스트 공백

- **Frontend**: `apps/frontend/app.test.js`에 더미 테스트 2건뿐. API 클라이언트, 토큰 갱신 인터셉터, 게시글/댓글 렌더링, 인증 가드 테스트 전무.
- **Backend**: 테스트 클래스 4개뿐(`BackendApplicationTests`, `CommentServiceTest`, `PostServiceTest`, `PostIntegrationTest`).
  - `auth`(로그인, 토큰 rotation, 로그아웃, `JwtAuthenticationFilter`), `user`, `interaction`(`LikeService`), `LikeSyncScheduler`, `S3Service`, `PostService` 조회/수정/삭제 경로에 테스트 없음.
  - `PostIntegrationTest`에 `@Tag("integration")`이 없어 백엔드 배포 워크플로우의 `./gradlew test -PincludeTags=integration`이 0건을 실행하게 됨.
  - `PostIntegrationTest`가 Redis를 모킹하거나 Testcontainers로 띄우지 않아 로컬/CI에서 실패함.

### 7.5 보안 냄새 (Security Smells)

- **[치명 / P0] 부하 테스트 데이터 삭제·생성 API가 운영 프로파일에도 무인증 노출**: `LoadTestController`(`/api/loadtest/*`)에 `@Profile("loadtest")`가 없고, `JwtAuthenticationFilter.EXCLUDED_PATHS`에도 `/api/loadtest/**`가 등록되어 있음. 인증 없이 `DELETE /api/loadtest/cleanup/all` 호출 시 전체 테이블 `TRUNCATE`, `POST /api/loadtest/generate` 호출 시 대량 쓰기 DoS 가능.
- **[높음] Swagger UI 무인증 노출**: `/swagger-ui/**`, `/v3/api-docs/**`가 모든 프로파일에서 JWT 필터 제외 대상.
- **[중간] `localStorage`에 Access Token 저장**: XSS 발생 시 토큰 탈취 가능(`authGuard.js`, `interceptors.js`).
- **[중간] 필터 예외 응답의 원시 문자열 조립**: `JwtAuthenticationFilter` 104행에서 `e.getMessage()`를 JSON 문자열에 직접 연결하여 내부 예외 메시지 노출 및 JSON 파싱 깨짐 위험.
- **[중간] S3 Presigned URL 만료 시간 과다**: `S3Service` 주석은 "10분"이나 실제 코드는 `Duration.ofHours(10)`(10시간)으로 서명됨.
- **[중간] 운영 설정 하드코딩 및 TLS 미사용**: `application-prod.yml`에 `localhost:3306`(`useSSL=false`), `redis.host: localhost`가 하드코딩되어 있고, `docker-compose.yml`에 AWS 계정 ID(`658173955655`)가 직접 기재됨.
- **[낮음] `loadtest` 프로파일 평문 비밀번호 로깅**: `SecurityConfig.loadTestPasswordEncoder()`가 `System.out.println`으로 입력 비밀번호를 출력함.
- **[낮음] 닉네임 DB 유니크 제약 누락 & 가입 시 중복 검사 부재**: `User.nickname`에 `unique = true`가 없고 `AuthService.signUp()` 내부에서 중복 검증을 수행하지 않음(클라이언트 선행 체크에만 의존).

---

## 8. 개선 후보 목록 (Issue 후보)

> 아래 목록은 온보딩 분석에서 도출된 후보이며, 실제 GitHub Issue로 등록할 항목과 우선순위는 사람이 결정합니다. 기존 [docs/agent/BACKLOG-SEED.md](./agent/BACKLOG-SEED.md) 항목과 겹치는 것은 함께 표기했습니다.

| # | 개선 후보 | 영향도 | 난이도 | 비고 |
| --- | --- | :---: | :---: | --- |
| 1 | **`LoadTestController` 프로파일 격리(`@Profile("loadtest")`) 및 JWT 제외 경로 정리** | 높음 (P0 보안) | 낮음 | 운영 DB TRUNCATE/DoS 위험 즉시 제거, Swagger 프로파일 제한 포함 |
| 2 | **루트 GitHub Actions CI(`.github/workflows/ci.yml`) 구축** | 높음 | 낮음 | `BACKLOG-SEED.md` #1. 변경 앱별 `paths` 필터, 백엔드 단위 테스트 + 프론트 테스트 자동화 |
| 3 | **로컬 개발 환경 구성 (`compose.dev.yml` + 프론트 `/api/v1` 개발 프록시 + `.env.example`)** | 높음 | 중간 | `BACKLOG-SEED.md` #2. 신규 합류자 1일 내 로컬 풀스택 기동 가능 |
| 4 | **`PostIntegrationTest` 격리 수정 (Redis/S3 모킹 또는 Testcontainers) + `@Tag("integration")` 부여** | 높음 | 낮음 | `./gradlew test`가 외부 서비스 없이 항상 통과하도록 복구 |
| 5 | **Refresh Token 쿠키 Path 수정(`/api/v1/auth`) 및 `interceptors.js` `_isRetry` 가드 추가** | 높음 | 낮음 | 토큰 자동 재발급·로그아웃 정상화 및 무한 재시도 방지 |
| 6 | **회원 탈퇴 API 정합성 수정 (`userApi.js` 경로 + `UserController` `@CurrentUser User` 타입)** | 중간 | 낮음 | 현재 완전히 깨진 탈퇴 기능 복구 |
| 7 | **좋아요 Redis 캐시–DB 동기화 보강 (Cold Cache 초기화, `KEYS` -> `SCAN`/Set 전환)** | 높음 | 중간 | `WORKFLOWS.md` Good target. 음수 카운트 방지 및 Redis 블로킹 해소 |
| 8 | **핵심 영역 동작 테스트 추가 (Auth/JWT, Like, User, Frontend API/Interceptors/Comment)** | 높음 | 중간 | `BACKLOG-SEED.md` #4. 리팩터링 전 회귀 안전망 확보 |
| 9 | **게시글 수정 null `postImageKey` 가드 및 HTML 이스케이프 이중 표시 정리** | 중간 | 낮음 | `PostService.updatePost` NPE/S3 오류 및 `&quot;` 노출 버그 수정 |
| 10 | **S3 Presigned URL 만료 시간 수정(10h → 10m) 및 `JwtAuthenticationFilter` 에러 응답 직렬화** | 중간 | 낮음 | ObjectMapper 사용으로 통일, 서명 TTL 축소 |
| 11 | **프론트엔드 런타임/패키지 정리 (Node 20/22 LTS, `jest`를 `devDependencies`로 이동, `package.json` 메타·Lucide 버전 고정, Nginx `server_name` 오타)** | 중간 | 낮음 | `BACKLOG-SEED.md` #5 포함 |
| 12 | **백엔드/프론트엔드 문서 현행화 (`BACKEND_DESIGN.md`, `WORKFLOWS.md` 깨진 링크, `PostRepository` 목록 조회 N+1 검토)** | 낮음 | 낮음 | 실제 구현(Redis String, JPA)과 문서 일치화 |
| 13 | **프론트엔드 디자인 토큰 정리 (`apps/frontend/DESIGN.md` 4·5절)** | 중간 | 중간 | `BACKLOG-SEED.md` #3. 화면 단위로 분할 권장 |
