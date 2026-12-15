# 💊 우리 동네 실시간 약국 & 비상약 카드

공공데이터포털의 전국 약국 정보를 기반으로 현재 영업 중인 약국을 실시간 판별하고, 인앱 도보 길찾기 및 개인 맞춤형 복용·알레르기 정보를 관리할 수 있는 웹 애플리케이션입니다.

## 🔗 배포 주소
- **GitHub Pages:** https://kminmouse.github.io/여기에-레포명-입력/

## 🛠️ 기술 스택
- **Frontend:** Vanilla JavaScript (ES Modules), HTML5, CSS3
- **Backend / Auth / DB:** Firebase Authentication, Cloud Firestore
- **Open API & Map:**
  - 국립중앙의료원_전국 약국 정보 조회 서비스 (`data.go.kr`)
  - Kakao Maps JavaScript SDK & OSRM 도보 경로 탐색 API

## ✨ 주요 구현 기능
1. **회원가입 및 로그인 (Firebase Authentication)**
   - 이메일 형식 검증, 비밀번호, 사용자 이름(DisplayName) 등록 및 상단 로그인 상태 표시
2. **지역·요일별 약국 조회 및 실시간 영업 상태 판별**
   - 시·도, 시·군·구, 요일별 약국 검색 및 현재 시각 기준 `🟢 지금 영업중` / `🔥 마감 임박` / `⚪ 영업 종료` 배지 자동 표시
3. **인앱 카카오맵 실제 도보 경로 안내**
   - 브라우저 위치 정보(GPS)와 OSRM 라우팅을 결합하여 외부 앱 이탈 없이 지도 위 실제 도로 경로선과 도보 예상 시간 표시
4. **Firestore 연동 기능 2가지**
   - **내 알레르기·복용약 카드:** 약국 방문 시 약사에게 바로 보여줄 기저질환·알레르기·상비약 정보 저장
   - **단골 약국 북마크 & 한줄 메모:** 자주 이용하는 약국 즐겨찾기 등록/삭제 및 방문 목적·특이사항 메모 관리