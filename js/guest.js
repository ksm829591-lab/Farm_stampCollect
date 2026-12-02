/**
 * 손님(가족 방문객) 화면 및 탐험 흐름 컨트롤러
 */
(function (global) {
  let currentVisit = null;
  let activeLocations = [];
  let selectedLocation = null;
  let mapZoom = 1;

  function $(id) {
    return document.getElementById(id);
  }

  const GuestController = {
    init() {
      // 가족 이름 폼 제출
      $('guest-name-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = $('family-name-input');
        const errEl = $('family-name-error');
        errEl.classList.add('hidden');

        try {
          global.AppUI.setLoading(true, '탐험을 준비하고 있어요...');
          currentVisit = await global.FarmStore.startVisitSession(input.value);
          input.value = '';
          await this.openMap();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        } finally {
          global.AppUI.setLoading(false);
        }
      });

      // 지도 줌 컨트롤
      $('btn-zoom-in').addEventListener('click', () => this.setZoom(mapZoom + 0.25));
      $('btn-zoom-out').addEventListener('click', () => this.setZoom(mapZoom - 0.25));
      $('btn-zoom-reset').addEventListener('click', () => this.setZoom(1));

      // 상단/하단 네비게이션
      $('btn-open-stampbook').addEventListener('click', () => this.openStampBook());
      $('btn-guest-exit').addEventListener('click', () => {
        global.AppUI.showView('view-landing');
      });

      document.querySelectorAll('[data-guest-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.getAttribute('data-guest-nav');
          if (target === 'map') this.openMap();
          else if (target === 'stampbook') this.openStampBook();
        });
      });

      // 장소 상세 버튼
      $('btn-detail-back').addEventListener('click', () => this.openMap());
      $('btn-back-to-map').addEventListener('click', () => this.openMap());
      $('btn-open-qr-scan').addEventListener('click', () => this.openQrScanner());

      // 스탬프 보관함 버튼
      $('btn-stampbook-back').addEventListener('click', () => this.openMap());
      $('btn-more-stamps').addEventListener('click', () => this.openMap());

      // QR 화면 버튼
      $('btn-qr-cancel').addEventListener('click', () => {
        global.QrHelper.stopCameraScan();
        this.openDetail(selectedLocation);
      });
      $('btn-request-camera').addEventListener('click', () => this.startCamera());
      $('btn-retry-camera').addEventListener('click', () => this.startCamera());

      // 완성 모달 확인
      $('btn-completion-ok').addEventListener('click', () => {
        $('completion-modal').classList.add('hidden');
        this.openMap();
      });
    },

    async enterGuestFlow() {
      const farm = await global.FarmStore.getFarmSettings();
      $('family-name-hint').textContent = `${farm.familyNameMinLength}~${farm.familyNameMaxLength}자 이내로 입력해 주세요.`;

      const saved = await global.FarmStore.getSavedGuestVisit();
      if (saved) {
        currentVisit = saved;
        await this.openMap();
      } else {
        $('family-name-error').classList.add('hidden');
        global.AppUI.showView('view-guest-name');
      }
    },

    setZoom(nextZoom) {
      mapZoom = Math.max(1, Math.min(1.8, nextZoom));
      $('guest-map-canvas').style.transform = `scale(${mapZoom})`;
    },

    async refreshState() {
      const saved = await global.FarmStore.getSavedGuestVisit();
      if (!saved) {
        currentVisit = null;
        global.AppUI.showView('view-guest-name');
        return false;
      }
      currentVisit = saved;
      activeLocations = await global.FarmStore.getLocations({ activeOnly: true });
      return true;
    },

    async openMap() {
      const ok = await this.refreshState();
      if (!ok) return;

      const farm = await global.FarmStore.getFarmSettings();
      $('guest-family-label').textContent = currentVisit.familyName;

      const totalCount = activeLocations.length;
      const collectedCount = activeLocations.filter((l) => currentVisit.stamps[l.id]).length;
      $('map-stamp-count').textContent = `${collectedCount} / ${totalCount}`;

      // 선물 상태 배너
      const banner = $('guest-gift-banner');
      const bannerIcon = $('guest-gift-banner-icon');
      const bannerText = $('guest-gift-banner-text');
      if (currentVisit.isCompleted) {
        banner.classList.remove('hidden');
        if (currentVisit.giftStatus === 'claimed') {
          banner.classList.add('claimed');
          bannerIcon.textContent = '🎉';
          bannerText.textContent = '선물을 받았어요! 즐거운 시간 보내세요!';
        } else {
          banner.classList.remove('claimed');
          bannerIcon.textContent = '🎁';
          bannerText.textContent = '모든 스탬프를 모았어요! 중앙 인포에서 선물을 받아가세요!';
        }
      } else {
        banner.classList.add('hidden');
      }

      // 지도 배경 렌더링
      const imgEl = $('guest-map-image');
      const svgEl = $('guest-default-svg-map');
      if (farm.mapImageUrl) {
        imgEl.src = farm.mapImageUrl;
        imgEl.classList.remove('hidden');
        svgEl.classList.add('hidden');
      } else {
        imgEl.classList.add('hidden');
        svgEl.classList.remove('hidden');
        svgEl.innerHTML = global.FarmStore.getDefaultFarmSvg();
      }

      // 핫스팟 렌더링
      const layer = $('guest-hotspots-layer');
      layer.innerHTML = '';
      if (activeLocations.length === 0) {
        const emptyNotice = document.createElement('div');
        emptyNotice.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center;';
        emptyNotice.innerHTML = '<div style="background:rgba(255,255,255,0.92);padding:16px 20px;border-radius:16px;font-weight:700;color:#2d2a24;box-shadow:0 4px 12px rgba(0,0,0,0.1);">아직 등록된 스탬프 장소가 없어요.<br><small style="color:#6b6559;font-weight:500;">운영자 로그인 후 장소를 등록하면 지도에 표시됩니다.</small></div>';
        layer.appendChild(emptyNotice);
      }
      activeLocations.forEach((loc) => {
        const isCollected = Boolean(currentVisit.stamps[loc.id]);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `hotspot-pin ${isCollected ? 'collected' : ''}`;
        btn.style.left = `${loc.mapPositionX}%`;
        btn.style.top = `${loc.mapPositionY}%`;
        btn.innerHTML = `
          <span class="hotspot-bubble">
            ${loc.icon}
            ${isCollected ? '<span class="hotspot-check">✓</span>' : ''}
          </span>
          <span class="hotspot-label">${loc.name}</span>
        `;
        btn.addEventListener('click', () => this.openDetail(loc));
        layer.appendChild(btn);
      });

      this.setZoom(1);
      global.AppUI.showView('view-guest-map');
    },

    openDetail(loc) {
      if (!loc || !currentVisit) return;
      selectedLocation = loc;
      const stampRecord = currentVisit.stamps[loc.id];
      const isCollected = Boolean(stampRecord);

      $('detail-illustration').textContent = loc.icon;
      $('detail-name').textContent = loc.name;
      $('detail-desc').textContent = loc.description;

      const badge = $('detail-status-badge');
      const chip = $('detail-stamp-chip');
      const timeEl = $('detail-acquired-time');

      $('detail-stamp-icon').textContent = loc.stampIcon || '⭐';

      if (isCollected) {
        badge.textContent = '✓ 획득 완료';
        badge.className = 'detail-status-badge collected';
        chip.className = 'stamp-chip collected';
        $('detail-stamp-state').textContent = '스탬프 모았어요!';
        timeEl.textContent = `획득 시각: ${global.AppUI.formatKST(stampRecord.acquiredAt)}`;
        timeEl.classList.remove('hidden');
      } else {
        badge.textContent = '아직 모으지 않았어요';
        badge.className = 'detail-status-badge uncollected';
        chip.className = 'stamp-chip';
        $('detail-stamp-state').textContent = 'QR을 찍어 모아요';
        timeEl.classList.add('hidden');
      }

      global.AppUI.showView('view-guest-detail');
    },

    openQrScanner() {
      if (!selectedLocation) return;
      $('qr-target-title').textContent = `${selectedLocation.name} QR 스캔`;
      $('qr-permission-guide').classList.remove('hidden');
      $('qr-camera-area').classList.add('hidden');
      $('qr-error-box').classList.add('hidden');
      $('qr-result-box').classList.add('hidden');

      global.AppUI.showView('view-guest-qr');
    },

    async startCamera() {
      $('qr-permission-guide').classList.add('hidden');
      $('qr-error-box').classList.add('hidden');
      $('qr-result-box').classList.add('hidden');
      $('qr-camera-area').classList.remove('hidden');

      await global.QrHelper.startCameraScan(
        $('qr-video'),
        $('qr-canvas'),
        (qrText) => this.handleQrDetected(qrText),
        (errInfo) => {
          $('qr-camera-area').classList.add('hidden');
          $('qr-error-title').textContent = errInfo.title;
          $('qr-error-desc').textContent = errInfo.desc;
          $('qr-error-box').classList.remove('hidden');
        }
      );
    },

    async handleQrDetected(qrRawText) {
      global.QrHelper.stopCameraScan();
      $('qr-camera-area').classList.add('hidden');

      try {
        global.AppUI.setLoading(true, '스탬프를 확인하고 있어요...');
        const res = await global.FarmStore.verifyAndCollectStamp({
          visitId: currentVisit.visitId,
          sessionToken: currentVisit.sessionToken,
          qrRawText,
          selectedLocationId: selectedLocation ? selectedLocation.id : null
        });
        global.AppUI.setLoading(false);

        const resultBox = $('qr-result-box');
        const iconEl = $('qr-result-icon');
        const titleEl = $('qr-result-title');
        const descEl = $('qr-result-desc');
        const actionBtn = $('btn-qr-result-action');
        const rescanBtn = $('btn-qr-rescan');

        resultBox.classList.remove('hidden');
        rescanBtn.classList.add('hidden');

        if (res.ok) {
          currentVisit = res.visit;
          iconEl.textContent = res.location.stampIcon || '🎉';
          titleEl.textContent = `'${res.location.name}' 스탬프 획득!`;
          descEl.textContent = '짝짝짝! 멋진 스탬프를 하나 모았어요.';
          actionBtn.textContent = '확인';
          actionBtn.onclick = () => {
            if (res.newlyCompleted) {
              this.showCompletionModal();
            } else {
              this.openMap();
            }
          };
        } else if (res.code === 'already_collected') {
          iconEl.textContent = '✅';
          titleEl.textContent = '이미 모은 스탬프예요!';
          descEl.textContent = `'${res.location.name}' 스탬프는 이미 보관함에 있어요.`;
          actionBtn.textContent = '지도로 돌아가기';
          actionBtn.onclick = () => this.openMap();
        } else if (res.code === 'wrong_location') {
          iconEl.textContent = '📍';
          titleEl.textContent = '다른 장소의 QR이에요';
          descEl.textContent = res.message;
          actionBtn.textContent = `'${res.actualLocation.name}'(으)로 이동`;
          actionBtn.onclick = () => this.openDetail(res.actualLocation);
          rescanBtn.classList.remove('hidden');
          rescanBtn.onclick = () => this.startCamera();
        } else {
          iconEl.textContent = '🧐';
          titleEl.textContent = 'QR을 다시 확인해 주세요';
          descEl.textContent = res.message;
          actionBtn.textContent = '지도로 돌아가기';
          actionBtn.onclick = () => this.openMap();
          rescanBtn.classList.remove('hidden');
          rescanBtn.onclick = () => this.startCamera();
        }
      } catch (err) {
        global.AppUI.setLoading(false);
        global.AppUI.toast('네트워크 오류가 발생했어요. 다시 시도해 주세요.', 'error');
        this.openQrScanner();
      }
    },

    showCompletionModal() {
      $('completion-family-tag').textContent = `👨‍👩‍👧‍👦 ${currentVisit.familyName}`;
      $('completion-modal').classList.remove('hidden');
    },

    async openStampBook() {
      const ok = await this.refreshState();
      if (!ok) return;

      const totalCount = activeLocations.length;
      const collectedCount = activeLocations.filter((l) => currentVisit.stamps[l.id]).length;
      const pct = totalCount > 0 ? Math.round((collectedCount / totalCount) * 100) : 0;

      $('stampbook-family-name').textContent = currentVisit.familyName;
      $('stampbook-count-text').textContent = `${collectedCount} / ${totalCount}개 모았어요!`;
      $('stampbook-progress-fill').style.width = `${pct}%`;

      const giftLine = $('stampbook-gift-status');
      if (currentVisit.isCompleted) {
        giftLine.textContent = currentVisit.giftStatus === 'claimed'
          ? '🎉 선물을 받았어요! 즐거운 시간 보내세요!'
          : '🎁 모든 스탬프 완성! 중앙 인포에서 선물을 받아가세요!';
      } else {
        giftLine.textContent = `앞으로 ${Math.max(0, totalCount - collectedCount)}개 더 모으면 선물을 받을 수 있어요!`;
      }

      const grid = $('stampbook-grid');
      grid.innerHTML = '';
      activeLocations.forEach((loc) => {
        const isCollected = Boolean(currentVisit.stamps[loc.id]);
        const card = document.createElement('div');
        card.className = `stamp-slot ${isCollected ? 'collected' : ''}`;
        card.innerHTML = `
          <div class="slot-circle">${isCollected ? (loc.stampIcon || '⭐') : loc.icon}</div>
          <div class="slot-name">${loc.name}</div>
          <div class="slot-state">${isCollected ? '✓ 획득 완료' : '미획득'}</div>
        `;
        card.addEventListener('click', () => this.openDetail(loc));
        grid.appendChild(card);
      });

      global.AppUI.showView('view-guest-stampbook');
    }
  };

  global.GuestController = GuestController;
})(window);
