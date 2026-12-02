/**
 * 운영자 대시보드, 선물 수령 관리, 지도·장소·QR 관리 컨트롤러
 */
(function (global) {
  let currentOperator = null;
  let currentPeriod = 'today';
  let customStart = '';
  let customEnd = '';
  let selectedEditorLocId = null;
  let activeQrModalLoc = null;
  let activeQrCanvas = null;

  function $(id) {
    return document.getElementById(id);
  }

  function toKstDateStr(isoStr) {
    const d = new Date(isoStr);
    const kst = new Date(d.getTime() + 9 * 3600 * 1000);
    return kst.toISOString().slice(0, 10);
  }

  function getTodayKstStr() {
    return toKstDateStr(new Date().toISOString());
  }

  function filterVisitsByPeriod(visits) {
    const todayStr = getTodayKstStr();
    const now = new Date();
    const kstNow = new Date(now.getTime() + 9 * 3600 * 1000);

    return visits.filter((v) => {
      const vDate = toKstDateStr(v.startedAt);
      if (currentPeriod === 'today') return vDate === todayStr;
      if (currentPeriod === '7d') {
        const diffDays = (new Date(todayStr) - new Date(vDate)) / 86400000;
        return diffDays >= 0 && diffDays < 7;
      }
      if (currentPeriod === 'month') {
        return vDate.slice(0, 7) === kstNow.toISOString().slice(0, 7);
      }
      if (currentPeriod === 'custom') {
        if (customStart && vDate < customStart) return false;
        if (customEnd && vDate > customEnd) return false;
        return true;
      }
      return true;
    });
  }

  const AdminController = {
    init() {
      // 로그인 폼
      $('admin-login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = $('admin-login-error');
        errEl.classList.add('hidden');
        try {
          global.AppUI.setLoading(true, '로그인 중...');
          const op = await global.FarmStore.loginAdminEmail(
            $('admin-email').value.trim(),
            $('admin-password').value
          );
          currentOperator = op;
          await this.enterAdminApp();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        } finally {
          global.AppUI.setLoading(false);
        }
      });

      $('btn-google-login').addEventListener('click', async () => {
        const errEl = $('admin-login-error');
        errEl.classList.add('hidden');
        try {
          global.AppUI.setLoading(true, 'Google 계정으로 로그인 중...');
          const op = await global.FarmStore.loginAdminGoogle();
          currentOperator = op;
          await this.enterAdminApp();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        } finally {
          global.AppUI.setLoading(false);
        }
      });

      $('btn-forgot-pw').addEventListener('click', async () => {
        const email = $('admin-email').value.trim();
        try {
          await global.FarmStore.sendPasswordReset(email);
          global.AppUI.toast('비밀번호 재설정 메일을 발송했습니다.', 'success');
        } catch (err) {
          global.AppUI.toast(err.message, 'error');
        }
      });

      $('btn-admin-logout').addEventListener('click', async () => {
        await global.FarmStore.logoutAdmin();
        currentOperator = null;
        global.AppUI.showView('view-landing');
      });

      // 모바일 사이드바 토글
      $('btn-toggle-sidebar').addEventListener('click', () => {
        $('admin-sidebar').classList.toggle('open');
      });

      // 사이드바 탭 전환
      document.querySelectorAll('.side-nav-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.getAttribute('data-admin-tab');
          this.switchTab(tab);
          $('admin-sidebar').classList.remove('open');
        });
      });

      $('btn-refresh-admin').addEventListener('click', () => this.refreshAll());

      // 기간 필터
      document.querySelectorAll('.filter-pill').forEach((pill) => {
        pill.addEventListener('click', () => {
          document.querySelectorAll('.filter-pill').forEach((p) => p.classList.remove('active'));
          pill.classList.add('active');
          currentPeriod = pill.getAttribute('data-period');
          if (currentPeriod === 'custom') {
            $('custom-date-range').classList.remove('hidden');
          } else {
            $('custom-date-range').classList.add('hidden');
            this.renderDashboard();
          }
        });
      });

      $('btn-apply-custom-date').addEventListener('click', () => {
        customStart = $('filter-start-date').value;
        customEnd = $('filter-end-date').value;
        this.renderDashboard();
      });

      $('visit-search-input').addEventListener('input', () => this.renderDashboard());

      // 방문 상세 모달 닫기
      $('vd-close-btn').addEventListener('click', () => {
        $('visit-detail-modal').classList.add('hidden');
      });

      // 지도 편집기 클릭 이벤트
      $('editor-map-box').addEventListener('click', async (e) => {
        if (!selectedEditorLocId) {
          global.AppUI.toast('먼저 왼쪽 목록에서 위치를 바꿀 장소를 선택해 주세요.');
          return;
        }
        const rect = $('editor-map-box').getBoundingClientRect();
        const xPct = ((e.clientX - rect.left) / rect.width) * 100;
        const yPct = ((e.clientY - rect.top) / rect.height) * 100;
        await global.FarmStore.updateLocationPosition(selectedEditorLocId, xPct, yPct);
        global.AppUI.toast('핫스팟 위치가 저장되었습니다.', 'success');
        await this.renderMapEditor();
      });

      $('map-image-upload').addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          await global.FarmStore.updateFarmSettings({ mapImageUrl: reader.result });
          global.AppUI.toast('농장 지도 이미지가 변경되었습니다.', 'success');
          await this.renderMapEditor();
        };
        reader.readAsDataURL(file);
      });

      $('btn-reset-default-map').addEventListener('click', async () => {
        await global.FarmStore.updateFarmSettings({ mapImageUrl: '' });
        global.AppUI.toast('기본 농장 일러스트 지도로 복원되었습니다.', 'success');
        await this.renderMapEditor();
      });

      // 장소 추가/수정 모달
      $('btn-add-location').addEventListener('click', () => this.openLocationModal(null));
      $('loc-modal-close').addEventListener('click', () => $('location-form-modal').classList.add('hidden'));
      $('loc-form-cancel').addEventListener('click', () => $('location-form-modal').classList.add('hidden'));

      $('location-edit-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await global.FarmStore.saveLocation({
          id: $('loc-edit-id').value || null,
          name: $('loc-name').value.trim(),
          description: $('loc-desc').value.trim(),
          icon: $('loc-icon').value.trim() || '🌱',
          stampIcon: $('loc-stamp-icon').value.trim() || '⭐',
          sortOrder: Number($('loc-order').value) || 1,
          isActive: $('loc-active').checked
        });
        $('location-form-modal').classList.add('hidden');
        global.AppUI.toast('장소 정보가 저장되었습니다.', 'success');
        await this.refreshAll();
      });

      // QR 모달
      $('qr-modal-close').addEventListener('click', () => $('qr-modal').classList.add('hidden'));
      $('btn-download-qr').addEventListener('click', () => {
        if (!activeQrModalLoc || !activeQrCanvas) return;
        global.QrHelper.downloadCanvasPng(activeQrCanvas, `QR_${activeQrModalLoc.name}.png`);
      });
      $('btn-reissue-qr').addEventListener('click', () => {
        if (!activeQrModalLoc) return;
        global.AppUI.confirm({
          title: 'QR 코드 재발급',
          message: `'${activeQrModalLoc.name}'의 QR을 재발급하면 기존에 인쇄된 QR 코드는 즉시 무효화됩니다. 계속할까요?`,
          onConfirm: async () => {
            activeQrModalLoc = await global.FarmStore.reissueLocationQr(activeQrModalLoc.id);
            this.showQrModal(activeQrModalLoc);
            global.AppUI.toast('새 QR 코드가 발급되었습니다.', 'success');
          }
        });
      });

      // 운영 설정 폼
      $('admin-settings-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const minLen = Number($('setting-min-len').value);
        const maxLen = Number($('setting-max-len').value);
        if (minLen > maxLen) {
          global.AppUI.toast('최소 글자 수는 최대 글자 수보다 클 수 없습니다.', 'error');
          return;
        }
        await global.FarmStore.updateFarmSettings({
          name: $('setting-farm-name').value.trim() || '꼬마 농장 탐험대',
          familyNameMinLength: minLen,
          familyNameMaxLength: maxLen
        });
        global.AppUI.toast('운영 설정이 저장되었습니다.', 'success');
        await this.renderSettings();
      });

      // 기본 장소 샘플 등록
      $('btn-seed-default-locations').addEventListener('click', () => {
        global.AppUI.confirm({
          title: '기본 스탬프 장소 생성',
          message: '등록된 장소가 없을 때 기본 체험 장소 6곳을 자동으로 추가합니다. 진행할까요?',
          onConfirm: async () => {
            try {
              await global.FarmStore.seedDefaultLocations();
              global.AppUI.toast('기본 장소 6곳이 등록되었습니다.', 'success');
              await this.refreshAll();
            } catch (err) {
              global.AppUI.toast(err.message, 'error');
            }
          }
        });
      });
    },

    async enterAdminLogin() {
      const savedOp = await global.FarmStore.getCurrentOperator();
      if (savedOp) {
        currentOperator = savedOp;
        await this.enterAdminApp();
        return;
      }
      $('admin-login-error').classList.add('hidden');
      global.AppUI.showView('view-admin-login');
    },

    async enterAdminApp() {
      $('operator-name-label').textContent = currentOperator.displayName || currentOperator.email;
      $('operator-role-label').textContent = currentOperator.role === 'admin' ? '최고 관리자' : '운영 직원';
      try {
        const existingLocs = await global.FarmStore.getLocations();
        if (existingLocs.length === 0) {
          await global.FarmStore.seedDefaultLocations();
          global.AppUI.toast('기본 스탬프 장소 6곳이 자동 등록되었습니다.', 'success');
        }
      } catch {
        // 권한 또는 네트워크 오류 시 무시하고 대시보드 표시
      }
      global.AppUI.showView('view-admin-app');
      await this.switchTab('dashboard');
    },

    async switchTab(tabName) {
      document.querySelectorAll('.side-nav-item').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-admin-tab') === tabName);
      });
      document.querySelectorAll('.admin-tab').forEach((t) => {
        t.classList.toggle('active', t.id === `tab-${tabName}`);
      });

      const titles = {
        dashboard: '운영자 대시보드',
        'map-editor': '농장 지도 관리',
        locations: '스탬프 장소·QR 관리',
        settings: '운영 설정'
      };
      $('admin-page-title').textContent = titles[tabName] || '운영자 콘솔';

      if (tabName === 'dashboard') await this.renderDashboard();
      if (tabName === 'map-editor') await this.renderMapEditor();
      if (tabName === 'locations') await this.renderLocations();
      if (tabName === 'settings') await this.renderSettings();
    },

    async refreshAll() {
      const activeBtn = document.querySelector('.side-nav-item.active');
      const tab = activeBtn ? activeBtn.getAttribute('data-admin-tab') : 'dashboard';
      await this.switchTab(tab);
    },

    async renderDashboard() {
      const farm = await global.FarmStore.getFarmSettings();
      $('admin-farm-title').textContent = farm.name;

      const [allVisits, locations] = await Promise.all([
        global.FarmStore.getVisits(),
        global.FarmStore.getLocations()
      ]);

      const filtered = filterVisitsByPeriod(allVisits);
      const activeLocations = locations.filter((l) => l.isActive);
      const totalActive = activeLocations.length;

      // KPI 계산
      $('kpi-total-visits').textContent = filtered.length;
      $('kpi-active-visits').textContent = filtered.filter((v) => v.stampCount > 0).length;
      $('kpi-completed-visits').textContent = filtered.filter((v) => v.isCompleted).length;
      $('kpi-unclaimed-gifts').textContent = filtered.filter((v) => v.isCompleted && v.giftStatus === 'unclaimed').length;
      $('kpi-claimed-gifts').textContent = filtered.filter((v) => v.giftStatus === 'claimed').length;

      // 장소별 획득 순위 차트
      const chartEl = $('location-stats-chart');
      chartEl.innerHTML = '';
      const counts = locations.map((loc) => {
        const hit = filtered.filter((v) => v.stamps && v.stamps[loc.id]).length;
        return { loc, hit };
      }).sort((a, b) => b.hit - a.hit);

      const maxHit = Math.max(1, ...counts.map((c) => c.hit));
      counts.forEach(({ loc, hit }) => {
        const pct = Math.round((hit / maxHit) * 100);
        const ratio = filtered.length > 0 ? Math.round((hit / filtered.length) * 100) : 0;
        const row = document.createElement('div');
        row.innerHTML = `
          <div class="bar-row-top">
            <span>${loc.icon} ${loc.name}</span>
            <span>${hit}회 (${ratio}%)</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${pct}%"></div>
          </div>
        `;
        chartEl.appendChild(row);
      });

      // 방문 가족 테이블
      const query = ($('visit-search-input').value || '').trim().toLowerCase();
      const searched = query
        ? filtered.filter((v) => v.familyName.toLowerCase().includes(query))
        : filtered;

      const tbody = $('visits-table-body');
      tbody.innerHTML = '';
      if (searched.length === 0) {
        $('visits-empty-state').classList.remove('hidden');
      } else {
        $('visits-empty-state').classList.add('hidden');
        searched.forEach((v) => {
          const tr = document.createElement('tr');
          let giftBadge = '<span class="badge badge-gray">진행 중</span>';
          if (v.giftStatus === 'claimed') {
            giftBadge = '<span class="badge badge-green">수령 완료</span>';
          } else if (v.isCompleted) {
            giftBadge = '<span class="badge badge-amber">완성·미수령</span>';
          }

          tr.innerHTML = `
            <td><strong>${v.familyName}</strong></td>
            <td>${global.AppUI.formatKST(v.startedAt)}</td>
            <td>${v.stampCount} / ${totalActive}</td>
            <td>${giftBadge}</td>
            <td><button type="button" class="btn btn-secondary btn-sm">상세 보기</button></td>
          `;
          tr.querySelector('button').addEventListener('click', () => this.openVisitDetail(v.visitId));
          tbody.appendChild(tr);
        });
      }
    },

    async openVisitDetail(visitId) {
      const [visits, locations, logs] = await Promise.all([
        global.FarmStore.getVisits(),
        global.FarmStore.getLocations({ activeOnly: true }),
        global.FarmStore.getGiftLogs(visitId)
      ]);
      const visit = visits.find((v) => v.visitId === visitId);
      if (!visit) return;

      $('vd-family-name').textContent = `${visit.familyName} 상세`;
      $('vd-started-at').textContent = global.AppUI.formatKST(visit.startedAt);
      $('vd-completed').textContent = visit.isCompleted ? '완성' : '미완성';
      $('vd-gift-status').textContent = visit.giftStatus === 'claimed' ? '수령 완료' : '미수령';

      const acqList = $('vd-acquired-list');
      const remList = $('vd-remaining-list');
      acqList.innerHTML = '';
      remList.innerHTML = '';

      locations.forEach((loc) => {
        const rec = visit.stamps && visit.stamps[loc.id];
        const li = document.createElement('li');
        if (rec) {
          li.textContent = `${loc.icon} ${loc.name} (${global.AppUI.formatKST(rec.acquiredAt)})`;
          acqList.appendChild(li);
        } else {
          li.textContent = `${loc.icon} ${loc.name}`;
          remList.appendChild(li);
        }
      });

      if (!acqList.children.length) acqList.innerHTML = '<li>아직 획득한 스탬프가 없어요.</li>';
      if (!remList.children.length) remList.innerHTML = '<li>모든 장소를 완료했어요!</li>';

      const logList = $('vd-log-list');
      logList.innerHTML = '';
      if (!logs.length) {
        logList.innerHTML = '<li>처리 이력이 없습니다.</li>';
      } else {
        logs.forEach((log) => {
          const li = document.createElement('li');
          const actLabel = log.action === 'claimed' ? '수령 완료' : '수령 취소';
          li.textContent = `[${actLabel}] ${global.AppUI.formatKST(log.createdAt)} · ${log.operatorName} (${log.reason})`;
          logList.appendChild(li);
        });
      }

      const claimBtn = $('vd-claim-gift-btn');
      const revertBtn = $('vd-revert-gift-btn');

      if (visit.giftStatus === 'claimed') {
        claimBtn.classList.add('hidden');
        revertBtn.classList.remove('hidden');
        revertBtn.onclick = () => {
          global.AppUI.confirm({
            title: '선물 수령 취소',
            message: '선물 수령 완료 처리를 취소하고 미수령 상태로 되돌립니다.',
            requireReason: true,
            onConfirm: async (reason) => {
              await global.FarmStore.revertGift(visit.visitId, currentOperator, reason);
              global.AppUI.toast('선물 수령이 취소되었습니다.');
              await this.openVisitDetail(visit.visitId);
              await this.renderDashboard();
            }
          });
        };
      } else {
        claimBtn.classList.remove('hidden');
        revertBtn.classList.add('hidden');
        claimBtn.onclick = async () => {
          try {
            await global.FarmStore.claimGift(visit.visitId, currentOperator);
            global.AppUI.toast('선물 수령 완료 처리되었습니다!', 'success');
            await this.openVisitDetail(visit.visitId);
            await this.renderDashboard();
          } catch (err) {
            global.AppUI.toast(err.message, 'error');
          }
        };
      }

      $('visit-detail-modal').classList.remove('hidden');
    },

    async renderMapEditor() {
      const [farm, locations] = await Promise.all([
        global.FarmStore.getFarmSettings(),
        global.FarmStore.getLocations()
      ]);

      const imgEl = $('editor-map-image');
      const svgEl = $('editor-default-svg-map');
      if (farm.mapImageUrl) {
        imgEl.src = farm.mapImageUrl;
        imgEl.classList.remove('hidden');
        svgEl.classList.add('hidden');
      } else {
        imgEl.classList.add('hidden');
        svgEl.classList.remove('hidden');
        svgEl.innerHTML = global.FarmStore.getDefaultFarmSvg();
      }

      if (!selectedEditorLocId && locations.length) {
        selectedEditorLocId = locations[0].id;
      }

      const listEl = $('editor-location-list');
      listEl.innerHTML = '';
      locations.forEach((loc) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `editor-loc-item ${loc.id === selectedEditorLocId ? 'active' : ''}`;
        btn.innerHTML = `<span>${loc.icon} ${loc.name}</span><small>${loc.mapPositionX}%, ${loc.mapPositionY}%</small>`;
        btn.addEventListener('click', () => {
          selectedEditorLocId = loc.id;
          this.renderMapEditor();
        });
        listEl.appendChild(btn);
      });

      const layer = $('editor-hotspots-layer');
      layer.innerHTML = '';
      locations.forEach((loc) => {
        const pin = document.createElement('div');
        pin.className = `hotspot-pin ${loc.id === selectedEditorLocId ? 'collected' : ''}`;
        pin.style.left = `${loc.mapPositionX}%`;
        pin.style.top = `${loc.mapPositionY}%`;
        pin.innerHTML = `
          <span class="hotspot-bubble">${loc.icon}</span>
          <span class="hotspot-label">${loc.name}</span>
        `;
        layer.appendChild(pin);
      });

      const cur = locations.find((l) => l.id === selectedEditorLocId);
      $('editor-coords-bar').textContent = cur
        ? `선택된 장소: ${cur.name} (X: ${cur.mapPositionX}%, Y: ${cur.mapPositionY}%) — 지도 위를 클릭해 위치를 변경하세요.`
        : '장소를 선택해 주세요.';
    },

    async renderLocations() {
      const locations = await global.FarmStore.getLocations();
      $('active-location-count').textContent = locations.filter((l) => l.isActive).length;

      const tbody = $('locations-table-body');
      tbody.innerHTML = '';
      locations.forEach((loc) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${loc.sortOrder}</td>
          <td style="font-size:1.4rem;">${loc.icon} / ${loc.stampIcon}</td>
          <td><strong>${loc.name}</strong><br><small style="color:#6b6559">${loc.description}</small></td>
          <td>${loc.isActive ? '<span class="badge badge-green">활성</span>' : '<span class="badge badge-gray">비활성</span>'}</td>
          <td><button type="button" class="btn btn-outline btn-sm btn-qr-view">QR 보기</button></td>
          <td><button type="button" class="btn btn-secondary btn-sm btn-loc-edit">수정</button></td>
        `;
        tr.querySelector('.btn-qr-view').addEventListener('click', () => this.showQrModal(loc));
        tr.querySelector('.btn-loc-edit').addEventListener('click', () => this.openLocationModal(loc));
        tbody.appendChild(tr);
      });
    },

    openLocationModal(loc) {
      $('loc-modal-title').textContent = loc ? '장소 수정' : '새 장소 추가';
      $('loc-edit-id').value = loc ? loc.id : '';
      $('loc-name').value = loc ? loc.name : '';
      $('loc-desc').value = loc ? loc.description : '';
      $('loc-icon').value = loc ? loc.icon : '🌱';
      $('loc-stamp-icon').value = loc ? loc.stampIcon : '⭐';
      $('loc-order').value = loc ? loc.sortOrder : 1;
      $('loc-active').checked = loc ? loc.isActive : true;
      $('location-form-modal').classList.remove('hidden');
    },

    showQrModal(loc) {
      activeQrModalLoc = loc;
      $('qr-modal-loc-name').textContent = `${loc.icon} ${loc.name} QR 코드`;
      const payload = global.FarmStore.buildQrPayload(loc);
      activeQrCanvas = global.QrHelper.renderQrCanvas(
        $('qr-canvas-holder'),
        payload,
        loc.name
      );
      $('qr-token-caption').textContent = `토큰: ${loc.qrToken}`;
      $('qr-modal').classList.remove('hidden');
    },

    async renderSettings() {
      const farm = await global.FarmStore.getFarmSettings();
      $('setting-farm-name').value = farm.name;
      $('setting-min-len').value = farm.familyNameMinLength;
      $('setting-max-len').value = farm.familyNameMaxLength;
    }
  };

  global.AdminController = AdminController;
})(window);
