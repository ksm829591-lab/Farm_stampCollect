/**
 * Firebase 프로젝트 설정 파일
 * 실제 Firebase 프로젝트 연결 시 아래 FIREBASE_CONFIG 값을 프로젝트 설정으로 교체하세요.
 * 값이 비어 있거나 플레이스홀더 상태이면 자동으로 로컬 체험(Demo) 모드로 동작합니다.
 */
window.APP_CONFIG = {
  FARM_ID: 'little-farm-01',
  FIREBASE_CONFIG: {
    apiKey: 'YOUR_FIREBASE_API_KEY',
    authDomain: 'YOUR_PROJECT.firebaseapp.com',
    projectId: 'YOUR_PROJECT_ID',
    storageBucket: 'YOUR_PROJECT.appspot.com',
    messagingSenderId: 'YOUR_SENDER_ID',
    appId: 'YOUR_APP_ID'
  }
};

window.isFirebaseConfigured = function () {
  const cfg = window.APP_CONFIG.FIREBASE_CONFIG;
  return Boolean(cfg && cfg.apiKey && !cfg.apiKey.startsWith('YOUR_'));
};
