# MySQL 논리 모델과 도입 순서

[기획과 권한표](README.md) · [도메인과 거래 경계](domain.md)

## 관계

기존 [User](../../apps/backend/src/main/java/com/vani/week4/backend/user/entity/User.java)의 users.id만 참조한다. 기존 posts.id와 post_contents.post_id는 길이 26의 글 ID를 공유하는 별도 관계다.
새 기록과 자유글 사이에는 FK가 없다. 아래 그림은 커밋 시점의 관계다. 부모 판에서 나온 자식은 여러 개일 수 있다.

```mermaid
erDiagram
    users o|--o{ families : owns
    users ||--o{ family_members : joins
    families ||--o{ family_members : contains
    families ||--o{ family_invites : issues
    users ||--o{ family_invites : receives
    users ||--o{ recipes : writes
    families o|--o{ recipes : scopes
    recipes ||--|{ recipe_versions : has
    recipe_versions o|--o{ recipes : inspires
    users {
        varchar id PK
    }
    families {
        varchar id PK
        varchar owner_id FK
        varchar state
        datetime frozen_at
        datetime claim_until
        datetime archived_at
    }
    family_members {
        varchar family_id PK,FK
        varchar user_id PK,FK
    }
    family_invites {
        varchar id PK
        varchar family_id FK
        varchar target_id FK
    }
    recipes {
        varchar id PK
        varchar author_id FK
        varchar family_id FK
        varchar parent_id FK
        int parent_no FK
        bigint parent_epoch
        bigint share_epoch
        int current_no
        datetime detached_at
        datetime shared_at
    }
    recipe_versions {
        varchar recipe_id PK,FK
        int version_no PK
        varchar own_title
        longtext own_instructions
        varchar own_change_note
    }
```

## 열과 접근 경로

아래 목록이 제안 열 전체다. ID는 VARCHAR(26), 시각은 UTC DATETIME(6), 상태·범위는 VARCHAR(16)이다.
물음표만 NULL 허용이다. FK 양쪽 타입·문자셋·정렬 규칙은 실제 부모 열과 일치시킨다. 모든 PK가 유일하며 별도 유일 키는 UQ로 표시한다.
FK의 물리 삭제는 제한한다. 가족과 기록은 상태로 보존하고 가입 행은 이탈 시 제거한다. 인덱스는 괄호 안 순서대로 둔다.

| 테이블 | 열과 키 | 추가 인덱스와 용도 |
| --- | --- | --- |
| families | id PK, owner_id? FK → users.id, name VARCHAR(60), state 상태, frozen_at?·claim_until?·archived_at? 시각 | (owner_id, state) 소유권 정리, (state, claim_until) 기한 확인 |
| family_members | family_id FK → families.id, user_id FK → users.id, joined_at 시각, PK(family_id, user_id) | (user_id, family_id) 내 밥상 |
| family_invites | id PK, family_id FK → families.id, target_id FK → users.id, state 상태, issued_at·expires_at 시각, UQ(family_id, target_id) | (target_id, state, expires_at) 받은 초대, (family_id, state) 일괄 취소 |
| recipes | id PK, author_id FK → users.id, family_id? FK → families.id, scope 범위, state 상태, created_at·shared_at?·detached_at? 시각, current_no INT, first_shared_no? INT, share_epoch BIGINT, parent_id?·parent_no? 복합 FK → recipe_versions(recipe_id, version_no), parent_epoch? BIGINT | (author_id, state, created_at, id) 내 목록, (family_id, scope, state, shared_at, id) 밥상 목록, (parent_id, parent_no) 출처 참조, (family_id, author_id) 이탈 정리 |
| recipe_versions | recipe_id FK → recipes.id, version_no INT, own_title VARCHAR(100), own_instructions LONGTEXT, own_change_note? VARCHAR(500), created_at 시각, PK(recipe_id, version_no) | PK 역순으로 판 이력 조회, 추가 인덱스 없음 |

## 저장할 때 성립해야 하는 조건

