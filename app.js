import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    updateProfile,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
    getFirestore,
    doc,
    setDoc,
    getDoc,
    deleteDoc,
    collection,
    getDocs,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// ==========================================
// 1. 본인 키로 교체할 부분 (필수)
// ==========================================
const firebaseConfig = {
    apiKey: "AIzaSyBE2OUKir78yPi-0g6MF59c0xaXlU7PlkU",
    authDomain: "rlakf-92289.firebaseapp.com",
    projectId: "rlakf-92289",
    storageBucket: "rlakf-92289.firebasestorage.app",
    messagingSenderId: "547459975187",
    appId: "1:547459975187:web:ba7ebd4c28ec12c7bb57e6"
};

// 공공데이터포털 일반 인증키 (Encoding 키 그대로 붙여넣기)
const SERVICE_KEY = "83048396a6093d92be2298098e7d3737f2cc077333bc6a795268044d5ebb44c2";
// ==========================================

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let isSignupMode = false;
let currentPharmacies = [];
let savedBookmarks = {};
let userCoords = null; // { lat, lon } 저장용

// 카카오맵 객체 관리 변수
let kakaoMapInstance = null;
let mapOverlays = [];

// DOM 요소
const userStatusEl = document.getElementById("user-status");
const authSection = document.getElementById("auth-section");
const tabLogin = document.getElementById("tab-login");
const tabSignup = document.getElementById("tab-signup");
const nameField = document.getElementById("name-field");
const authForm = document.getElementById("auth-form");
const authSubmitBtn = document.getElementById("auth-submit-btn");
const authErrorEl = document.getElementById("auth-error");

const searchForm = document.getElementById("search-form");
const openNowOnlyCheckbox = document.getElementById("open-now-only");
const sortBySelect = document.getElementById("sort-by");
const currentClockEl = document.getElementById("current-clock");
const pharmacyListEl = document.getElementById("pharmacy-list");
const resultCountEl = document.getElementById("result-count");

const mapSection = document.getElementById("map-section");
const mapTargetTitleEl = document.getElementById("map-target-title");
const mapRouteInfoEl = document.getElementById("map-route-info");
const closeMapBtn = document.getElementById("close-map-btn");

const healthGuideEl = document.getElementById("health-guide");
const healthFormWrap = document.getElementById("health-form-wrap");
const allergyInput = document.getElementById("allergy-input");
const kitInput = document.getElementById("kit-input");
const saveHealthBtn = document.getElementById("save-health-btn");

const bookmarkGuideEl = document.getElementById("bookmark-guide");
const bookmarkListEl = document.getElementById("bookmark-list");

function updateClock() {
    const now = new Date();
    const days = ["일", "월", "화", "수", "목", "금", "토"];
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    currentClockEl.textContent = `기준 시각: ${days[now.getDay()]}요일 ${hh}:${mm}`;
}
updateClock();
setInterval(updateClock, 30000);

// ------------------------------------------
// 2. 회원가입 / 로그인 UI 및 처리
// ------------------------------------------
function openAuthModal(signup = false) {
    isSignupMode = signup;
    authSection.classList.remove("hidden");
    authErrorEl.textContent = "";
    if (signup) {
        tabSignup.classList.add("active");
        tabLogin.classList.remove("active");
        nameField.classList.remove("hidden");
        document.getElementById("auth-name").required = true;
        authSubmitBtn.textContent = "회원가입 완료";
    } else {
        tabLogin.classList.add("active");
        tabSignup.classList.remove("active");
        nameField.classList.add("hidden");
        document.getElementById("auth-name").required = false;
        authSubmitBtn.textContent = "로그인";
    }
}

tabLogin.addEventListener("click", () => openAuthModal(false));
tabSignup.addEventListener("click", () => openAuthModal(true));
document.getElementById("close-auth-btn").addEventListener("click", () => {
    authSection.classList.add("hidden");
});

authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    authErrorEl.textContent = "";

    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value;
    const name = document.getElementById("auth-name").value.trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        authErrorEl.textContent = "올바른 이메일 형식을 입력해주세요.";
        return;
    }

    try {
        if (isSignupMode) {
            if (!name) {
                authErrorEl.textContent = "이름(표시명)을 입력해주세요.";
                return;
            }
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            await updateProfile(cred.user, { displayName: name });
            await setDoc(doc(db, "users", cred.user.uid), {
                name,
                email,
                allergy: "",
                kit: "",
                createdAt: serverTimestamp()
            });
            renderUserHeader(cred.user, name);
        } else {
            await signInWithEmailAndPassword(auth, email, password);
        }
        authForm.reset();
        authSection.classList.add("hidden");
    } catch (err) {
        console.error(err);
        authErrorEl.textContent = "인증 실패: 이메일/비밀번호를 확인하거나 이미 가입된 계정인지 확인하세요.";
    }
});

function renderUserHeader(user, fallbackName = "") {
    if (user) {
        const displayName = user.displayName || fallbackName || user.email.split("@")[0];
        userStatusEl.innerHTML = `
      <span>👋 <strong>${escapeHtml(displayName)}</strong>님</span>
      <button id="logout-btn" class="btn btn-ghost">로그아웃</button>
    `;
        document.getElementById("logout-btn").addEventListener("click", () => signOut(auth));
    } else {
        userStatusEl.innerHTML = `<button id="open-auth-btn" class="btn btn-primary">로그인 / 회원가입</button>`;
        document.getElementById("open-auth-btn").addEventListener("click", () => openAuthModal(false));
    }
}

onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (user) {
        let name = user.displayName;
        const userSnap = await getDoc(doc(db, "users", user.uid));
        if (userSnap.exists()) {
            const data = userSnap.data();
            if (!name) name = data.name;
            allergyInput.value = data.allergy || "";
            kitInput.value = data.kit || "";
        }
        renderUserHeader(user, name);

        healthGuideEl.textContent = "약국 방문 시 약사님께 아래 정보를 바로 보여주세요.";
        healthFormWrap.classList.remove("hidden");

        bookmarkGuideEl.textContent = "단골 약국 목록과 개인 방문 메모가 계정에 자동 저장됩니다.";
        await loadBookmarks();
    } else {
        renderUserHeader(null);
        healthGuideEl.textContent = "로그인하면 약사님께 바로 보여줄 주의사항과 상비약 정보를 저장할 수 있습니다.";
        healthFormWrap.classList.add("hidden");
        allergyInput.value = "";
        kitInput.value = "";

        savedBookmarks = {};
        bookmarkGuideEl.textContent = "로그인하면 약국을 북마크하고 방문 메모를 남길 수 있습니다.";
        renderBookmarks();
    }
    renderPharmacies();
});

saveHealthBtn.addEventListener("click", async () => {
    if (!currentUser) return;
    await setDoc(
        doc(db, "users", currentUser.uid),
        {
            allergy: allergyInput.value.trim(),
            kit: kitInput.value.trim()
        },
        { merge: true }
    );
    saveHealthBtn.textContent = "✅ 저장 완료!";
    setTimeout(() => {
        saveHealthBtn.textContent = "내 건강 카드 저장";
    }, 1200);
});

// ------------------------------------------
// 3. 인앱 카카오맵 & 내 위치 기반 경로 표시
// ------------------------------------------
closeMapBtn.addEventListener("click", () => {
    mapSection.classList.add("hidden");
});

function clearMapOverlays() {
    mapOverlays.forEach((obj) => obj.setMap(null));
    mapOverlays = [];
}

