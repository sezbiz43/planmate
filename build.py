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
rep("${(location.hash === '#tour' || location.hash === '#welcome') && !W.auth ? `","${!S.me && W.auth !== 'recover' ? `")
rep('<button class="btn line" data-act="authGuest">','<button class="btn line" data-act="authGuest">')
a=body.index("      case 'authGoogle':"); b=body.index('\n',a)
body=body[:a]+"""      case 'authGoogle': signIn('google'); break;
      case 'linkGoogle': linkGoogle(); break;
      case 'useGoogle': closeDlg(); WEB.useCredential(S.pendingCred).then(() => location.reload()).catch(e => toast(WEB.message(e))); break;"""+body[b:]
rep("case 'authGuest': S.wiz.auth = 'guest'; schedule(); break;","case 'authGuest': signIn('guest'); break;")
a=body.index("if (!S.db || !S.me) return `"); b=body.index('\n',a)
body=body[:a]+"if (!S.me) return wiz0();"+body[b:]
rep("(location.hash === '#welcome' || location.hash === '#tour' || (S.loaded && S.me && !S.mine.profile))","(location.hash === '#welcome' || location.hash === '#tour' || (S.ready && !S.me) || (S.loaded && S.me && !S.mine.profile))",2)
# 내 코드 + Google 계정 연결 (Google 로그인이 아닌 사용자)
rep("${row('myCode', '내 코드 확인하기')}","${WEB.hasGoogle() ? '' : row('myCode', '내 코드 확인하기') + row('linkGoogle', 'Google 계정 연결')}")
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

# 가입 단계 목표 문구
rep('<h2 style="margin-bottom:18px">${m}월 목표 지출</h2>', '<h2 style="margin-bottom:18px">이번 달 목표 지출</h2>')

# 복구 코드 저장·불러오기
rep("  function showMyCode() {\n    S.recCode = myCode();", """  const newCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return [...crypto.getRandomValues(new Uint8Array(16))].map(n => A[n % A.length]).join('').match(/.{4}/g).join('-'); };
  async function keepCode() {
    const P = S.mine.profile; let code = P && P.recCode;
    if (!code) { code = newCode(); await updProfile({ recCode: code }); }
    try { await WEB.saveCode(code); return code; } catch (e) { toast(WEB.message(e) || '코드를 저장하지 못했어요'); return null; }
  }
  function showMyCode(code) {
    S.recCode = code;""")
rep("  function askRecovery() {\n    S.recCode = myCode();", "  function askRecovery(code) {\n    S.recCode = code || myCode();")
rep("case 'myCode': showMyCode(); break;", "case 'myCode': keepCode().then(c => c && showMyCode(c)); break;")
a=body.index("      case 'recGo':"); b=body.index('\n',a)
body=body[:a]+"""      case 'recGo': { const c = ($('#rCode').value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length < 16) { toast('복구 코드 16자리를 입력해주세요'); break; }
        if (S.signing) break; S.signing = true;
        WEB.codeLogin(c).then(() => location.reload()).catch(e => { S.signing = false; const m = WEB.message(e); if (m) toast(m); }); break; }"""+body[b:]
rep("    const prof = { nick, color: W.color || PALETTE[0], pays: [], favs: [], rooms: [], pacts: {}, createdAt: Date.now() };",
    "    const prof = { nick, color: W.color || PALETTE[0], pays: [], favs: [], rooms: [], pacts: {}, createdAt: Date.now() };\n    const code = WEB.hasGoogle() ? null : newCode(); if (code) prof.recCode = code;")
rep("      await S.db.doc(`${base}/profile`).set(prof);\n    } catch (e) { wfail(e); }",
    "      await S.db.doc(`${base}/profile`).set(prof);\n    } catch (e) { wfail(e); return; }\n    if (code) try { await WEB.saveCode(code); askRecovery(code); } catch (e) { toast(WEB.message(e) || '코드를 저장하지 못했어요'); }")

# 방 목록 오른쪽 위: 로그아웃
rep("\n      \n    </div>\n    </header>", """
      <button class="mebtn" id="mebtn" data-act="account" aria-label="로그아웃" hidden><svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4.2"/><path d="M3.8 21c0-4.6 3.7-7.4 8.2-7.4s8.2 2.8 8.2 7.4z"/></svg></button>
    </div>
    </header>""")
rep("    $('#tabbar').hidden = !room;\n", "    $('#tabbar').hidden = !room;\n    $('#mebtn').hidden = !(S.ready && S.me && S.mine.profile && !S.cur && location.hash !== '#welcome');\n")
rep("  function closeDlg() {", """  async function askLogout() {
    let code = null;
    if (!WEB.hasGoogle()) { code = await keepCode(); if (!code) return; }
    S.recCode = code; S.dlg = () => {};
    $('#dlg').innerHTML = `<div class="dlgscrim" data-act="dlgNo"><div class="dlg" role="alertdialog" aria-label="로그아웃"><p>로그아웃할까요?</p>
      ${code ? `<div class="note" style="margin:-10px 0 14px">다시 들어올 때 이 코드가 필요해요</div>
      <div class="codebox" style="text-align:center;margin-bottom:8px;font-size:17px;letter-spacing:.03em;white-space:nowrap">${code}</div>
      <button class="btn ghost wide" data-act="recCopy" style="margin-bottom:8px">코드 복사</button>` : ''}
      <div class="btns"><button class="btn line" data-act="dlgNo">취소</button><button class="btn" data-act="logout">로그아웃</button></div></div></div>`;
  }
  function closeDlg() {""")