- OPEN은 owner_id에 해당하는 가입 행이 정확히 하나이고 세 시각은 모두 비어 있다. 역할 열은 두지 않는다. 소유자 계정 제재 시 행은 유지해도 공동 접근은 거부한다.
- FROZEN은 소유자가 없고 archived_at은 비어 있다. frozen_at은 탈퇴 처리 시각, claim_until은 그로부터 UTC 720시간 뒤다. 남은 가입 행이 하나 이상이며 신규 가입을 막으므로 별도 후보 사본이 필요 없다.
- ARCHIVED는 소유자가 없고 archived_at이 필수다. FROZEN에서 전환하면 시작과 기한을 보존하고 OPEN에서 바로 전환하면 둘 다 비운다. 남은 가입과 판은 보존한다. 동결·보관 진입 시 대기 초대는 모두 취소한다.
- 동결과 보관은 recipes의 공유 범위를 일괄 변경하지 않는다. 탈퇴자 글은 별도로 철회한다. 남은 글은 OPEN과 소유자 활성 조건을 충족해야 다시 가족에게 보인다. 동결 중 철회된 글은 승계 후에도 PRIVATE이다.
- 초대는 가족·대상별 최신 한 행만 둔다. PENDING에서 ACCEPTED 또는 CANCELLED로 간다. 만료는 현재 시각이 발급 168시간 후인 expires_at 이상인지로 판단한다. 이탈 시 ACCEPTED는 가입 효력이 없다. 미가입자에게 다시 발급할 때 만료·취소·기수락 행을 새 ID의 PENDING으로 교체한다. 이전 시 대기 건을 취소한다.
- 기록은 ACTIVE, BLOCKED, DELETED 중 하나다. [계정 상태](../../apps/backend/src/main/java/com/vani/week4/backend/user/entity/UserStatus.java)가 REPORTED·BLOCKED이거나 기록이 BLOCKED이면 접근만 제한한다. 상태 복구만으로 철회된 공유를 되살릴 수 없다.
- 최초 PRIVATE, current_no 1, share_epoch 0으로 시작한다. 판은 1부터 연속이며 기존 판은 바꾸지 않는다. 현재 번호와 같은 판이 존재해야 한다. 순환 삽입을 피하려고 최신 번호는 응용 서비스가 판 추가와 함께 검증한다.
- 원본은 부모 세 열이 모두 비어 있고 FAMILY일 때만 family_id가 있다. 파생은 부모 세 열과 family_id가 모두 필수다. 부모와 같은 밥상에 고정하고 PUBLIC을 금지한다. 첫 판의 own_change_note에는 바꾼 이유를 반드시 적는다.
- 복합 FK만으로 일부 NULL을 막을 수 없어 응용 서비스가 부모 세 열의 일괄 존재 또는 부재를 검사한다. 판의 own_ 세 열에는 직접 입력한 일반 텍스트만 둔다. 가져온 값은 부모 판을 조회해 별도로 표시한다. 과거 판에도 복사본이나 사진 키를 두지 않는다.
- 가족 이탈·강퇴 시 본인 파생 글은 detached_at에 종료 시각을 남기고 비공개로 돌린다. 이 값은 지우지 않는다. 부모 참조는 내부에 고정하되 연결이 끝나면 본인 작성분 외에 출처 조회·수정·재공유·추가 계승을 모두 막는다.
- 부모는 생성 시 이미 존재하는 타인의 현재 공유 판으로 고정한다. 새 기록만 부모를 지정할 수 있어 순환할 수 없다. 부모의 부모가 이미 파생이면 거절한다. 두 단계 제한으로 모든 경로를 고정 횟수의 조인으로 판정한다.
- PRIVATE이면 first_shared_no와 shared_at은 비어 있다. 공유 시작 시 현재 판 번호와 시각을 각각 넣는다. 수정은 둘과 share_epoch를 유지한다. 공유 시작·철회·연결 종료·삭제 시 차수를 올린다. 철회·종료·삭제 시 PRIVATE으로 돌리고 두 값을 비운다. 원본은 family_id도 비운다.
- 계승 당시 부모의 share_epoch를 parent_epoch로 저장한다. 읽을 때 두 값의 일치와 first_shared_no ≤ parent_no ≤ current_no를 각 단계에서 확인한다. 부모가 나중에 수정돼도 제목과 내용은 참조한 판에서만 읽는다.
- 예를 들어 할머니가 1판을 차수 1로 공유하고 엄마가 (할머니 기록, 1, 1)을 참조한다. 2판으로 수정해도 연결은 유효하다. 철회 후 2판을 차수 3으로 공유하면 엄마와 내 기록 모두 차수 검사에 실패한다. 각자 자신의 모든 판에서 own_ 세 열만 읽고 가족 목록에는 두 글 모두 나오지 않는다. 새로 계승할 때만 (할머니 기록, 2, 3)을 쓴다.

## 승계와 복구 검증안

밥상 행을 잠근 뒤 읽은 DB의 UTC 시각을 판정 기준으로 쓴다. FROZEN이고 요청한 동결 시작값이 같으며 현재 시각이 claim_until 미만일 때만 남아 있는 활성 가입자가 승계한다.
조건부 변경 한 건이 성공하면 OPEN으로 전환하고 owner_id를 채우며 두 동결 시각을 비운다. 이전 요청 재전송으로 다음 동결을 승계할 수 없다.

| 상황 | 기대 결과 |
| --- | --- |
| 소유자 혼자 탈퇴 또는 동결 중 마지막 가입 제거 | 즉시 ARCHIVED로 전환하고 해당 시각을 기록한다. 제재로 비활성인 가입도 남은 인원에 포함하되 해제 전 승계는 거부한다. |
| 1월 1일 12시 UTC 탈퇴 후 1월 31일 12시 직전 두 명이 신청 | 잠금 후 기한 안에 조건을 만족한 첫 한 명만 성공한다. 승계 후에도 탈퇴자의 글과 철회한 참조는 열리지 않는다. |
| 마감 정각 또는 처리 지연 | 저장 상태가 FROZEN이어도 보관으로 판정하고 승계를 거부한다. 다음 쓰기에서 마감 시각을 archived_at으로 기록한다. 별도 작업 실행에 의존하지 않는다. |
| 장애 후 재시작 | 기존 기한으로 판정을 재개한다. 승계 거래가 취소되면 원래 동결 상태다. 시각이나 가입이 불명확하면 공동 접근을 막고 대조한다. |
| 보관 후 복구 요청 | 자동 재개·자동 삭제 없이 보존한다. 별도 오너 승인 전 복구 경로는 열지 않는다. 복구 시에도 탈퇴·철회 이력을 먼저 대조한다. |