function showInAppRoute(pharmacy) {
    const lat = parseFloat(pharmacy.wgs84Lat);
    const lon = parseFloat(pharmacy.wgs84Lon);

    if (Number.isNaN(lat) || Number.isNaN(lon)) {
        alert("이 약국은 좌표 정보가 제공되지 않습니다.");
        return;
    }

    if (!window.kakao || !window.kakao.maps) {
        alert("카카오맵 SDK가 로드되지 않았습니다. JavaScript 키와 도메인 등록을 확인하세요.");
        return;
    }

    mapSection.classList.remove("hidden");
    mapSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
    mapTargetTitleEl.textContent = `🗺️ ${pharmacy.dutyName} 실제 경로 안내`;
    mapRouteInfoEl.textContent = "현재 위치에서 실제 이동 경로를 탐색 중입니다...";

    const targetPos = new kakao.maps.LatLng(lat, lon);
    const container = document.getElementById("kakao-map");

    if (!kakaoMapInstance) {
        kakaoMapInstance = new kakao.maps.Map(container, {
            center: targetPos,
            level: 4
        });
    } else {
        kakaoMapInstance.relayout();
        kakaoMapInstance.setCenter(targetPos);
    }

    clearMapOverlays();

    const targetMarker = new kakao.maps.Marker({
        map: kakaoMapInstance,
        position: targetPos
    });
    const targetInfo = new kakao.maps.InfoWindow({
        content: `<div style="padding:6px 10px;font-size:12px;font-weight:700;color:#0f766e;">🏥 ${escapeHtml(pharmacy.dutyName)}</div>`
    });
    targetInfo.open(kakaoMapInstance, targetMarker);
    mapOverlays.push(targetMarker, targetInfo);

    if (!navigator.geolocation) {
        mapRouteInfoEl.textContent = `주소: ${pharmacy.dutyAddr} (브라우저 위치 기능 미지원)`;
        return;
    }

    navigator.geolocation.getCurrentPosition(
        async (pos) => {
            const myLat = pos.coords.latitude;
            const myLon = pos.coords.longitude;
            const myPos = new kakao.maps.LatLng(myLat, myLon);

            const myBadge = new kakao.maps.CustomOverlay({
                map: kakaoMapInstance,
                position: myPos,
                content: `<div style="background:#2563eb;color:#fff;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:700;box-shadow:0 2px 4px rgba(0,0,0,0.3);">📍 내 위치</div>`,
                yAnchor: 1.2
            });
            mapOverlays.push(myBadge);

            const bounds = new kakao.maps.LatLngBounds();
            bounds.extend(myPos);
            bounds.extend(targetPos);

            try {
                // OSRM 도보(foot) 실제 도로 경로 탐색 (API 키 불필요, 경도,위도 순서)
                const osrmUrl = `https://router.project-osrm.org/route/v1/foot/${myLon},${myLat};${lon},${lat}?overview=full&geometries=geojson`;
                const res = await fetch(osrmUrl);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);

                const data = await res.json();
                const route = data.routes?.[0];
                if (!route || !route.geometry?.coordinates) {
                    throw new Error("경로 데이터 없음");
                }

                // GeoJSON [경도, 위도] 배열을 카카오맵 LatLng 경로로 변환
                const linePath = route.geometry.coordinates.map(([coordLon, coordLat]) => {
                    const pt = new kakao.maps.LatLng(coordLat, coordLon);
                    bounds.extend(pt);
                    return pt;
                });

                const roadPolyline = new kakao.maps.Polyline({
                    map: kakaoMapInstance,
                    path: linePath,
                    strokeWeight: 6,
                    strokeColor: "#0d9488",
                    strokeOpacity: 0.9,
                    strokeStyle: "solid"
                });
                mapOverlays.push(roadPolyline);
                kakaoMapInstance.setBounds(bounds);

                const totalDist = Math.round(route.distance); // 실제 도로 거리(m)
                const walkMinutes = Math.max(1, Math.round(totalDist / 67)); // 도보 시속 4km 기준
                const distText =
                    totalDist >= 1000 ? `${(totalDist / 1000).toFixed(1)}km` : `${totalDist}m`;

                mapRouteInfoEl.textContent = `실제 도로 이동거리 ${distText} (도보 약 ${walkMinutes}분) · ${pharmacy.dutyAddr}`;
            } catch (err) {
                console.warn("도로 경로 탐색 폴백(직선거리 표시):", err);
                const fallbackLine = new kakao.maps.Polyline({
                    map: kakaoMapInstance,
                    path: [myPos, targetPos],
                    strokeWeight: 5,
                    strokeColor: "#64748b",
                    strokeOpacity: 0.75,
                    strokeStyle: "shortdash"
                });
                mapOverlays.push(fallbackLine);
                kakaoMapInstance.setBounds(bounds);

                const dist = Math.round(fallbackLine.getLength());
                const walkMin = Math.max(1, Math.round(dist / 67));
                mapRouteInfoEl.textContent = `직선거리 약 ${dist}m (도보 약 ${walkMin}분) · ${pharmacy.dutyAddr}`;
            }
        },
        () => {
            mapRouteInfoEl.textContent = `위치 권한이 거부되어 약국 위치만 표시합니다 · ${pharmacy.dutyAddr}`;
        },
        { enableHighAccuracy: true, timeout: 6000 }
    );
}

