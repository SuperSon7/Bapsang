# #145 공개 피드와 댓글 페이지 인덱스

#58의 수동 검증용 SQL이다. **새 폐기용 MySQL 8 합성 DB만 허용한다.**
기존 DB 접속과 운영 적용은 승인되지 않았다. 앱 시작·배포 경로에 연결하지 않는다.

## 실행 전 중단 기준

`apps/backend/docs/sql/145-paging-indexes`에서 MySQL CLI 배치 모드를 쓴다.
아래 `$port`와 `$db`는 직접 생성한 전용 루프백 인스턴스와 합성 스키마로 설정한다.
실행 전에 프로세스와 데이터 디렉터리의 소유권을 확인한다. 다른 쓰기와 DDL을 중단한다.
예시는 Bash이며 비밀번호는 프롬프트에서 입력한다. 오류를 무시하는 `--force`는 금지한다.

```bash
check_db() {
  mysql --no-defaults --protocol=TCP -h 127.0.0.1 -P "${port:?}" -u root -p -B -r -D "${db:?}"
}
check_db < 00-check.sql > before.tsv
```

`00-check.sql`은 조회 전용이다. 아래를 **직접 대조한 뒤에만** 다음 단계로 넘어간다.

1. 서버·포트·DB가 일치하고 MySQL 8.0 InnoDB, FK 검사 ON인지 확인한다.
   Hibernate 매핑 기준 두 테이블의 PK는 단일 `id varchar(26)`, `created_at`은
   `datetime(6)`이다. `posts.post_status`는 ACTIVE/BLOCKED/REPORTED enum,
   `comment.post_id`, `parent_id`, `comment_group`은 nullable varchar(26)이다.
   문자셋·정렬 규칙(실험은 utf8mb4_0900_ai_ci), 열 정의나 FK 구성이 다르면 중단한다.
2. 인덱스 후보 조회 결과는 `comment(post_id)` 하나만 허용한다.
   동명, 다른 이름의 동등 키, 긴 키의 선두 열 일치, PK가 암묵적으로 붙는 짧은 키,
   접두 길이·방향·표현식·가시성 차이는 SHOW CREATE와 함께 검토한다. 겹치면 중단하며 기존 키를 삭제하지 않는다.
3. `comment.post_id → posts.id`를 지원하는 원래 단일 키의 **인덱스 이름**을 기록한다.
   제약 이름으로 추정하지 않는다. 영숫자와 밑줄 1~64자, 일반 비고유 visible BTREE,
   전체 열 ASC, 별도 옵션·설명 없음만 지원한다. 두 작성자 FK와 지원 키도 기록한다.
4. 다섯 테이블 전체를 PK 순으로 내보내고 아래 조회 결과와 계획을 보관한다.
   디스크와 메타데이터 잠금 여유를 확인한다. INPLACE와 LOCK=NONE을 지원하지 않으면 중단한다.
   온라인 DDL도 메타데이터 잠금과 임시 공간이 필요하다.

## 추가와 복구

```bash
check_db < 10-up.sql && check_db < 00-check.sql > after.tsv
```

각 ALTER는 개별 커밋된다. 세 키의 이름·열 순서·ASC·비고유 여부를 검사한다.
InnoDB는 `idx58_roots`가 FK를 지원하면 자동 생성된 `post_id` 키를 없앨 수 있다.
이외의 기존 키나 제약이 바뀌면 중단한다. 아래 검증을 반복한다.

세 ALTER가 모두 성공하고 전후 기록으로 이번에 생성한 세 키임을 확인한 경우에만
`original`에 before.tsv의 실제 인덱스 이름을 지정한다. 현재 상태도 after.tsv와 같아야 한다.

```bash
[[ ${original:-} =~ ^[A-Za-z0-9_]{1,64}$ ]] || exit 1
{ printf "SET @original_fk_index='%s';\n" "$original"; cat 20-down.sql; } | check_db &&
  check_db < 00-check.sql > restored.tsv
```

