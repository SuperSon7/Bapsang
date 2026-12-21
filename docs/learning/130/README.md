# 좋아요 조회의 캐시 MISS 경합 (#130)

기준은 #140 `d870c87`이다. 토글은 관계를 커밋한 뒤 절대값을 Redis에 쓴다. #125·#126의 토글 중 증감 방식으로 얻은 예전 측정값은 [이슈의 과거 재현](https://github.com/SuperSon7/Bapsang/issues/130)에 있다.

## 고정한 실행 순서

1. 새 글과 회원 두 명을 만들고 Redis DB 1의 해당 글 키가 비어 있는지 확인한다.
2. 읽기 트랜잭션이 DB에서 0을 얻은 직후 래치를 연다. 별도 스레드에서 다른 회원이 토글하고 커밋한다. 토글이 반환되고 Redis가 1인지 확인한 뒤 읽기를 재개한다.
3. 일반 경합에서는 조회 응답, 커밋 관계 수, Redis, 다음 HIT와 배치 두 회차의 게시글 수를 읽는다. 키 소실 실험에서는 같은 캐시 구현의 두 번째 GET 바로 앞에서 이 글의 키만 삭제하고 실제 GET을 실행한다.

| 관찰 | 수정 전 | 수정 후 |
| --- | --- | --- |
| 늦은 조회 응답 / 다음 HIT | 0 / 0 | 1 / 1 |
| 커밋 관계 / Redis / 첫 배치 / 둘째 배치 | 1 / 0 / 0 / 0 | 1 / 1 / 1 / 1 |
| SETNX 경쟁에서 진 뒤 승자 키가 사라진 경우 | 최초 DB 수를 반환하는 중간 커밋의 응답 0 | 새 READ COMMITTED 트랜잭션에서 1 반환. 키는 비어 있고 다음 일반 MISS가 1로 복구 |

## 승인한 선택과 비용

- HIT는 GET 1회다. 순차 MISS는 GET·DB COUNT·SETNX 각 1회, 다음 HIT는 GET 1회다. 기존 Map 대역에 `putIfAbsent`를 추가해 조건부 저장도 실제처럼 처리하고 명령 단언을 SET에서 SETNX로 바꿨다.
- 저장 경쟁에서 지면 GET 1회가 추가된다. 재조회에서 키가 사라졌을 때만 별도 커넥션이 필요할 수 있는 새 읽기 트랜잭션을 연다. 이때는 DB를 다시 읽고 Redis에 쓰지 않는다.
- 검사 범위는 토글이 값을 기록한 뒤 조건부 저장이 실패한 순서다. 조건부 저장 시점 전에 키가 생겼다가 이미 사라진 경우는 구분할 수 없다. 응답 직후 다른 커밋이 일어날 수 있고, 운영 발생률·지연 및 풀 포화 시 성능은 미측정이다.

## 재현과 검증 결과

JDK 21, H2와 MySQL 8.0.39(REPEATABLE READ), 엔진별 전용 루프백 Redis DB 1에서 실행했다. MySQL 검증은 테스트 데이터소스 자동 교체를 끄고 MySQL 방언을 지정했다. 아래 명령은 격리한 DB와 Redis를 테스트 프로필에 연결한 뒤 `apps/backend`에서 실행한다.

```sh
./gradlew test --tests '*LikeRedisIntegrationTest.lateMissReturnsTheCommittedWinnerAndBatchesKeepItsCount' --rerun-tasks
./gradlew test --tests '*LikeRedisIntegrationTest.disappearingWinnerReturnsFreshCommittedCountWithoutRepopulatingTheKey' --rerun-tasks
./gradlew test --tests '*Like*' --tests '*PostIntegrationTest' --rerun-tasks
./gradlew test bootJar --rerun-tasks
```

각 엔진에서 같은 Redis로 대상 35/35를 두 번, 전체 57/57과 JAR 생성을 확인했다. 임시 사본에서 무조건 SET으로 되돌리면 두 엔진 모두 첫 경합 테스트가 실패했다. 키 소실 후 호출자의 트랜잭션에서 다시 COUNT하는 변이는 H2에서 1을 반환해 통과했지만 MySQL RR에서는 0을 반환해 실패했다.

오너 개인의 예상·실험 해석·자기 설명은 미작성이다.