// ------------------------------------------
// 4. 공공데이터 약국 API 조회 & 실시간 영업상태 판별
// ------------------------------------------
// 두 좌표 간 직선 거리(m) 계산 (Haversine 공식)
function calcDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// 현재 위치 비동기 조회 헬퍼
function getCurrentPositionAsync() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 4000 }
    );
  });
}

searchForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const q0 = document.getElementById("sido").value;
  const q1 = document.getElementById("sigungu").value.trim();
  const qt = document.getElementById("day-of-week").value;

  pharmacyListEl.innerHTML = `<p class="empty-msg">내 위치와 약국 정보를 불러오는 중입니다...</p>`;

  const baseUrl = "https://apis.data.go.kr/B552657/ErmctInsttInfoInqireService/getParmacyListInfoInqire";
  const params = new URLSearchParams({
    Q0: q0,
    pageNo: "1",
    numOfRows: "50", // 가까운 약국이 누락되지 않도록 50건 조회
    _type: "json"
  });
  if (q1) params.append("Q1", q1);
  if (qt) params.append("QT", qt);

  const requestUrl = `${baseUrl}?serviceKey=${SERVICE_KEY}&${params.toString()}`;

  try {
    // 내 위치와 약국 API를 동시에 병렬 요청
    const [coords, res] = await Promise.all([
      getCurrentPositionAsync(),
      fetch(requestUrl)
    ]);
    userCoords = coords;

    const data = await res.json();
    const rawItems = data?.response?.body?.items?.item;

    if (!rawItems) {
      currentPharmacies = [];
    } else {
      currentPharmacies = Array.isArray(rawItems) ? rawItems : [rawItems];
    }

    renderPharmacies();
  } catch (err) {
    console.error("API 호출 오류:", err);
    pharmacyListEl.innerHTML = `<p class="empty-msg">데이터 조회 중 오류가 발생했습니다. 인증키 또는 네트워크 상태를 확인하세요.</p>`;
  }
});

openNowOnlyCheckbox.addEventListener("change", () => renderPharmacies());
sortBySelect.addEventListener("change", () => renderPharmacies());

// 시간 문자열("2130") -> 분(minute) 단위 변환 (익일 새벽 보정 포함)
function parseCloseMinutes(startRaw, endRaw) {
  if (!endRaw) return -1;
  const endStr = String(endRaw).padStart(4, "0");
  let endMin = parseInt(endStr.slice(0, 2), 10) * 60 + parseInt(endStr.slice(2, 4), 10);

  if (startRaw) {
    const startStr = String(startRaw).padStart(4, "0");
    const startMin = parseInt(startStr.slice(0, 2), 10) * 60 + parseInt(startStr.slice(2, 4), 10);
    if (endMin < startMin) endMin += 24 * 60;
  }
  return endMin;
}

function getRealtimeStatus(item) {
  const now = new Date();
  const jsDay = now.getDay();
  const apiDayIdx = jsDay === 0 ? 7 : jsDay;

  const startRaw = item[`dutyTime${apiDayIdx}s`];
  const endRaw = item[`dutyTime${apiDayIdx}c`];

  if (!startRaw || !endRaw) {
    return { isOpen: false, label: "오늘 휴무/정보없음", cssClass: "status-closed", closeMin: -1 };
  }

  const startStr = String(startRaw).padStart(4, "0");
  const startMin = parseInt(startStr.slice(0, 2), 10) * 60 + parseInt(startStr.slice(2, 4), 10);
  const endMin = parseCloseMinutes(startRaw, endRaw);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (nowMin >= startMin && nowMin < endMin) {
    const remain = endMin - nowMin;
    if (remain <= 60) {
      return { isOpen: true, label: `🔥 마감 ${remain}분 전`, cssClass: "status-closing", closeMin: endMin };
    }
    return { isOpen: true, label: "🟢 지금 영업중", cssClass: "status-open", closeMin: endMin };
  }

  return { isOpen: false, label: "⚪ 영업 종료", cssClass: "status-closed", closeMin: endMin };
}

