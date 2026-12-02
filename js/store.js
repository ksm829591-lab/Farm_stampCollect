/**
 * 데이터 저장소 및 비즈니스 로직 레이어 (Firebase / 로컬 체험 모드 통합)
 * - 날짜/시간은 ISO UTC로 저장하고 화면 표시 시 한국 시간(Asia/Seoul)으로 변환합니다.
 * - QR 검증, 중복 적립 방지, 선물 수령 처리 무결성을 보장합니다.
 */
(function (global) {
  const STORAGE_KEY_DB = 'farm_stamp_demo_db_v1';
  const STORAGE_KEY_GUEST_SESSION = 'farm_stamp_guest_session_v1';
  const STORAGE_KEY_OPERATOR = 'farm_stamp_operator_v1';

  function generateToken(prefix = 'tok') {
    const arr = new Uint8Array(12);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${prefix}_${hex}`;
  }

  function createSeedData() {
    const now = new Date();
    const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
    const daysAgo = (d) => new Date(now.getTime() - d * 86400 * 1000).toISOString();

    const locations = [
      {
        id: 'loc_rabbit',
        name: '토끼 먹이 주기',
        description: '당근을 좋아하는 보송보송 아기 토끼들을 만나요!',
        mapPositionX: 24,
        mapPositionY: 26,
        icon: '🐰',
        stampIcon: '🥕',
        qrToken: generateToken('qr_rabbit'),
        isActive: true,
        sortOrder: 1
      },
      {
        id: 'loc_strawberry',
        name: '딸기 하우스',
        description: '새콤달콤 빨간 딸기가 주렁주렁 열려 있어요.',
        mapPositionX: 74,
        mapPositionY: 22,
        icon: '🍓',
        stampIcon: '🍓',
        qrToken: generateToken('qr_berry'),
        isActive: true,
        sortOrder: 2
      },
      {
        id: 'loc_tractor',
        name: '트랙터 마차',
        description: '부릉부릉 트랙터를 타고 넓은 농장을 한 바퀴 돌아요!',
        mapPositionX: 52,
        mapPositionY: 46,
        icon: '🚜',
        stampIcon: '🛞',
        qrToken: generateToken('qr_tractor'),
        isActive: true,
        sortOrder: 3
      },
      {
        id: 'loc_pony',
        name: '조랑말 친구들',
        description: '씩씩한 조랑말에게 인사하고 사진을 찍어보세요.',
        mapPositionX: 22,
        mapPositionY: 64,
        icon: '🐴',
        stampIcon: '🐴',
        qrToken: generateToken('qr_pony'),
        isActive: true,
        sortOrder: 4
      },
      {
        id: 'loc_sandbox',
        name: '모래 놀이터',
        description: '보물을 찾듯 모래 속에서 신나게 놀아봐요!',
        mapPositionX: 76,
        mapPositionY: 62,
        icon: '⛱️',
        stampIcon: '🪣',
        qrToken: generateToken('qr_sand'),
        isActive: true,
        sortOrder: 5
      },
      {
        id: 'loc_info',
        name: '중앙 인포메이션',
        description: '모든 스탬프를 모으면 여기서 선물을 드려요!',
        mapPositionX: 50,
        mapPositionY: 82,
        icon: '🏡',
        stampIcon: '🎁',
        qrToken: generateToken('qr_info'),
        isActive: true,
        sortOrder: 6
      }
    ];

    const visits = [
      {
        visitId: 'visit_sample_1',
        sessionToken: generateToken('sess'),
        familyName: '행복한 토끼 가족',
        startedAt: hoursAgo(3),
        completedAt: hoursAgo(1.5),
        requiredLocationIds: locations.map((l) => l.id),
        stamps: {
          loc_rabbit: { locationId: 'loc_rabbit', acquiredAt: hoursAgo(2.8), source: 'qr' },
          loc_strawberry: { locationId: 'loc_strawberry', acquiredAt: hoursAgo(2.5), source: 'qr' },
          loc_tractor: { locationId: 'loc_tractor', acquiredAt: hoursAgo(2.2), source: 'qr' },
          loc_pony: { locationId: 'loc_pony', acquiredAt: hoursAgo(2.0), source: 'qr' },
          loc_sandbox: { locationId: 'loc_sandbox', acquiredAt: hoursAgo(1.7), source: 'qr' },
          loc_info: { locationId: 'loc_info', acquiredAt: hoursAgo(1.5), source: 'qr' }
        },
        stampCount: 6,
        isCompleted: true,
        giftStatus: 'claimed',
        claimedAt: hoursAgo(1.2),
        claimedBy: 'demo-admin-uid'
      },
      {
        visitId: 'visit_sample_2',
        sessionToken: generateToken('sess'),
        familyName: '튼튼한 다람쥐 네',
        startedAt: hoursAgo(2),
        completedAt: hoursAgo(0.4),
        requiredLocationIds: locations.map((l) => l.id),
        stamps: {
          loc_rabbit: { locationId: 'loc_rabbit', acquiredAt: hoursAgo(1.8), source: 'qr' },
          loc_strawberry: { locationId: 'loc_strawberry', acquiredAt: hoursAgo(1.5), source: 'qr' },
          loc_tractor: { locationId: 'loc_tractor', acquiredAt: hoursAgo(1.1), source: 'qr' },
          loc_pony: { locationId: 'loc_pony', acquiredAt: hoursAgo(0.9), source: 'qr' },
          loc_sandbox: { locationId: 'loc_sandbox', acquiredAt: hoursAgo(0.6), source: 'qr' },
          loc_info: { locationId: 'loc_info', acquiredAt: hoursAgo(0.4), source: 'qr' }
        },
        stampCount: 6,
        isCompleted: true,
        giftStatus: 'unclaimed',
        claimedAt: null,
        claimedBy: null
      },
      {
        visitId: 'visit_sample_3',
        sessionToken: generateToken('sess'),
        familyName: '햇살 가득 가족',
        startedAt: hoursAgo(1),
        completedAt: null,
        requiredLocationIds: locations.map((l) => l.id),
        stamps: {
          loc_rabbit: { locationId: 'loc_rabbit', acquiredAt: hoursAgo(0.8), source: 'qr' },
          loc_tractor: { locationId: 'loc_tractor', acquiredAt: hoursAgo(0.5), source: 'qr' }
        },
        stampCount: 2,
        isCompleted: false,
        giftStatus: 'unclaimed',
        claimedAt: null,
        claimedBy: null
      },
      {
        visitId: 'visit_sample_4',
        sessionToken: generateToken('sess'),
        familyName: '별빛 탐험대',
        startedAt: daysAgo(2),
        completedAt: daysAgo(2),
        requiredLocationIds: locations.map((l) => l.id),
        stamps: {
          loc_rabbit: { locationId: 'loc_rabbit', acquiredAt: daysAgo(2), source: 'qr' },
          loc_strawberry: { locationId: 'loc_strawberry', acquiredAt: daysAgo(2), source: 'qr' },
          loc_tractor: { locationId: 'loc_tractor', acquiredAt: daysAgo(2), source: 'qr' },
          loc_pony: { locationId: 'loc_pony', acquiredAt: daysAgo(2), source: 'qr' },
          loc_sandbox: { locationId: 'loc_sandbox', acquiredAt: daysAgo(2), source: 'qr' },
          loc_info: { locationId: 'loc_info', acquiredAt: daysAgo(2), source: 'qr' }
        },
        stampCount: 6,
        isCompleted: true,
        giftStatus: 'claimed',
        claimedAt: daysAgo(2),
        claimedBy: 'demo-admin-uid'
      }
    ];

    const giftLogs = [
      {
        id: 'log_1',
        visitId: 'visit_sample_1',
        action: 'claimed',
        operatorUid: 'demo-admin-uid',
        operatorName: '농장 관리자(데모)',
        reason: '인포메이션 선물 전달 완료',
        createdAt: hoursAgo(1.2)
      }
    ];

    return {
      farm: {
        id: global.APP_CONFIG.FARM_ID,
        name: '꼬마 농장 탐험대',
        mapImageUrl: '',
        familyNameMinLength: 2,
        familyNameMaxLength: 12,
        updatedAt: now.toISOString()
      },
      locations,
      visits,
      giftLogs
    };
  }

  function loadDB() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_DB);
      if (!raw) {
        const seed = createSeedData();
        localStorage.setItem(STORAGE_KEY_DB, JSON.stringify(seed));
        return seed;
      }
      return JSON.parse(raw);
    } catch (e) {
      const seed = createSeedData();
      return seed;
    }
  }

  function saveDB(db) {
    localStorage.setItem(STORAGE_KEY_DB, JSON.stringify(db));
  }

  function getDefaultFarmSvg() {
    return `
      <svg viewBox="0 0 400 500" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">
        <defs>
          <linearGradient id="skyGrass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#c9efc3"/>
            <stop offset="100%" stop-color="#a5df9b"/>
          </linearGradient>
        </defs>
        <rect width="400" height="500" fill="url(#skyGrass)"/>
        <!-- 구불구불 산책로 -->
        <path d="M 95 125 Q 200 95 295 110 Q 260 220 205 230 Q 100 260 90 320 Q 200 355 305 310 Q 260 405 200 415"
              fill="none" stroke="#f7e7c1" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 95 125 Q 200 95 295 110 Q 260 220 205 230 Q 100 260 90 320 Q 200 355 305 310 Q 260 405 200 415"
              fill="none" stroke="#e6cfa1" stroke-width="4" stroke-dasharray="10 10" stroke-linecap="round"/>
        <!-- 연못 -->
        <ellipse cx="320" cy="430" rx="52" ry="30" fill="#8fd3f4" stroke="#6ec1e8" stroke-width="3"/>
        <!-- 나무 장식 -->
        <circle cx="48" cy="60" r="24" fill="#63b868"/>
        <circle cx="72" cy="52" r="20" fill="#77cb7c"/>
        <circle cx="350" cy="70" r="22" fill="#63b868"/>
        <circle cx="46" cy="420" r="26" fill="#63b868"/>
        <circle cx="356" cy="215" r="20" fill="#77cb7c"/>
        <!-- 밭 고랑 -->
        <rect x="260" y="155" width="76" height="36" rx="8" fill="#c79b6b" opacity="0.55"/>
        <line x1="268" y1="165" x2="328" y2="165" stroke="#8d653e" stroke-width="2"/>
        <line x1="268" y1="175" x2="328" y2="175" stroke="#8d653e" stroke-width="2"/>
        <line x1="268" y1="185" x2="328" y2="185" stroke="#8d653e" stroke-width="2"/>
      </svg>
    `;
  }

  const Store = {
    isDemoMode() {
      return !global.isFirebaseConfigured();
    },

    getDefaultFarmSvg,

    async getFarmSettings() {
      const db = loadDB();
      return { ...db.farm };
    },

    async updateFarmSettings(patch) {
      const db = loadDB();
      db.farm = { ...db.farm, ...patch, updatedAt: new Date().toISOString() };
      saveDB(db);
      return { ...db.farm };
    },

    async getLocations({ activeOnly = false } = {}) {
      const db = loadDB();
      let list = [...db.locations].sort((a, b) => a.sortOrder - b.sortOrder);
      if (activeOnly) list = list.filter((l) => l.isActive);
      return list;
    },

    async saveLocation(locData) {
      const db = loadDB();
      if (locData.id) {
        const idx = db.locations.findIndex((l) => l.id === locData.id);
        if (idx >= 0) {
          db.locations[idx] = { ...db.locations[idx], ...locData };
          saveDB(db);
          return db.locations[idx];
        }
      }
      const newLoc = {
        id: 'loc_' + Date.now().toString(36),
        name: locData.name,
        description: locData.description,
        icon: locData.icon || '🌱',
        stampIcon: locData.stampIcon || '⭐',
        mapPositionX: locData.mapPositionX ?? 50,
        mapPositionY: locData.mapPositionY ?? 50,
        qrToken: generateToken('qr'),
        isActive: locData.isActive !== false,
        sortOrder: Number(locData.sortOrder) || db.locations.length + 1
      };
      db.locations.push(newLoc);
      saveDB(db);
      return newLoc;
    },

    async updateLocationPosition(locationId, xPercent, yPercent) {
      const db = loadDB();
      const loc = db.locations.find((l) => l.id === locationId);
      if (!loc) throw new Error('장소를 찾을 수 없습니다.');
      loc.mapPositionX = Math.round(Math.max(5, Math.min(95, xPercent)) * 10) / 10;
      loc.mapPositionY = Math.round(Math.max(5, Math.min(95, yPercent)) * 10) / 10;
      saveDB(db);
      return loc;
    },

    async reissueLocationQr(locationId) {
      const db = loadDB();
      const loc = db.locations.find((l) => l.id === locationId);
      if (!loc) throw new Error('장소를 찾을 수 없습니다.');
      loc.qrToken = generateToken('qr');
      saveDB(db);
      return loc;
    },

    // 손님 방문 세션 생성 (가족 이름은 식별 키가 아님)
    async startVisitSession(rawFamilyName) {
      const db = loadDB();
      const trimmed = (rawFamilyName || '').trim();
      const min = db.farm.familyNameMinLength || 2;
      const max = db.farm.familyNameMaxLength || 12;

      if (!trimmed) {
        throw new Error('가족 이름을 입력해 주세요.');
      }
      if (trimmed.length < min || trimmed.length > max) {
        throw new Error(`가족 이름은 ${min}~${max}자 이내로 입력해 주세요.`);
      }

      const activeIds = db.locations.filter((l) => l.isActive).map((l) => l.id);
      const visit = {
        visitId: 'visit_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        sessionToken: generateToken('sess'),
        familyName: trimmed,
        startedAt: new Date().toISOString(),
        completedAt: null,
        requiredLocationIds: activeIds,
        stamps: {},
        stampCount: 0,
        isCompleted: false,
        giftStatus: 'unclaimed',
        claimedAt: null,
        claimedBy: null
      };

      db.visits.unshift(visit);
      saveDB(db);
      localStorage.setItem(STORAGE_KEY_GUEST_SESSION, JSON.stringify({
        visitId: visit.visitId,
        sessionToken: visit.sessionToken
      }));
      return visit;
    },

    async getSavedGuestVisit() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_GUEST_SESSION);
        if (!raw) return null;
        const { visitId, sessionToken } = JSON.parse(raw);
        const db = loadDB();
        const visit = db.visits.find((v) => v.visitId === visitId && v.sessionToken === sessionToken);
        return visit || null;
      } catch {
        return null;
      }
    },

    clearGuestSession() {
      localStorage.removeItem(STORAGE_KEY_GUEST_SESSION);
    },

    /**
     * QR 코드 페이로드 생성 (서버 검증용 토큰 포함)
     */
    buildQrPayload(location) {
      return JSON.stringify({
        app: 'little-farm-stamp',
        farmId: global.APP_CONFIG.FARM_ID,
        locationId: location.id,
        token: location.qrToken
      });
    },

    /**
     * QR 검증 및 스탬프 적립 (PRD 4-4, 4-10, 7-3 기준)
     */
    async verifyAndCollectStamp({ visitId, sessionToken, qrRawText, selectedLocationId }) {
      const db = loadDB();
      const visit = db.visits.find((v) => v.visitId === visitId && v.sessionToken === sessionToken);
      if (!visit) {
        return { ok: false, code: 'invalid_session', message: '방문 세션을 찾을 수 없어요. 처음부터 다시 시작해 주세요.' };
      }

      let parsed;
      try {
        parsed = JSON.parse(qrRawText);
      } catch {
        return { ok: false, code: 'invalid_qr', message: '농장 스탬프 QR이 아니에요. 다시 확인해 주세요.' };
      }

      if (!parsed || parsed.app !== 'little-farm-stamp' || !parsed.locationId || !parsed.token) {
        return { ok: false, code: 'invalid_qr', message: '농장 스탬프 QR이 아니에요. 다시 확인해 주세요.' };
      }

      const loc = db.locations.find((l) => l.id === parsed.locationId);
      if (!loc || loc.qrToken !== parsed.token) {
        return { ok: false, code: 'invalid_qr', message: '유효하지 않거나 만료된 QR 코드예요. 농장 안내를 확인해 주세요.' };
      }

      if (!loc.isActive) {
        return { ok: false, code: 'inactive_location', message: '현재 운영하지 않는 장소예요.' };
      }

      // 다른 장소 QR을 찍은 경우 안내 (기본 정책: QR의 실제 장소 기준으로 안내/확인)
      if (selectedLocationId && selectedLocationId !== loc.id) {
        return {
          ok: false,
          code: 'wrong_location',
          actualLocation: loc,
          message: `이 QR은 '${loc.name}' 장소의 QR이에요!`
        };
      }

      // 중복 적립 방지
      if (visit.stamps && visit.stamps[loc.id]) {
        return {
          ok: false,
          code: 'already_collected',
          location: loc,
          visit,
          message: '이미 모은 스탬프예요!'
        };
      }

      // 스탬프 적립
      const nowIso = new Date().toISOString();
      visit.stamps[loc.id] = {
        locationId: loc.id,
        acquiredAt: nowIso,
        source: 'qr'
      };
      visit.stampCount = Object.keys(visit.stamps).length;

      // 완성 여부 판정 (방문 시작 시점의 활성 장소 또는 현재 활성 장소 기준)
      const requiredIds = (visit.requiredLocationIds && visit.requiredLocationIds.length)
        ? visit.requiredLocationIds.filter((id) => db.locations.some((l) => l.id === id && l.isActive))
        : db.locations.filter((l) => l.isActive).map((l) => l.id);

      const allDone = requiredIds.length > 0 && requiredIds.every((id) => Boolean(visit.stamps[id]));
      let newlyCompleted = false;
      if (allDone && !visit.isCompleted) {
        visit.isCompleted = true;
        visit.completedAt = nowIso;
        newlyCompleted = true;
      }

      saveDB(db);
      return {
        ok: true,
        location: loc,
        visit,
        newlyCompleted
      };
    },

    // 운영자 인증 (Firebase Auth 또는 데모 로그인)
    getCurrentOperator() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_OPERATOR);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    },

    async loginDemoAdmin() {
      const op = {
        uid: 'demo-admin-uid',
        email: 'admin@littlefarm.kr',
        displayName: '농장 관리자(데모)',
        role: 'admin'
      };
      localStorage.setItem(STORAGE_KEY_OPERATOR, JSON.stringify(op));
      return op;
    },

    async loginAdminEmail(email, password) {
      if (!email || !password) throw new Error('이메일과 비밀번호를 입력해 주세요.');
      if (this.isDemoMode()) {
        if (email === 'admin@farm.com' && password === 'farm1234') {
          return this.loginDemoAdmin();
        }
        throw new Error('체험 모드에서는 "데모 운영자로 바로 체험하기" 또는 admin@farm.com / farm1234 를 사용해 주세요.');
      }
      throw new Error('Firebase Auth가 연결되지 않았습니다.');
    },

    async logoutAdmin() {
      localStorage.removeItem(STORAGE_KEY_OPERATOR);
    },

    // 운영자 조회/선물 처리
    async getVisits() {
      const db = loadDB();
      return [...db.visits].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
    },

    async getGiftLogs(visitId) {
      const db = loadDB();
      return db.giftLogs
        .filter((g) => g.visitId === visitId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },

    async claimGift(visitId, operator) {
      const db = loadDB();
      const visit = db.visits.find((v) => v.visitId === visitId);
      if (!visit) throw new Error('방문 기록을 찾을 수 없습니다.');
      if (visit.giftStatus === 'claimed') {
        throw new Error('이미 선물 수령이 완료된 가족입니다.');
      }
      const nowIso = new Date().toISOString();
      visit.giftStatus = 'claimed';
      visit.claimedAt = nowIso;
      visit.claimedBy = operator.uid;

      db.giftLogs.push({
        id: 'log_' + Date.now().toString(36),
        visitId,
        action: 'claimed',
        operatorUid: operator.uid,
        operatorName: operator.displayName,
        reason: '선물 수령 완료 처리',
        createdAt: nowIso
      });
      saveDB(db);
      return visit;
    },

    async revertGift(visitId, operator, reason) {
      const db = loadDB();
      const visit = db.visits.find((v) => v.visitId === visitId);
      if (!visit) throw new Error('방문 기록을 찾을 수 없습니다.');
      if (visit.giftStatus !== 'claimed') {
        throw new Error('수령 완료 상태가 아닙니다.');
      }
      const nowIso = new Date().toISOString();
      visit.giftStatus = 'unclaimed';
      visit.claimedAt = null;
      visit.claimedBy = null;

      db.giftLogs.push({
        id: 'log_' + Date.now().toString(36),
        visitId,
        action: 'reverted',
        operatorUid: operator.uid,
        operatorName: operator.displayName,
        reason: (reason || '').trim() || '운영자 취소',
        createdAt: nowIso
      });
      saveDB(db);
      return visit;
    },

    async resetDemoData() {
      const seed = createSeedData();
      saveDB(seed);
      localStorage.removeItem(STORAGE_KEY_GUEST_SESSION);
      return seed;
    }
  };

  global.FarmStore = Store;
})(window);
