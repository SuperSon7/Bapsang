# MySQL 논리 모델과 도입 순서

[기획과 권한표](README.md) · [도메인과 거래 경계](domain.md)

## 관계

기존 [User](../../apps/backend/src/main/java/com/vani/week4/backend/user/entity/User.java)의 users.id만 참조한다. 기존 posts.id와 post_contents.post_id는 길이 26의 글 ID를 공유하는 별도 관계다.
새 기록과 자유글 사이에는 FK가 없다. 아래 그림은 커밋 시점의 관계다. 부모 판에서 나온 자식은 여러 개일 수 있다.

```mermaid
erDiagram
    users ||--o{ families : owns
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
    }
    recipe_versions {
        varchar recipe_id PK,FK
        int version_no PK
    }
```

## 열과 접근 경로

아래 목록이 제안 열 전체다. ID는 VARCHAR(26), 시각은 UTC DATETIME(6), 상태·범위는 VARCHAR(16)이다.
물음표만 NULL 허용이다. FK 양쪽 타입·문자셋·정렬 규칙은 실제 부모 열과 일치시킨다. 모든 PK가 유일하며 별도 유일 키는 UQ로 표시한다.
FK의 물리 삭제는 제한한다. 가족과 기록은 상태로 닫고 가입 행은 이탈 시 제거한다. 인덱스는 괄호 안 순서대로 둔다.

| 테이블 | 열과 키 | 추가 인덱스와 용도 |
| --- | --- | --- |
| families | id PK, owner_id FK → users.id, name VARCHAR(60), closed_at? 시각 | (owner_id, closed_at) 소유권 정리 |
| family_members | family_id FK → families.id, user_id FK → users.id, joined_at 시각, PK(family_id, user_id) | (user_id, family_id) 내 밥상 |
| family_invites | id PK, family_id FK → families.id, target_id FK → users.id, state 상태, issued_at·expires_at 시각, UQ(family_id, target_id) | (target_id, state, expires_at) 받은 초대, (family_id, state) 일괄 취소 |
| recipes | id PK, author_id FK → users.id, family_id? FK → families.id, scope 범위, state 상태, created_at 시각, current_no INT, first_shared_no? INT, share_epoch BIGINT, parent_id?·parent_no? 복합 FK → recipe_versions(recipe_id, version_no), parent_epoch? BIGINT | (author_id, state, created_at, id) 내 목록, (family_id, scope, state, created_at, id) 밥상 목록, (parent_id, parent_no) 출처 참조, (family_id, author_id) 이탈 정리 |
| recipe_versions | recipe_id FK → recipes.id, version_no INT, title VARCHAR(100), instructions LONGTEXT, change_note? VARCHAR(500), created_at 시각, PK(recipe_id, version_no) | PK 역순으로 판 이력 조회, 추가 인덱스 없음 |

## 저장할 때 성립해야 하는 조건

- 열린 밥상은 closed_at이 없고 owner_id에 해당하는 가입 행이 정확히 하나다. 역할 열은 두지 않는다. 닫힌 밥상은 마지막 소유자 ID만 남기고 가입과 유효 초대가 없다.
- 초대는 가족·대상별 최신 한 행만 둔다. 발급자는 현재 소유자이며 이전 시 대기 건을 취소한다. PENDING에서 ACCEPTED 또는 CANCELLED로만 간다. 만료는 현재 시각이 expires_at 이상인지로 판단한다. expires_at은 issued_at에서 168시간 뒤다. 재발급은 기존 행을 새 ID의 PENDING으로 교체한다.
- 기록은 ACTIVE, BLOCKED, DELETED, INVALID 중 하나다. INVALID는 이탈한 파생 작성자나 제재된 계정의 기록에 쓴다. [계정 상태](../../apps/backend/src/main/java/com/vani/week4/backend/user/entity/UserStatus.java)가 ACTIVE를 벗어나면 제재 정리 규칙을 적용하는 보수적 안이다. REPORTED 처리도 오너 합의가 필요하다.
- 최초 PRIVATE, current_no 1, share_epoch 0으로 시작한다. 판은 1부터 연속이며 기존 판은 바꾸지 않는다. 현재 번호와 같은 판이 존재해야 한다. 순환 삽입을 피하려고 최신 번호는 응용 서비스가 판 추가와 함께 검증한다.
- 원본은 부모 세 열이 모두 비어 있고 FAMILY일 때만 family_id가 있다. 파생은 부모 세 열과 family_id가 모두 필수다. 부모와 같은 밥상에 고정하고 PUBLIC을 금지한다. 첫 판의 change_note에는 바꾼 이유를 반드시 적는다.
- 부모는 생성 시 이미 존재하는 타인의 현재 공유 판으로 고정한다. 새 기록만 부모를 지정할 수 있어 순환할 수 없다. 부모의 부모가 이미 파생이면 거절한다. 두 단계 제한으로 모든 경로를 고정 횟수의 조인으로 판정한다.
- PRIVATE이면 first_shared_no는 비어 있다. FAMILY나 PUBLIC을 시작할 때 current_no를 넣는다. 수정은 share_epoch를 유지한다. 공유 시작·철회·무효화는 차수를 올리고 철회 시 최초 공유 판도 비운다. 차단·삭제·무효화 시 PRIVATE으로 닫되 파생의 가족과 부모 정보는 내부에만 유지한다.
- 계승 당시 부모의 share_epoch를 parent_epoch로 저장한다. 읽을 때 두 값의 일치와 first_shared_no ≤ parent_no ≤ current_no를 각 단계에서 확인한다. 부모가 나중에 수정돼도 제목과 내용은 참조한 판에서만 읽는다.
- 예를 들어 할머니가 1판을 차수 1로 공유하고 엄마가 (할머니 기록, 1, 1)을 참조한다. 2판으로 수정해도 연결은 유효하다. 철회 후 2판을 차수 3으로 공유하면 엄마와 내 기록 모두 차수 검사에서 제외된다. 새로 계승할 때만 (할머니 기록, 2, 3)을 쓴다.

