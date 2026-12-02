/**
 * 메인 앱 진입점 및 공통 UI 헬퍼
 */
(function (global) {
  function $(id) {
    return document.getElementById(id);
  }

  let confirmCallback = null;

  const AppUI = {
    showView(viewId) {
      document.querySelectorAll('.view').forEach((v) => {
        v.classList.toggle('active', v.id === viewId);
      });
      window.scrollTo(0, 0);
    },

    setLoading(isLoading, message = '잠시만 기다려 주세요...') {
      const overlay = $('global-loading');
      $('loading-text').textContent = message;
      overlay.classList.toggle('hidden', !isLoading);
    },

    toast(message, type = 'info') {
      const container = $('toast-container');
      const el = document.createElement('div');
      el.className = `toast ${type}`;
      el.textContent = message;
      container.appendChild(el);
      setTimeout(() => {
        el.remove();
      }, 3000);
    },

    confirm({ title, message, requireReason = false, onConfirm }) {
      $('confirm-title').textContent = title || '확인';
      $('confirm-message').textContent = message || '';
      const inputWrap = $('confirm-input-wrap');
      const reasonInput = $('confirm-reason-input');
      reasonInput.value = '';
      inputWrap.classList.toggle('hidden', !requireReason);

      confirmCallback = () => {
        const reason = reasonInput.value;
        $('confirm-modal').classList.add('hidden');
        if (onConfirm) onConfirm(reason);
      };
      $('confirm-modal').classList.remove('hidden');
    },

    formatKST(isoString) {
      if (!isoString) return '-';
      try {
        return new Intl.DateTimeFormat('ko-KR', {
          timeZone: 'Asia/Seoul',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).format(new Date(isoString));
      } catch {
        return isoString;
      }
    }
  };

  global.AppUI = AppUI;

  document.addEventListener('DOMContentLoaded', async () => {
    // 공통 확인 모달 바인딩
    $('confirm-cancel-btn').addEventListener('click', () => {
      $('confirm-modal').classList.add('hidden');
      confirmCallback = null;
    });
    $('confirm-ok-btn').addEventListener('click', () => {
      if (confirmCallback) confirmCallback();
    });

    await global.FarmStore.waitForAuthReady();
    try {
      const farm = await global.FarmStore.getFarmSettings();
      $('landing-farm-name').textContent = farm.name;
    } catch {
      $('landing-farm-name').textContent = '꼬마 농장 탐험대';
    }

    // 역할 선택 버튼
    $('btn-enter-guest').addEventListener('click', () => global.GuestController.enterGuestFlow());
    $('btn-enter-admin').addEventListener('click', () => global.AdminController.enterAdminLogin());

    document.querySelectorAll('.back-to-landing').forEach((btn) => {
      btn.addEventListener('click', () => AppUI.showView('view-landing'));
    });

    global.GuestController.init();
    global.AdminController.init();
  });
})(window);
