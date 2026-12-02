/**
 * Firebase Authentication 및 Cloud Firestore 기반 데이터 레이어
 * - 날짜/시간은 서버/UTC 기준으로 기록하고 화면 표시 시 한국 시간(Asia/Seoul)으로 변환합니다.
 * - 데모 모드가 제거된 실제 운영용 구현입니다.
 */
(function (global) {
  const STORAGE_KEY_GUEST_SESSION = 'farm_stamp_guest_session_v1';

  function getFarmRef() {
    return global.fbDb.collection('farms').doc(global.APP_CONFIG.FARM_ID);
  }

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

  function tsToIso(val) {
    if (!val) return null;
    if (typeof val === 'string') return val;
    if (typeof val.toDate === 'function') return val.toDate().toISOString();
    return null;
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
        <path d="M 95 125 Q 200 95 295 110 Q 260 220 205 230 Q 100 260 90 320 Q 200 355 305 310 Q 260 405 200 415"
              fill="none" stroke="#f7e7c1" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 95 125 Q 200 95 295 110 Q 260 220 205 230 Q 100 260 90 320 Q 200 355 305 310 Q 260 405 200 415"
              fill="none" stroke="#e6cfa1" stroke-width="4" stroke-dasharray="10 10" stroke-linecap="round"/>
        <ellipse cx="320" cy="430" rx="52" ry="30" fill="#8fd3f4" stroke="#6ec1e8" stroke-width="3"/>
        <circle cx="48" cy="60" r="24" fill="#63b868"/>
        <circle cx="72" cy="52" r="20" fill="#77cb7c"/>
        <circle cx="350" cy="70" r="22" fill="#63b868"/>
        <circle cx="46" cy="420" r="26" fill="#63b868"/>
        <circle cx="356" cy="215" r="20" fill="#77cb7c"/>
        <rect x="260" y="155" width="76" height="36" rx="8" fill="#c79b6b" opacity="0.55"/>
        <line x1="268" y1="165" x2="328" y2="165" stroke="#8d653e" stroke-width="2"/>
        <line x1="268" y1="175" x2="328" y2="175" stroke="#8d653e" stroke-width="2"/>
        <line x1="268" y1="185" x2="328" y2="185" stroke="#8d653e" stroke-width="2"/>
      </svg>
    `;
  }

  async function verifyOperatorProfile(user) {
    if (!user) return null;
    const userDoc = await global.fbDb.collection('users').doc(user.uid).get();
    if (!userDoc.exists) {
      await global.fbAuth.signOut();
      throw new Error(`등록된 운영자 계정이 아닙니다. Firestore users/${user.uid} 문서를 등록해 주세요. (${user.email})`);
    }
    const data = userDoc.data();
    if (!data.isActive || data.farmId !== global.APP_CONFIG.FARM_ID) {
      await global.fbAuth.signOut();
      throw new Error('비활성화되었거나 이 농장의 접근 권한이 없는 계정입니다.');
    }
    await userDoc.ref.set({
      lastLoginAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).catch(() => {});
    return {
      uid: user.uid,
      email: user.email || data.email,
      displayName: data.displayName || user.displayName || user.email,
      role: data.role || 'staff'
    };
  }

  const Store = {
    getDefaultFarmSvg,

    async getFarmSettings() {
      const snap = await getFarmRef().get();
      if (!snap.exists) {
        return {
          id: global.APP_CONFIG.FARM_ID,
          name: '꼬마 농장 탐험대',
          mapImageUrl: '',
          familyNameMinLength: 2,
          familyNameMaxLength: 12
        };
      }
      const d = snap.data();
      return {
        id: snap.id,
        name: d.name || '꼬마 농장 탐험대',
        mapImageUrl: d.mapImageUrl || '',
        familyNameMinLength: d.familyNameMinLength || 2,
        familyNameMaxLength: d.familyNameMaxLength || 12,
        updatedAt: tsToIso(d.updatedAt)
      };
    },

    async updateFarmSettings(patch) {
      await getFarmRef().set({
        ...patch,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      return this.getFarmSettings();
    },

    async getLocations({ activeOnly = false } = {}) {
      const snap = await getFarmRef().collection('locations').orderBy('sortOrder', 'asc').get();
      let list = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      if (activeOnly) list = list.filter((l) => l.isActive);
      return list;
    },

    async saveLocation(locData) {
      const col = getFarmRef().collection('locations');
      if (locData.id) {
        const { id, ...rest } = locData;
        await col.doc(id).set({
          ...rest,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        const updated = await col.doc(id).get();
        return { id: updated.id, ...updated.data() };
      }

      const existing = await col.get();
      const newDoc = {
        name: locData.name,
        description: locData.description,
        icon: locData.icon || '🌱',
        stampIcon: locData.stampIcon || '⭐',
        mapPositionX: locData.mapPositionX ?? 50,
        mapPositionY: locData.mapPositionY ?? 50,
        qrToken: generateToken('qr'),
        isActive: locData.isActive !== false,
        sortOrder: Number(locData.sortOrder) || existing.size + 1,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      const ref = await col.add(newDoc);
      return { id: ref.id, ...newDoc };
    },

    async updateLocationPosition(locationId, xPercent, yPercent) {
      const x = Math.round(Math.max(5, Math.min(95, xPercent)) * 10) / 10;
      const y = Math.round(Math.max(5, Math.min(95, yPercent)) * 10) / 10;
      const ref = getFarmRef().collection('locations').doc(locationId);
      await ref.update({
        mapPositionX: x,
        mapPositionY: y,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      const snap = await ref.get();
      return { id: snap.id, ...snap.data() };
    },

    async reissueLocationQr(locationId) {
      const ref = getFarmRef().collection('locations').doc(locationId);
      const newToken = generateToken('qr');
      await ref.update({
        qrToken: newToken,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      const snap = await ref.get();
      return { id: snap.id, ...snap.data() };
    },

    async seedDefaultLocations() {
      const col = getFarmRef().collection('locations');
      const existing = await col.get();
      if (!existing.empty) {
        throw new Error('이미 등록된 장소가 있어 기본 장소를 추가하지 않았습니다.');
      }
      const defaults = [
        { name: '토끼 먹이 주기', description: '당근을 좋아하는 보송보송 아기 토끼들을 만나요!', mapPositionX: 24, mapPositionY: 26, icon: '🐰', stampIcon: '🥕', sortOrder: 1 },
        { name: '딸기 하우스', description: '새콤달콤 빨간 딸기가 주렁주렁 열려 있어요.', mapPositionX: 74, mapPositionY: 22, icon: '🍓', stampIcon: '🍓', sortOrder: 2 },
        { name: '트랙터 마차', description: '부릉부릉 트랙터를 타고 넓은 농장을 한 바퀴 돌아요!', mapPositionX: 52, mapPositionY: 46, icon: '🚜', stampIcon: '🛞', sortOrder: 3 },
        { name: '조랑말 친구들', description: '씩씩한 조랑말에게 인사하고 사진을 찍어보세요.', mapPositionX: 22, mapPositionY: 64, icon: '🐴', stampIcon: '🐴', sortOrder: 4 },
        { name: '모래 놀이터', description: '보물을 찾듯 모래 속에서 신나게 놀아봐요!', mapPositionX: 76, mapPositionY: 62, icon: '⛱️', stampIcon: '🪣', sortOrder: 5 },
        { name: '중앙 인포메이션', description: '모든 스탬프를 모으면 여기서 선물을 드려요!', mapPositionX: 50, mapPositionY: 82, icon: '🏡', stampIcon: '🎁', sortOrder: 6 }
      ];
      const batch = global.fbDb.batch();
      defaults.forEach((loc) => {
        const ref = col.doc();
        batch.set(ref, {
          ...loc,
          qrToken: generateToken('qr'),
          isActive: true,
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      });
      await batch.commit();
    },

    // 손님 방문 세션 생성
    async startVisitSession(rawFamilyName) {
      const farm = await this.getFarmSettings();
      const trimmed = (rawFamilyName || '').trim();
      const min = farm.familyNameMinLength || 2;
      const max = farm.familyNameMaxLength || 12;

      if (!trimmed) throw new Error('가족 이름을 입력해 주세요.');
      if (trimmed.length < min || trimmed.length > max) {
        throw new Error(`가족 이름은 ${min}~${max}자 이내로 입력해 주세요.`);
      }

      const activeLocations = await this.getLocations({ activeOnly: true });
      const requiredLocationIds = activeLocations.map((l) => l.id);
      const sessionToken = generateToken('sess');
      const nowIso = new Date().toISOString();

      const visitPayload = {
        sessionToken,
        familyName: trimmed,
        startedAt: firebase.firestore.FieldValue.serverTimestamp(),
        startedAtIso: nowIso,
        completedAt: null,
        requiredLocationIds,
        stamps: {},
        stampCount: 0,
        isCompleted: false,
        giftStatus: 'unclaimed',
        claimedAt: null,
        claimedBy: null
      };

      const ref = await getFarmRef().collection('visits').add(visitPayload);
      localStorage.setItem(STORAGE_KEY_GUEST_SESSION, JSON.stringify({
        visitId: ref.id,
        sessionToken
      }));

      return {
        visitId: ref.id,
        ...visitPayload,
        startedAt: nowIso
      };
    },

    async getSavedGuestVisit() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_GUEST_SESSION);
        if (!raw) return null;
        const { visitId, sessionToken } = JSON.parse(raw);
        if (!visitId || !sessionToken) return null;
        const snap = await getFarmRef().collection('visits').doc(visitId).get();
        if (!snap.exists) return null;
        const data = snap.data();
        if (data.sessionToken !== sessionToken) return null;
        return {
          visitId: snap.id,
          ...data,
          startedAt: tsToIso(data.startedAt) || data.startedAtIso,
          completedAt: tsToIso(data.completedAt),
          claimedAt: tsToIso(data.claimedAt)
        };
      } catch {
        return null;
      }
    },

    clearGuestSession() {
      localStorage.removeItem(STORAGE_KEY_GUEST_SESSION);
    },

    buildQrPayload(location) {
      return JSON.stringify({
        app: 'little-farm-stamp',
        farmId: global.APP_CONFIG.FARM_ID,
        locationId: location.id,
        token: location.qrToken
      });
    },

    async verifyAndCollectStamp({ visitId, sessionToken, qrRawText, selectedLocationId }) {
      let parsed;
      try {
        parsed = JSON.parse(qrRawText);
      } catch {
        return { ok: false, code: 'invalid_qr', message: '농장 스탬프 QR이 아니에요. 다시 확인해 주세요.' };
      }

      if (!parsed || parsed.app !== 'little-farm-stamp' || !parsed.locationId || !parsed.token) {
        return { ok: false, code: 'invalid_qr', message: '농장 스탬프 QR이 아니에요. 다시 확인해 주세요.' };
      }

      const locSnap = await getFarmRef().collection('locations').doc(parsed.locationId).get();
      if (!locSnap.exists) {
        return { ok: false, code: 'invalid_qr', message: '유효하지 않은 장소 QR 코드예요.' };
      }
      const loc = { id: locSnap.id, ...locSnap.data() };
      if (loc.qrToken !== parsed.token) {
        return { ok: false, code: 'invalid_qr', message: '유효하지 않거나 만료된 QR 코드예요. 농장 안내를 확인해 주세요.' };
      }
      if (!loc.isActive) {
        return { ok: false, code: 'inactive_location', message: '현재 운영하지 않는 장소예요.' };
      }

      if (selectedLocationId && selectedLocationId !== loc.id) {
        return {
          ok: false,
          code: 'wrong_location',
          actualLocation: loc,
          message: `이 QR은 '${loc.name}' 장소의 QR이에요!`
        };
      }

      const activeLocations = await this.getLocations({ activeOnly: true });
      const activeIdSet = new Set(activeLocations.map((l) => l.id));
      const visitRef = getFarmRef().collection('visits').doc(visitId);
      const stampRef = visitRef.collection('stamps').doc(loc.id);
      const nowIso = new Date().toISOString();

      const result = await global.fbDb.runTransaction(async (tx) => {
        const vSnap = await tx.get(visitRef);
        if (!vSnap.exists || vSnap.data().sessionToken !== sessionToken) {
          return { ok: false, code: 'invalid_session', message: '방문 세션을 찾을 수 없어요. 처음부터 다시 시작해 주세요.' };
        }
        const vData = vSnap.data();
        const stamps = { ...(vData.stamps || {}) };
        if (stamps[loc.id]) {
          return {
            ok: false,
            code: 'already_collected',
            location: loc,
            visit: { visitId, ...vData, startedAt: tsToIso(vData.startedAt) || vData.startedAtIso },
            message: '이미 모은 스탬프예요!'
          };
        }

        stamps[loc.id] = { locationId: loc.id, acquiredAt: nowIso, source: 'qr' };
        const stampCount = Object.keys(stamps).length;

        const reqIds = (vData.requiredLocationIds && vData.requiredLocationIds.length)
          ? vData.requiredLocationIds.filter((id) => activeIdSet.has(id))
          : Array.from(activeIdSet);
        const allDone = reqIds.length > 0 && reqIds.every((id) => Boolean(stamps[id]));

        let newlyCompleted = false;
        const updateData = { stamps, stampCount };
        if (allDone && !vData.isCompleted) {
          updateData.isCompleted = true;
          updateData.completedAt = firebase.firestore.FieldValue.serverTimestamp();
          newlyCompleted = true;
        }

        tx.set(stampRef, {
          locationId: loc.id,
          acquiredAt: firebase.firestore.FieldValue.serverTimestamp(),
          source: 'qr',
          visitId
        });
        tx.update(visitRef, updateData);

        return {
          ok: true,
          location: loc,
          newlyCompleted,
          visit: {
            visitId,
            ...vData,
            ...updateData,
            startedAt: tsToIso(vData.startedAt) || vData.startedAtIso,
            completedAt: newlyCompleted ? nowIso : tsToIso(vData.completedAt)
          }
        };
      });

      return result;
    },

    // 운영자 인증 (Firebase Auth 이메일 & Google 로그인)
    async getCurrentOperator() {
      const user = global.fbAuth.currentUser;
      if (!user) return null;
      try {
        return await verifyOperatorProfile(user);
      } catch {
        return null;
      }
    },

    waitForAuthReady() {
      return new Promise((resolve) => {
        const unsub = global.fbAuth.onAuthStateChanged(() => {
          unsub();
          resolve();
        });
      });
    },

    async loginAdminEmail(email, password) {
      if (!email || !password) throw new Error('이메일과 비밀번호를 입력해 주세요.');
      const cred = await global.fbAuth.signInWithEmailAndPassword(email, password);
      return verifyOperatorProfile(cred.user);
    },

    async loginAdminGoogle() {
      const provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await global.fbAuth.signInWithPopup(provider);
      return verifyOperatorProfile(cred.user);
    },

    async sendPasswordReset(email) {
      if (!email) throw new Error('비밀번호 재설정 메일을 받을 이메일을 입력해 주세요.');
      await global.fbAuth.sendPasswordResetEmail(email);
    },

    async logoutAdmin() {
      await global.fbAuth.signOut();
    },

    // 운영자 조회 및 선물 수령 처리
    async getVisits() {
      const snap = await getFarmRef().collection('visits').orderBy('startedAt', 'desc').get();
      return snap.docs.map((doc) => {
        const d = doc.data();
        return {
          visitId: doc.id,
          ...d,
          startedAt: tsToIso(d.startedAt) || d.startedAtIso,
          completedAt: tsToIso(d.completedAt),
          claimedAt: tsToIso(d.claimedAt)
        };
      });
    },

    async getGiftLogs(visitId) {
      const snap = await getFarmRef().collection('giftLogs').where('visitId', '==', visitId).get();
      return snap.docs
        .map((doc) => ({ id: doc.id, ...doc.data(), createdAt: tsToIso(doc.data().createdAt) }))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },

    async claimGift(visitId, operator) {
      const visitRef = getFarmRef().collection('visits').doc(visitId);
      const logRef = getFarmRef().collection('giftLogs').doc();

      await global.fbDb.runTransaction(async (tx) => {
        const vSnap = await tx.get(visitRef);
        if (!vSnap.exists) throw new Error('방문 기록을 찾을 수 없습니다.');
        if (vSnap.data().giftStatus === 'claimed') {
          throw new Error('이미 선물 수령이 완료된 가족입니다.');
        }
        tx.update(visitRef, {
          giftStatus: 'claimed',
          claimedAt: firebase.firestore.FieldValue.serverTimestamp(),
          claimedBy: operator.uid
        });
        tx.set(logRef, {
          visitId,
          action: 'claimed',
          operatorUid: operator.uid,
          operatorName: operator.displayName,
          reason: '선물 수령 완료 처리',
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      });
    },

    async revertGift(visitId, operator, reason) {
      const visitRef = getFarmRef().collection('visits').doc(visitId);
      const logRef = getFarmRef().collection('giftLogs').doc();

      await global.fbDb.runTransaction(async (tx) => {
        const vSnap = await tx.get(visitRef);
        if (!vSnap.exists) throw new Error('방문 기록을 찾을 수 없습니다.');
        if (vSnap.data().giftStatus !== 'claimed') {
          throw new Error('수령 완료 상태가 아닙니다.');
        }
        tx.update(visitRef, {
          giftStatus: 'unclaimed',
          claimedAt: null,
          claimedBy: null
        });
        tx.set(logRef, {
          visitId,
          action: 'reverted',
          operatorUid: operator.uid,
          operatorName: operator.displayName,
          reason: (reason || '').trim() || '운영자 취소',
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      });
    }
  };

  global.FarmStore = Store;
})(window);