## 조회와 페이징

내 목록은 author_id, 가족 목록은 family_id와 FAMILY로 좁힌다. 최신 판을 붙이고 본인·부모·조부모 기록의 상태와 권한을 [읽기 정책](domain.md)에 따라 한 문장에서 검사한다.
원본은 부모가 없어도 통과하지만 파생의 필수 조인이 실패하면 탈락한다. 권한 필터를 LIMIT보다 먼저 적용한다.

created_at과 id를 모두 내림차순으로 정렬한다. 다음 장은 마지막 반환 행보다 시각이 이르거나 같은 시각에 ID가 작은 행부터 21개를 읽어 20개를 보여 준다.
커서는 독자·목록 종류·가족과 마지막 정렬 쌍에 묶고 변조·다른 범위 재사용을 거부한다. 매번 가입을 다시 확인한다.
수정으로 순서를 바꾸지 않는다. 도중에 새로 공유된 오래된 글은 새로고침 시 다시 찾는다. 공개 목록은 이번 범위에 없다.

## 도입과 되돌리기

단계마다 비운영 환경에서 먼저 확인한다. 기존 글을 복사하거나 공개 상태를 추정하지 않는다. 새 쓰기를 연 뒤에는 이전 버전이 계정 제재를 누락할 수 있어 읽기까지 닫고 복구한다.

| 순서 | 진행 조건과 확인 | 실패 시 |
| --- | --- | --- |
| 1. 준비 | 1차 결합본의 사용자 키·상태 변경 경로와 실제 MySQL 정의를 확인한다. 새 테이블은 기능을 닫은 채 추가하고 기존 자유글·댓글·좋아요 결과를 비교한다. | 기능을 닫은 채 기존 경로만 사용한다. 미완료 제약과 인덱스를 대조하고 재개한다. |
| 2. 가족 | 개설과 초대만 시험 계정에 연다. 동시 수락, 탈퇴·제재와 이전 경합 후 유일성과 열린 밥상의 소유자를 검사한다. | 신규 접근을 중단하고 가입·초대 행을 보존한다. 계정 변경분과 대조해 불명확한 가입은 차단한다. |
| 3. 기록 | 비공개 저장부터 가족 공유·계승까지 순차로 연다. 동시 수정 충돌, 동일 시각 21건, 중간 철회·재가입, 삭제와 계승 경합을 검증한다. | 기록 읽기·쓰기를 닫고 판 누락과 차수 불일치를 점검한다. 정당한 철회는 유지한다. 검증 전 재개하지 않는다. |
| 4. 후속 | #44 합의 후 공개 텍스트를 별도 검증한다. #138과 #139 검증 뒤 사진 참조 모델과 철회 경로를 별도 설계한다. | 공개·사진 전달을 끄고 기발급 URL 만료를 확인한다. 기존 객체와 자유글은 변경하지 않는다. |

## 구현 전에 오너가 정할 일

1. 제품 오너는 초대 대상 계정을 노출 없이 지정하는 방식, 7일 기한, 두 단계 계승 한도와 재공유 시 복구 불가 안내를 결정한다. 결정 전에는 시험 계정만 쓴다.
2. 운영 오너는 신고만으로 영구 무효화할지, 소유자 제재 시 전원 이탈 대신 복구 기회를 둘지 정한다. 결정 전에는 해당 밥상 접근을 닫는다.
3. 데이터 오너는 삭제 표식 뒤 본문과 작성자 참조의 보존 기한, 파기·복구 절차와 계정 물리 삭제 충돌을 검토한다. 합의 전 실제 가족 데이터 수집과 운영 전환은 보류한다.
4. 공개 범위와 사진은 [선행 논의](README.md)별 승인과 비운영 검증을 거친다. 이 문서는 API나 DDL 적용을 승인하지 않는다.