rep("      case 'linkGoogle': linkGoogle(); break;", "      case 'linkGoogle': linkGoogle(); break;\n      case 'account': askLogout(); break;\n      case 'logout': WEB.logout().then(() => location.reload()); break;")

# 영어 챌린지: 방 목록을 금융/영어로 나눔
rep('<div class="h">내 방 ${S.rooms.length}/3</div>', '<div class="sech"><h2>금융 챌린지</h2><span class="num">${S.rooms.length}/3</span></div>')
rep("  function roomsView() {", "  function financeView() {")
# 가입: 프로필 다음에 챌린지 선택 → 금융은 목표 지출, 영어는 코드 입장
rep("  function wiz2() {", "  function wizGoal() {")
rep("case 'wizBack': if (S.wiz.step === 2)", "case 'wizBack': if (S.wiz.step === 2 && S.wiz.pick) { if (S.wiz.pick === 'money') S.wiz.goal = String(num($('#wGoal')) || ''); S.wiz.pick = ''; schedule(); break; } if (S.wiz.step === 2)")
rep("if (!S.cur) return roomsView();", "if (!S.cur) return S.engOpen ? engView() : roomsView();")
rep("if (S.rooms.length === 1) {", "if (S.rooms.length === 1 && !(S.mine.profile && S.mine.profile.eng)) {")
rep("    $('#fab').hidden = true;\n", "    $('#fab').hidden = true;\n    if (S.engOpen) engTabs();\n")
rep("    await loadRooms();\n", "    await loadRooms();\n    engWatch();\n")
rep("const vk = [S.tab, S.wiz.step, S.cur,", "const vk = [S.tab, S.wiz.step, S.wiz.pick, S.cur, S.engOpen,")
rep("$('#backbtn').hidden = !(S.ready && S.cur &&", "$('#backbtn').hidden = !(S.ready && (S.cur || S.engOpen) &&")
rep("&& !S.cur && location.hash !== '#welcome');", "&& !S.cur && !S.engOpen && location.hash !== '#welcome');")
rep("  /* ---------- 이벤트 ---------- */", open('src/challenge.js',encoding='utf-8').read() + "  /* ---------- 이벤트 ---------- */")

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
css='<style>.mebtn{margin-left:auto;flex:none;width:36px;height:36px;padding:0;border:0;background:none;display:grid;place-items:center;border-radius:10px;color:var(--muted)}.mebtn[hidden]{display:none}.mebtn:active{background:var(--line)}</style>\n'
css+='''<style>.sech{display:flex;align-items:baseline;justify-content:center;gap:8px;margin:6px 0}.sech h2{margin:0;font-size:17px}.sech span{color:var(--muted);font-size:13px}.btns+.sech{margin-top:28px}
.ehead{text-align:center;margin-bottom:12px}.ehead h2{margin:0;font-size:20px}.ehead span{color:var(--muted);font-size:13px}
.egp{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:10px;padding:10px}.egp.solo{grid-template-columns:1fr}
.eme{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:1px solid var(--line);border-radius:12px;padding:10px 8px;min-width:0;text-align:center}
.eme .nm{font-weight:700;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.eme .gl,.eme .wk{font-size:11px;color:var(--muted)}.eme b{font-size:18px;white-space:nowrap}.eme b.ok,.emate .tm.ok{color:var(--accent)}.eme .bar{width:100%;margin:4px 0 0}.eme .bar>i{display:block;height:100%}
.emates{display:flex;flex-direction:column;justify-content:center;min-width:0}
.emate{display:grid;grid-template-columns:24px minmax(0,1fr) auto 30px;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid var(--line)}.emate:last-child{border-bottom:0}
.emate .nm{font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.emate .tm{font-size:12px}.emate .wk{font-size:11px;color:var(--muted);text-align:right;white-space:nowrap}.emate .live{display:inline-block;width:6px;height:6px;border-radius:50%;margin-left:4px;vertical-align:middle}
.ecal .day{min-height:60px}.ecal .dots{display:flex;flex-wrap:wrap;justify-content:center;gap:3px;padding:2px 3px}.ecal .dots i{width:9px;height:9px;border-radius:50%}
.efine{padding:10px 0;border-top:1px solid var(--line)}.eft{display:flex;gap:8px;align-items:baseline}.eft span{font-size:12px;color:var(--muted)}
.efr{display:flex;align-items:center;gap:8px;padding-top:8px;font-size:14px}.efr i{width:9px;height:9px;border-radius:50%;flex:none}.efr .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.efr .n{font-size:12px;color:var(--muted)}
.eftog+.efine{margin-top:12px}
.cat .n small{margin-left:auto;font-size:12px;font-weight:500;color:var(--muted)}.es{display:grid;grid-template-columns:52px minmax(0,1fr) 40px 28px;gap:8px;align-items:center;margin-top:6px;font-size:12px}.es .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.es .bar{height:8px;margin:0}.es .bar>i{display:block;height:100%}.es .v{text-align:right}.es .c{text-align:right;color:var(--muted)}.es .c.ok{color:var(--accent);font-weight:700}
.efr.wait{color:var(--muted);font-size:13px}.efines>.efine:first-child{border-top:0}
.eft .sum{margin-left:auto;font-size:13px;color:var(--accent)}.efr .pay{flex:none;width:72px;text-align:center;font:inherit;font-size:12px;font-weight:600;padding:5px 0;border-radius:8px;border:1px solid var(--line);color:var(--muted);background:var(--surface)}.efr .pay[aria-pressed="true"]{background:var(--accent-soft);border-color:var(--accent-soft);color:var(--accent)}
.egoal .flab,.field .flab{margin:12px 0 8px;font-size:13px;font-weight:600;color:var(--muted);text-align:center}.egoal .fopts,.field .fopts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:100%}.egoal .fopts button,.field .fopts button{height:42px;border-radius:12px;background:var(--surface);border:1.5px solid var(--line);font-size:14px;font-weight:600}.egoal .fopts button[aria-pressed="true"],.field .fopts button[aria-pressed="true"]{border-color:var(--accent);background:var(--accent-soft);color:var(--accent)}.egoal .in{text-align:center}
.picks{display:grid;grid-template-columns:1fr 1fr;gap:10px}.picks button{height:110px;border-radius:16px;background:var(--fill);border:1.5px solid var(--line);font-size:18px;font-weight:700}.picks button:active{border-color:var(--accent);background:var(--accent-soft);color:var(--accent)}.wiznew{display:block;margin:16px auto 0}
.egoal input[type="date"],.field input[type="date"]{-webkit-appearance:none;appearance:none;display:block;min-width:0;height:46px;text-align:center}.xline{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:3px 6px;max-width:100%;font-size:12px}.xp{display:flex;align-items:center;gap:4px;white-space:nowrap}.etag{font-style:normal;font-size:10px;font-weight:700;line-height:1;padding:3px 7px;border-radius:99px;background:var(--accent-soft);color:var(--accent)}.xsep{color:var(--line)}.eme .xline{flex-direction:column}.eme .xsep{display:none}.emates{container-type:inline-size}.emate .xline{grid-column:1/-1;justify-content:flex-start;gap:2px 4px;font-size:11px;row-gap:3px;margin-top:-2px}.emate .xp{gap:3px}.emate .etag{font-size:9.5px;padding:2px 5px}@container (max-width:150px){.emate .xsep{display:none}.emate .xline{column-gap:8px}}@media (max-width:340px){.eme{padding-inline:4px}.eme b{font-size:15px}.etimer #engClock{font-size:26px}.etimer .etop .btn{padding-inline:10px;min-width:0}}.myhead .xline{font-size:14px}.myhead .etag{font-size:12px;padding:4px 10px}
.myday{padding-block:12px}.myday input{flex:none;min-width:130px;height:38px;background:var(--fill);border:1px solid var(--line);border-radius:10px;padding:0 10px;font-size:16px;text-align:center;-webkit-appearance:none;appearance:none}
.ecolor{justify-content:center}.ecolor .sw:disabled{opacity:.18}
.etop{display:flex;align-items:center;justify-content:space-between;gap:12px}.etop .btn{flex:none;width:auto;min-width:120px}.etimer .lab,.etimer .note{color:var(--muted);font-size:12px}#engClock{font-size:32px;font-weight:700}.etimer.on #engClock{color:var(--accent)}.etimer .ememo{margin:12px 0 8px}
.emon{text-align:center;font-size:15px;font-weight:700;margin:16px 0 10px}.ecal .cal+.cal{margin-top:3px}.ecal .day.out{opacity:.4}
.ememo{display:flex;gap:8px}.ememo .in{flex:1;min-width:0}.ememo .btn{flex:none;width:auto}
.erow{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid var(--line)}.erow:last-child{border-bottom:0}.erow .mid{flex:1;min-width:0}.erow .t{font-weight:600}.erow .t em{font-style:normal;font-size:11px;font-weight:700;color:var(--accent);background:var(--accent-soft);border-radius:99px;padding:2px 7px;margin-left:6px}.erow .s{font-size:12px;color:var(--muted)}.erow .em{font-size:13px;margin-top:2px;overflow-wrap:anywhere}.erow .rt{text-align:right;flex:none}.erow .rt b{display:block}.erow .rt b.ok{color:var(--accent)}.erow .rt span{font-size:12px;color:var(--muted)}</style>\n'''
open('site/index.html','w',encoding='utf-8').write(head+body[:i]+css+libs+body[i:]+tail)
import shutil
shutil.copy('src/adapter.js','site/adapter.js')