function formatTime(hhmm) {
  if (!hhmm) return "";
  const str = String(hhmm).padStart(4, "0");
  return `${str.slice(0, 2)}:${str.slice(2, 4)}`;
}

function getSelectedDayHours(item, selectedQt) {
  const dayMap = {
    "1": ["월", item.dutyTime1s, item.dutyTime1c],
    "2": ["화", item.dutyTime2s, item.dutyTime2c],
    "3": ["수", item.dutyTime3s, item.dutyTime3c],
    "4": ["목", item.dutyTime4s, item.dutyTime4c],
    "5": ["금", item.dutyTime5s, item.dutyTime5c],
    "6": ["토", item.dutyTime6s, item.dutyTime6c],
    "7": ["일", item.dutyTime7s, item.dutyTime7c],
    "8": ["공휴일", item.dutyTime8s, item.dutyTime8c]
  };

  if (selectedQt && dayMap[selectedQt]) {
    const [label, s, c] = dayMap[selectedQt];
    return s && c ? `${label}요일: ${formatTime(s)} ~ ${formatTime(c)}` : `${label}요일 정보 없음`;
  }

  const parts = [];
  if (item.dutyTime1s && item.dutyTime1c) parts.push(`평일 ${formatTime(item.dutyTime1s)}~${formatTime(item.dutyTime1c)}`);
  if (item.dutyTime6s && item.dutyTime6c) parts.push(`토 ${formatTime(item.dutyTime6s)}~${formatTime(item.dutyTime6c)}`);
  if (item.dutyTime7s && item.dutyTime7c) parts.push(`일 ${formatTime(item.dutyTime7s)}~${formatTime(item.dutyTime7c)}`);
  return parts.length ? parts.join(" / ") : "운영시간 정보 없음";
}

