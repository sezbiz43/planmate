import re
src=open('src/app.html',encoding='utf-8').read()
body=src[src.index('<body>')+6:src.rindex('</body>')]
def rep(a,b,n=1):
    global body
    assert body.count(a)==n,(a,body.count(a)); body=body.replace(a,b)
def cut(start,end,new):
    global body
    i=body.index(start); j=body.index(end,i); body=body[:i]+new+body[j:]

body=re.sub(r'<title>.*?</title>\n?','',body,count=1)
body=re.sub(r'<meta name="claude:[^>]*>\n?','',body)
rep('<claude-header></claude-header>','')

# 저장 연결
cut('  async function boot() {','  /* ---------- 방 ---------- */',"""  async function boot() {
    const u = await WEB.ready;
    if (u) startApp(u); else { S.ready = true; schedule(); }
  }
  function startApp(u) {
    S.db = WEB.fs; S.me = u.uid; S.myName = u.displayName || ''; S.ready = true; S.wiz.auth = 'in';
    S.timer = setTimeout(() => { if (!S.loaded) { S.slow = true; schedule(); } }, 10000);
    startPrivate(); startPub(); schedule();
  }
  async function signIn(kind) {
    if (S.me || S.signing) return; S.signing = true;
    try { startApp(await WEB[kind]()); } catch (e) { const m = WEB.message(e); if (m) toast(m); }
    S.signing = false;
  }
  async function linkGoogle() {
    try { await WEB.link(); toast('Google 계정을 연결했어요'); S.lastHtml = ''; schedule(); }
    catch (e) {
      if (e && e.code === 'auth/credential-already-in-use' && e.credential) {
        S.dlg = () => {};
        S.pendingCred = e.credential;
        $('#dlg').innerHTML = `<div class="dlgscrim" data-act="dlgNo"><div class="dlg" role="alertdialog"><p>이 Google 계정의 기록을 불러올까요?</p>
          <div class="note" style="margin:-10px 0 14px">지금 로그인 없이 쓴 기록은 보이지 않게 돼요</div>
          <div class="btns"><button class="btn line" data-act="dlgNo">취소</button><button class="btn" data-act="useGoogle">불러오기</button></div></div></div>`;
        return;
      }
      const m = WEB.message(e); if (m) toast(m);
    }
  }

""")
cut('  function startPub() {','  async function boot() {',"""  const roomDocs = rid => WEB.fs.collection(`rooms/${rid}/docs`);
  const regroup = () => { const raw = {};
    for (const rid of Object.keys(S.roomRaw)) for (const x of S.roomRaw[rid]) (raw[x.uid] = raw[x.uid] || []).push({ id: x.id, data: x });
    S.raw = raw; };
  function startPub() {
    S.roomRaw = {}; S.pend = new Set();
    setTimeout(() => { if (!S.pubReady) { S.pubReady = true; autoEnter(); schedule(); } }, 6000);
  }
  function checkReady() { if (!S.pubReady && !S.pend.size) { S.pubReady = true; autoEnter(); maybeSync(); schedule(); } }
  function watchRooms() {
    const want = new Set(S.rooms.map(r => r.rid));
    for (const rid of Object.keys(S.subs)) if (!want.has(rid)) { S.subs[rid](); delete S.subs[rid]; delete S.roomRaw[rid]; S.pend.delete(rid); regroup(); }
    for (const rid of want) {
      if (S.subs[rid]) continue;
      S.pend.add(rid);
      S.subs[rid] = roomDocs(rid).onSnapshot({ includeMetadataChanges: true }, snap => {
        S.roomRaw[rid] = snap.docs.map(x => x.data()); regroup();
        if (!snap.metadata.fromCache) S.pend.delete(rid);
        decryptAll().then(checkReady);
      }, () => { S.pend.delete(rid); checkReady(); });
    }
  }

""")
rep("    S.rooms = rooms;\n","    S.rooms = rooms;\n    watchRooms(); if (!rooms.length) checkReady();\n")
rep("S.db.collection(base).onSnapshot(snap => {","S.db.collection(base).onSnapshot({ includeMetadataChanges: true }, snap => {")
rep("S.db.collection(`${base}/lists/spends`).onSnapshot(snap => {","S.db.collection(`${base}/lists/spends`).onSnapshot({ includeMetadataChanges: true }, snap => {")
rep("if (!S.mine.profile && !S.migTried) {","if (false) {")
# 방 데이터 쓰기/지우기
rep("          if (!S.pubMade) { await S.db.doc(`pub/${S.me}`).set({ t: Date.now() }); S.pubMade = true; }\n","")
rep("await S.db.doc(`pub/${S.me}/r/${id}`).set(await enc(r.key, plain));","await roomDocs(r.rid).doc(`${S.me}~${id}`).set({ uid: S.me, id, ...(await enc(r.key, plain)) });")
rep("S.db.doc(`pub/${S.me}/r/${id}`).delete()","(delete S.last[id], roomDocs(r.rid).doc(`${S.me}~${id}`).delete())")
rep("    const r = await roomOf(code), others = []; let size = 2;\n","""    const r = await roomOf(code), others = []; let size = 2;
    try { S.roomRaw[r.rid] = (await roomDocs(r.rid).get()).docs.map(x => x.data()); regroup(); } catch (e) { toast('인터넷 연결을 확인해주세요'); return; }
""")

