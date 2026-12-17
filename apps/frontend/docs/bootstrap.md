# 페이지 초기화

공통 헤더·푸터를 쓰는 페이지는 HTML에 `type="module"`로 `/src/shared/bootstrap.js`를 선언한 뒤 페이지 모듈을 선언합니다. 두 스크립트에 `async`를 붙이지 않아야 문서에 적힌 순서로 실행되고 페이지의 `DOMContentLoaded` 처리기도 제때 등록됩니다.

1. 부트스트랩은 로컬 Lucide를 불러옵니다. API·이미지 클라이언트와 갱신 모듈은 Express가 `/assets/lib/axios/`에 제공하는 설치된 Axios의 브라우저 ESM 파일을 직접 import합니다.
2. `/auth/config.js`가 인증 모드를 설정한 뒤 `authStore.js`가 저장소를 초기화합니다. 로컬 Keycloak 사용자의 복원 완료는 `authStore.ready`로 기다립니다.
3. `layout.js`가 헤더·푸터를 가져옵니다. 요청이 실패하거나 응답에 헤더·푸터가 없으면 안내와 홈·로그인 링크를 표시합니다. 화면과 헤더는 필요한 토스트 모듈을 직접 가져옵니다.

랜딩은 자체 헤더와 애니메이션을 사용하므로 `landing.script.js`에서 아이콘만 가져옵니다. 공개 프로필은 스크립트 없이 표시하는 정적 안내 페이지입니다.

아이콘은 npm `lucide@1.94.0`의 `dist/umd/lucide.min.js`를 `public/assets/lib/`에 라이선스와 함께 보관합니다. 기존 CDN 응답과 동일한 파일을 앱에서 제공하므로 외부 요청 없이 같은 아이콘을 표시합니다. 업그레이드할 때는 npm 배포 파일·라이선스와 `src/shared/icons.js`의 버전 경로를 함께 바꿉니다.