## 조회와 페이징

내 목록은 author_id와 본인 기록 상태로 좁혀 부모 조인 없이 현재 판의 직접 작성분을 읽는다. 출처는 별도 권한을 통과할 때만 덧붙인다.
가족 목록은 family_id와 FAMILY로 좁힌 뒤 최신 판과 최대 두 단계의 부모를 조인한다. [읽기 정책](domain.md)의 경로 검사를 LIMIT보다 먼저 적용한다. 참조 불일치 시 가족 목록에서 제외한다.

내 목록은 created_at, 가족 목록은 shared_at을 쓰고 해당 시각과 id를 모두 내림차순으로 정렬한다. 다음 장은 마지막 반환 행보다 시각이 이르거나 같은 시각에 ID가 작은 행부터 21개를 읽어 20개를 보여 준다.
커서는 독자·목록 종류·가족과 마지막 정렬 쌍에 묶고 변조·다른 범위 재사용을 거부한다. 가족 목록은 매번 가입을 다시 확인한다.
수정으로 순서를 바꾸지 않는다. 오래된 비공개 글도 오늘 공유하면 오늘 순서에 놓인다. 공유·철회가 겹치면 목록을 새로 고쳐 처음부터 조회한다. 공개 목록은 이번 범위에 없다.

## 도입과 되돌리기

단계마다 비운영 환경에서 먼저 확인한다. 기존 글을 복사하거나 공개 상태를 추정하지 않는다. 새 쓰기를 연 뒤에는 이전 버전이 계정 제재를 누락할 수 있어 읽기까지 닫고 복구한다.

| 순서 | 진행 조건과 확인 | 실패 시 |
| --- | --- | --- |
| 1. 준비 | 1차 결합본의 사용자 키·상태 변경 경로와 실제 MySQL 정의를 확인한다. 새 테이블은 기능을 닫은 채 추가하고 기존 자유글·댓글·좋아요 결과를 비교한다. | 기능을 닫은 채 기존 경로만 사용한다. 미완료 제약과 인덱스를 대조하고 재개한다. |
| 2. 가족 | 시험 계정으로 동시 수락, 계정 탈퇴와 승계 경합, 마감 전후, 제재와 해제를 확인한다. | 공동 접근을 막고 가입·초대·동결 기한을 보존한다. 이전 앱에서 발생한 계정 변경을 대조할 때까지 재개하지 않는다. |
| 3. 기록 | 비공개 저장부터 가족 공유·계승까지 순차로 연다. 동시 수정 충돌, 동일 시각 21건, 중간 철회·재가입, 삭제와 계승 경합을 검증한다. | 기록 읽기·쓰기를 닫고 판 누락과 차수 불일치를 점검한다. 정당한 철회는 유지한다. 검증 전 재개하지 않는다. |
| 4. 후속 | #44 합의 후 공개 텍스트를 별도 검증한다. #138과 #139 검증 뒤 사진 참조 모델과 철회 경로를 별도 설계한다. | 공개·사진 전달을 끄고 기발급 URL 만료를 확인한다. 기존 객체와 자유글은 변경하지 않는다. |

## 확정 사항과 남은 판단

**오너 확정 ①** 상위 철회 후에도 각 작성자의 직접 작성분은 보존하고 본인 열람을 허용한다. 가져온 내용·사진·출처는 모든 하위 판에서 차단한다.

**오너 확정 ②** 소유자 자진 회원 탈퇴를 즉시 허용하고 남은 가족에게 탈퇴 시점부터 30일간 동결 상태에서 승계 기회를 준다.

아래 항목과 위의 세부 운영 방식은 제안이다. 실제 적용 전에 결정한다.

1. 제품 오너는 초대 대상 지정, 7일 기한, 두 단계 계승 한도, 첫 유효 신청자 승계 방식, 동결 중 허용 동작과 보관 후 복구 기준을 정한다. 결정 전에는 시험 계정만 쓴다.
2. 운영 오너는 신고·차단의 범위와 해제 절차를 정한다. 결정 전에는 접근만 제한하고 가입과 기록을 보존한다.
3. 데이터 오너는 삭제 표식 뒤 본문과 작성자 참조의 보존 기한, 파기·복구 절차와 계정 물리 삭제 충돌을 검토한다. 합의 전 실제 가족 데이터 수집과 운영 전환은 보류한다.
4. 공개 범위와 사진은 [선행 논의](README.md)별 승인과 비운영 검증을 거친다. 이 문서는 API나 DDL 적용을 승인하지 않는다.