# 첫 화면 로그인
rep("${(location.hash === '#tour' || location.hash === '#welcome') && !W.auth ? `","${!S.me ? `")
rep('\n        <button class="linkbtn" data-act="authRecover">복구 코드로 불러오기</button>','')
rep('<button class="btn line" data-act="authGuest">','<button class="btn line" data-act="authGuest">')
a=body.index("      case 'authGoogle':"); b=body.index('\n',a)
body=body[:a]+"""      case 'authGoogle': signIn('google'); break;
      case 'linkGoogle': linkGoogle(); break;
      case 'useGoogle': closeDlg(); WEB.useCredential(S.pendingCred).then(() => location.reload()).catch(e => toast(WEB.message(e))); break;"""+body[b:]
rep("case 'authGuest': S.wiz.auth = 'guest'; schedule(); break;","case 'authGuest': signIn('guest'); break;")
a=body.index("if (!S.db || !S.me) return `"); b=body.index('\n',a)
body=body[:a]+"if (!S.me) return wiz0();"+body[b:]
rep("(location.hash === '#welcome' || location.hash === '#tour' || (S.loaded && S.me && !S.mine.profile))","(location.hash === '#welcome' || location.hash === '#tour' || (S.ready && !S.me) || (S.loaded && S.me && !S.mine.profile))",2)
# 내 코드 → Google 계정 연결
rep("${row('myCode', '내 코드 확인하기')}","${WEB.auth.currentUser && WEB.auth.currentUser.isAnonymous ? row('linkGoogle', 'Google 계정 연결') : ''}")
# 공유 버튼: 폰의 공유창
cut('  function wireShare() {','  /* ---------- 달력 ---------- */',"""  function wireShare() {
    if (!navigator.share) return;
    document.querySelectorAll('[data-share]').forEach(btn => { btn.hidden = false;
      btn._ctl = { set: () => { const r = curRoom(); return navigator.share({ text: `플랜메이트 초대 코드 ${r ? fmtCode(r.code) : ''}\\n${location.origin}` }); }, release() {} }; });
  }

""")

# 이름 입력 화면의 이전 버튼
rep('<button class="btn wide" data-act="wiz0">다음</button>', "${S.me ? '<div class=\"btns\"><button class=\"btn line\" data-act=\"wizOut\">이전</button><button class=\"btn\" data-act=\"wiz0\">다음</button></div>' : '<button class=\"btn wide\" data-act=\"wiz0\">다음</button>'}")
rep("      case 'linkGoogle': linkGoogle(); break;", "      case 'linkGoogle': linkGoogle(); break;\n      case 'wizOut': if (!S.mine.profile) WEB.leave().then(() => location.reload()); break;")

head='''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>플랜메이트</title>
<meta name="description" content="친구와 2~4명이 함께 쓰는 월간 지출 목표 앱">
<meta name="theme-color" content="#ffffff">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="플랜메이트">
<style>:root{box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}html{scroll-padding-top:env(safe-area-inset-top,0px)}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style>
</head>
<body>
'''
i=body.index('<script>')
libs='''<script src="vendor/firebase-app-compat.js"></script>
<script src="vendor/firebase-auth-compat.js"></script>
<script src="vendor/firebase-firestore-compat.js"></script>
<script src="adapter.js"></script>
'''
tail="<script>if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});</script>\n</body>\n</html>\n"
open('site/index.html','w',encoding='utf-8').write(head+body[:i]+libs+body[i:]+tail)
import shutil
shutil.copy('src/adapter.js','site/adapter.js')
