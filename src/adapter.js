/* 플랜메이트 웹판: Firebase 연결 */
(() => {
  if (/KAKAOTALK/i.test(navigator.userAgent)) { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href); }
  firebase.initializeApp({
    apiKey: "AIzaSyD5q9TKM_XQ_3NmDH1wN9KHVzfv9f-pgDw",
    authDomain: "planmate-ff09a.firebaseapp.com",
    projectId: "planmate-ff09a",
    storageBucket: "planmate-ff09a.firebasestorage.app",
    messagingSenderId: "80999205130",
    appId: "1:80999205130:web:ef19a3a96abd09abf512f3"
  });
  const auth = firebase.auth(), fs = firebase.firestore();
  fs.settings({ ignoreUndefinedProperties: true, merge: true });
  auth.languageCode = 'ko';
  const google = () => new firebase.auth.GoogleAuthProvider();
  // 복구 코드: 코드에서 만든 값으로 Firebase 이메일 로그인에 연결
  const hex = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const creds = async code => { const c = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '');
    return [`c${(await hex(c + '|id')).slice(0, 40)}@planmate-ff09a.firebaseapp.com`, await hex(c + '|pw')]; };
  const has = id => !!(auth.currentUser && (auth.currentUser.providerData || []).some(p => p.providerId === id));
  window.WEB = {
    hasGoogle: () => has('google.com'),
    saveCode: async code => { if (has('password')) return; const [e, p] = await creds(code);
      await auth.currentUser.linkWithCredential(firebase.auth.EmailAuthProvider.credential(e, p)); },
    codeLogin: async code => { const [e, p] = await creds(code); return (await auth.signInWithEmailAndPassword(e, p)).user; },
    logout: () => auth.signOut(),
    auth, fs,
    ready: new Promise(res => { const off = auth.onAuthStateChanged(u => { off(); res(u); }, () => res(null)); }),
    guest: () => auth.signInAnonymously().then(r => r.user),
    google: () => auth.signInWithPopup(google()).then(r => r.user),
    link: () => auth.currentUser.linkWithPopup(google()).then(r => r.user),
    leave: () => { const u = auth.currentUser; return u && u.isAnonymous ? u.delete().catch(() => auth.signOut()) : auth.signOut(); },
    useCredential: c => auth.signInWithCredential(c).then(r => r.user),
    message: e => ({
      'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '',
      'auth/popup-blocked': '팝업이 차단됐어요. 팝업을 허용해주세요',
      'auth/unauthorized-domain': 'Firebase에 이 주소를 승인해야 해요',
      'auth/operation-not-allowed': 'Firebase에서 로그인 방식을 켜야 해요',
      'auth/network-request-failed': '인터넷 연결을 확인해주세요',
      'auth/invalid-credential': '복구 코드를 다시 확인해주세요', 'auth/invalid-login-credentials': '복구 코드를 다시 확인해주세요',
      'auth/user-not-found': '복구 코드를 다시 확인해주세요', 'auth/wrong-password': '복구 코드를 다시 확인해주세요',
      'auth/too-many-requests': '잠시 후 다시 시도해주세요'
    }[e && e.code] ?? '로그인하지 못했어요. 다시 시도해주세요')
  };
})();