function renderPharmacies() {
  const onlyOpen = openNowOnlyCheckbox.checked;
  const sortMode = sortBySelect.value; // "distance" | "late"
  const selectedQt = document.getElementById("day-of-week").value;

  const now = new Date();
  const todayApiIdx = now.getDay() === 0 ? 7 : now.getDay();
  const targetDayIdx = selectedQt || String(todayApiIdx);

  const enriched = currentPharmacies.map((item) => {
    const lat = parseFloat(item.wgs84Lat);
    const lon = parseFloat(item.wgs84Lon);
    const distance =
      userCoords && !Number.isNaN(lat) && !Number.isNaN(lon)
        ? calcDistanceMeters(userCoords.lat, userCoords.lon, lat, lon)
        : null;

    // 기준 요일(선택된 요일 또는 오늘) 마감 시각 계산
    const refCloseMin = parseCloseMinutes(
      item[`dutyTime${targetDayIdx}s`],
      item[`dutyTime${targetDayIdx}c`]
    );

    // 20시(1200분) 이후 운영 여부 (기준 요일 또는 평일 중 하나라도 20시 초과 시)
    const isNightOpen = refCloseMin > 20 * 60;

    // 주말(토요일 6 또는 일요일 7) 운영 여부
    const isWeekendOpen = Boolean(
      (item.dutyTime6s && item.dutyTime6c) || (item.dutyTime7s && item.dutyTime7c)
    );

    return {
      ...item,
      _status: getRealtimeStatus(item),
      _distance: distance,
      _refCloseMin: refCloseMin,
      _isNightOpen: isNightOpen,
      _isWeekendOpen: isWeekendOpen
    };
  });

  // 정렬 로직 분기
  if (sortMode === "late") {
    // 제일 늦게까지 운영하는 순 (마감 시각 내림차순 -> 동률 시 가까운 순)
    enriched.sort((a, b) => {
      if (b._refCloseMin !== a._refCloseMin) return b._refCloseMin - a._refCloseMin;
      return (a._distance ?? Infinity) - (b._distance ?? Infinity);
    });
  } else if (userCoords) {
    // 제일 빨리 도착할 수 있는 순 (거리 오름차순)
    enriched.sort((a, b) => (a._distance ?? Infinity) - (b._distance ?? Infinity));
  }

  const filtered = onlyOpen ? enriched.filter((p) => p._status.isOpen) : enriched;
  const sortLabel = sortMode === "late" ? "늦게까지 영업 순" : "빠른 도착 순";
  resultCountEl.textContent = `${filtered.length}건 (${sortLabel})`;

  if (filtered.length === 0) {
    pharmacyListEl.innerHTML = `<p class="empty-msg">${
      onlyOpen
        ? "현재 시각 기준으로 영업 중인 약국이 없습니다. 필터를 해제해 보세요."
        : "조회된 약국이 없습니다. 시/군/구 명칭(예: 성동구)을 확인해보세요."
    }</p>`;
    return;
  }

  pharmacyListEl.innerHTML = filtered
    .map((item) => {
      const isSaved = Boolean(savedBookmarks[item.hpid]);
      const hoursText = getSelectedDayHours(item, selectedQt);
      const st = item._status;
      const telHref = item.dutyTel1 ? `tel:${item.dutyTel1}` : "#";

      // 도착 거리/도보 시간 배지
      let distBadge = "";
      if (item._distance !== null) {
        const walkMin = Math.max(1, Math.round(item._distance / 67));
        const distStr =
          item._distance >= 1000
            ? `${(item._distance / 1000).toFixed(1)}km`
            : `${item._distance}m`;
        distBadge = `<span class="status-badge" style="background:#e0e7ff;color:#3730a3;">🏃 약 ${walkMin}분 (${distStr})</span>`;
      }

      // 8시 이후 심야 & 주말 운영 특별 배지
      const nightBadge = item._isNightOpen
        ? `<span class="status-badge badge-night">🌙 20시 이후 심야</span>`
        : "";
      const weekendBadge = item._isWeekendOpen
        ? `<span class="status-badge badge-weekend">🗓️ 주말 운영</span>`
        : "";

      return `
        <article class="pharmacy-item ${st.isOpen ? "" : "closed-item"}">
          <div class="pharmacy-top">
            <div class="title-wrap">
              <span class="pharmacy-name">${escapeHtml(item.dutyName)}</span>
              <span class="status-badge ${st.cssClass}">${st.label}</span>
              ${distBadge}
              ${nightBadge}
              ${weekendBadge}
            </div>
            <button
              class="btn btn-bookmark ${isSaved ? "saved" : ""}"
              data-hpid="${escapeHtml(item.hpid)}"
            >
              ${isSaved ? "★ 단골 등록됨" : "☆ 단골 등록"}
            </button>
          </div>
          <p class="pharmacy-meta">📍 ${escapeHtml(item.dutyAddr || "주소 없음")}</p>
          <p class="pharmacy-meta">📞 ${escapeHtml(item.dutyTel1 || "전화번호 없음")}</p>

          <div class="card-bottom-row">
            <span class="time-tag">⏰ ${escapeHtml(hoursText)}</span>
            <div class="action-links">
              ${
                item.dutyTel1
                  ? `<a href="${telHref}" class="btn btn-call" data-tel="${escapeHtml(item.dutyTel1)}">📞 전화</a>`
                  : ""
              }
              <button type="button" class="btn btn-map" data-map-hpid="${escapeHtml(item.hpid)}">🗺️ 지도에서 길찾기</button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  pharmacyListEl.querySelectorAll(".btn-bookmark").forEach((btn) => {
    btn.addEventListener("click", () => {
      const hpid = btn.dataset.hpid;
      const target = currentPharmacies.find((p) => p.hpid === hpid);
      if (target) toggleBookmark(target);
    });
  });

  pharmacyListEl.querySelectorAll("[data-map-hpid]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const hpid = btn.dataset.mapHpid;
      const target = currentPharmacies.find((p) => p.hpid === hpid);
      if (target) showInAppRoute(target);
    });
  });

  pharmacyListEl.querySelectorAll("[data-tel]").forEach((link) => {
    link.addEventListener("click", async () => {
      const tel = link.dataset.tel;
      if (navigator.clipboard && tel) {
        try {
          await navigator.clipboard.writeText(tel);
          showToast(`📋 ${tel} 번호가 클립보드에 복사되었습니다.`);
        } catch {}
      }
    });
  });
}
// ------------------------------------------
// 5. 자율 선택 기능: Firestore 북마크 & 한줄 메모
// ------------------------------------------
async function loadBookmarks() {
    if (!currentUser) return;
    const colRef = collection(db, "users", currentUser.uid, "bookmarks");
    const snap = await getDocs(colRef);
    savedBookmarks = {};
    snap.forEach((docSnap) => {
        savedBookmarks[docSnap.id] = docSnap.data();
    });
    renderBookmarks();
}

async function toggleBookmark(pharmacy) {
    if (!currentUser) {
        alert("단골 약국 저장은 로그인 후 이용할 수 있습니다.");
        openAuthModal(false);
        return;
    }

    const docRef = doc(db, "users", currentUser.uid, "bookmarks", pharmacy.hpid);
    if (savedBookmarks[pharmacy.hpid]) {
        await deleteDoc(docRef);
        delete savedBookmarks[pharmacy.hpid];
    } else {
        const payload = {
            hpid: pharmacy.hpid,
            dutyName: pharmacy.dutyName || "",
            dutyAddr: pharmacy.dutyAddr || "",
            dutyTel1: pharmacy.dutyTel1 || "",
            memo: ""
        };
        await setDoc(docRef, payload);
        savedBookmarks[pharmacy.hpid] = payload;
    }

    renderPharmacies();
    renderBookmarks();
}

function renderBookmarks() {
    const items = Object.values(savedBookmarks);
    if (!currentUser) {
        bookmarkListEl.innerHTML = "";
        return;
    }
    if (items.length === 0) {
        bookmarkListEl.innerHTML = `<p class="sub-text">아직 등록된 단골 약국이 없습니다.</p>`;
        return;
    }

    bookmarkListEl.innerHTML = items
        .map(
            (bm) => `
      <div class="bookmark-item">
        <div class="bookmark-header">
          <strong>${escapeHtml(bm.dutyName)}</strong>
          <button class="btn btn-danger" data-del-hpid="${escapeHtml(bm.hpid)}">삭제</button>
        </div>
        <p class="pharmacy-meta">📍 ${escapeHtml(bm.dutyAddr)}</p>
        <p class="pharmacy-meta">📞 ${escapeHtml(bm.dutyTel1)}</p>
        <div class="memo-row">
          <input
            type="text"
            id="memo-input-${escapeHtml(bm.hpid)}"
            value="${escapeHtml(bm.memo || "")}"
            placeholder="예: 감기약 구매, 일요일 6시까지"
          />
          <button class="btn btn-primary" data-save-memo="${escapeHtml(bm.hpid)}">저장</button>
        </div>
      </div>
    `
        )
        .join("");

    bookmarkListEl.querySelectorAll("[data-del-hpid]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const hpid = btn.dataset.delHpid;
            await deleteDoc(doc(db, "users", currentUser.uid, "bookmarks", hpid));
            delete savedBookmarks[hpid];
            renderBookmarks();
            renderPharmacies();
        });
    });

    bookmarkListEl.querySelectorAll("[data-save-memo]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const hpid = btn.dataset.saveMemo;
            const inputEl = document.getElementById(`memo-input-${hpid}`);
            const memoText = inputEl.value.trim();

            savedBookmarks[hpid].memo = memoText;
            await setDoc(doc(db, "users", currentUser.uid, "bookmarks", hpid), savedBookmarks[hpid]);
            btn.textContent = "완료!";
            setTimeout(() => {
                btn.textContent = "저장";
            }, 1000);
        });
    });
}

function escapeHtml(str) {
    return String(str ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
}
function showToast(message) {
    const existing = document.getElementById("toast-msg");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "toast-msg";
    toast.textContent = message;
    Object.assign(toast.style, {
        position: "fixed",
        bottom: "24px",
        left: "50%",
        transform: "translateX(-50%)",
        background: "#0f172a",
        color: "#fff",
        padding: "10px 18px",
        borderRadius: "999px",
        fontSize: "0.9rem",
        fontWeight: "600",
        boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
        zIndex: "9999"
    });
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2200);
}

document.getElementById("open-auth-btn")?.addEventListener("click", () => openAuthModal(false));