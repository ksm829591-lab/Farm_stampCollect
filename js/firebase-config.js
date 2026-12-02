/**
 * Firebase 프로젝트 설정 및 초기화
 */
window.APP_CONFIG = {
  FARM_ID: 'farm-stampcollect',
  FIREBASE_CONFIG: {
    apiKey: 'AIzaSyB0VmwS9WPrEl6TrHcN5HiQ_9U3ZT9fQcE',
    authDomain: 'farm-stampcollect.firebaseapp.com',
    projectId: 'farm-stampcollect',
    storageBucket: 'farm-stampcollect.firebasestorage.app',
    messagingSenderId: '641323705618',
    appId: '1:641323705618:web:d5b1dbae5a991b4152ffcb'
  }
};

if (typeof firebase !== 'undefined' && !firebase.apps.length) {
  firebase.initializeApp(window.APP_CONFIG.FIREBASE_CONFIG);
  window.fbAuth = firebase.auth();
  window.fbDb = firebase.firestore();
}