전체 복구는 세 키의 정의와 원래 키 입력을 검사한다. 불일치 시 PREPARE 오류로 멈춘다.
원래 이름의 정확성은 보관한 기록으로만 확인할 수 있다.
답글 키를 삭제한 후 원래 단일 키가 사라졌으면 같은 이름으로 복원하고, 남아 있으면 유지한다.
그 다음 루트, 피드 순으로 삭제한다. FK 검사는 끄지 않는다.
복원한 키는 명시적 인덱스여서 이후 자동 대체 여부가 달라질 수 있다.

부분 실패 시 전체 파일을 재실행하지 않는다. `00-check.sql`과 실행 로그로 성공분만 판별한다.
피드만 추가했으면 마지막 DROP만 사용한다. 루트까지 추가했으면 원래 키가 없을 때 먼저
`ALTER TABLE comment ADD INDEX 원래이름 (post_id), ALGORITHM=INPLACE, LOCK=NONE`으로
복원하고 확인 후 루트와 피드 DROP만 순서대로 실행한다. 복구 도중 실패해도 같은 기준으로
남은 단계만 검토한다. 소유권이 불명확하면 멈춘다.

전후 인덱스 정의와 FK를 이름별로 대조한다. 출력 순서와 통계값은 제외한다.
전체 데이터와 페이지 결과를 원본과 비교한다. 변경된 행이나 누락된 키가 없어야 한다.

## 합성 검증과 의존성

main 작업트리의 `docs/agent/PAGING-BASELINE.md` 2026-12-21 조건을 재구성했다.
MySQL 8.0.39에서 JDK 21 Hibernate MySQL 방언으로 만든 스키마에 세 키를 함께 적용했다.

- 회원 120, 글 2,400(끝자리 0 차단, 5 신고), 본문 각 3,072바이트, 좋아요 800,
  댓글 7,920(루트 2,480, 1단 4,960, 2단 480). 글과 루트의 시각은 8건씩 같다.
  P02399에 루트 480개와 각 1단 두 개, R00480과 R00460에 2단 400개와 80개를 배치한다.
- [#142](https://github.com/SuperSon7/Bapsang/pull/142) b6da701의 ACTIVE 피드(작성자 LEFT JOIN),
  [#144](https://github.com/SuperSon7/Bapsang/pull/144) b0d30d0의 P02399 루트(parent_id IS NULL, 작성자 INNER JOIN)를
  created_at DESC, id DESC로 size+1건 조회한다. 후속은 size번째의 (created_at, id)보다 작은 행만 읽는다.
- 답글은 반환 루트의 comment_group IN과 parent_id IS NOT NULL, 작성자 INNER JOIN을 사용한다.
  [#132](https://github.com/SuperSon7/Bapsang/pull/132) feb7e0c의 comment_group, created_at, id ASC 순서를 포함한다.
  이 쿼리 변경들은 별도 PR이며 인덱스 자체는 출력 순서를 보장하지 않는다.
- 적용 전·후·복구 후 `ANALYZE TABLE posts, comment, users`를 실행한다.
  각 SELECT의 `EXPLAIN ANALYZE`와 실제 SELECT의 Performance Schema
  `events_statements_history`에서 ROWS_EXAMINED와 SORT_ROWS를 기록한다.
  12개 조회의 모든 열과 행 순서를 대조한다.

| size | 피드 첫·후속 각각 | 루트 첫·후속 각각 | 답글 첫 | 답글 후속 |
|---|---:|---:|---:|---:|
| 20 | 2442 → 42 | 1962 → 42 | 8800 → 1320 | 8160 → 360 |
| 100 | 2602 → 202 | 2122 → 202 | 9280 → 2040 | 8320 → 600 |

표는 검사 행 수다. 각 계획은 해당 키를 선택했고 피드와 루트의 정렬 행은 0이었다.
답글은 parent_id가 정렬 열 사이에 있고 여러 그룹을 조회해 정렬이 남았다.
첫·후속 각각 440·120행과 680·200행을 모두 정렬했다. 답글 반환량은 제한하지 않는다.
복구 후 검사 행 수와 순서가 원래대로였고 두 FK 키 경로에서 데이터와 키 정의가 보존됐다.
분포와 통계에 따라 계획은 달라진다. 저장 공간과 쓰기 시 키 유지 비용이 늘며
운영 지연 시간, 동시 쓰기 영향, 실제 스키마와 적용 가능성은 검증하지 않았다.
