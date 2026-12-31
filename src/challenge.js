  /* ---------- 영어 챌린지 ----------
     방 데이터는 금융 방과 같은 rooms/{rid}/docs 에 암호화해 저장 (문서 이름: uid~eng) */
  const ENG = { name: '취두부', size: 6, from: '2027-01-04', to: '2027-01-31', perWeek: 5,
    min: 60 * 60,      // 하루 인증 기준
    cap: 3 * 3600,     // 타이머 자동 종료
    weeks: [['2027-01-04', '2027-01-10'], ['2027-01-11', '2027-01-17'], ['2027-01-18', '2027-01-24'], ['2027-01-25', '2027-01-31']] };
  const EXAMS = ['토익스피킹', '오픽'];
  const E = { code: '', room: null, members: {}, ready: false, off: null, joining: false, edit: false, tmpExam: null, draft: null, busy: false };

  function engWatch() {
    const code = normCode(S.mine.profile && S.mine.profile.eng);
    if (code === E.code) { engProfile(); return; }
    if (E.off) E.off();
    Object.assign(E, { code, room: null, members: {}, ready: false, off: null, edit: false });
    if (code.length !== 16) { schedule(); return; }
    roomOf(code).then(r => {
      if (E.code !== code) return; E.room = r;
      E.off = roomDocs(r.rid).onSnapshot({ includeMetadataChanges: true }, async snap => {
        const next = {};
        for (const x of snap.docs.map(d => d.data())) {
          if (x.id !== 'eng') continue;
          const plain = await dec(r.key, x); if (plain) try { next[x.uid] = JSON.parse(plain); } catch (e) {}
        }
        if (E.code !== code) return;
        E.members = next;
        // 서버에서 확인하기 전에는 쓰지 않음 (다른 기기의 기록을 덮어쓰지 않게)
        if (!snap.metadata.fromCache && !E.ready) { E.ready = true; if (!next[S.me]) engSave({}); }
        engProfile(); engTick(); schedule();
      }, () => toast('챌린지를 불러오지 못했어요'));
    });
  }
  const myEng = () => E.members[S.me];
  function engSave(patch) {
    const P = S.mine.profile; if (!E.room || !P) return;
    const cur = myEng() || { joined: Date.now(), exam: '', goal: '', run: 0, log: {}, memo: {} };
    const next = { ...cur, ...patch, nick: P.nick || '', color: P.color || '', avatar: P.avatar || '' };
    E.members = { ...E.members, [S.me]: next }; schedule();
    const rid = E.room.rid;
    enc(E.room.key, JSON.stringify(next)).then(o => roomDocs(rid).doc(`${S.me}~eng`).set({ uid: S.me, id: 'eng', ...o })).catch(wfail);
  }
  // 이름·색·사진을 바꾸면 챌린지 방에도 반영
  function engProfile() {
    const m = myEng(), P = S.mine.profile; if (!E.ready || !m || !P) return;
    if (m.nick !== (P.nick || '') || m.color !== (P.color || '') || m.avatar !== (P.avatar || '')) engSave({});
  }

  /* 타이머: 시작 시각만 저장하므로 화면을 꺼도 계속 계산됨 */
  const runSec = m => m && m.run ? Math.max(0, Math.min(ENG.cap, Math.floor((Date.now() - m.run) / 1000))) : 0;
  const daySec = (m, d) => (m.log && m.log[d] || 0) + (m.run && ymdOf(new Date(m.run)) === d ? runSec(m) : 0);
  const clock = s => `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  const hm = s => { const m = Math.floor(s / 60); return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`; };
  const between = (d, a, b) => d >= a && d <= b;
  function engStats(m) {
    const t = todayStr(), w = ENG.weeks.findIndex(([a, b]) => between(t, a, b));
    const days = new Set(Object.keys(m.log || {})); if (m.run) days.add(ymdOf(new Date(m.run)));
    let week = 0, total = 0, count = 0;
    for (const d of days) {
      if (!between(d, ENG.from, ENG.to)) continue;
      const s = daySec(m, d); total += s;
      if (s >= ENG.min) { count++; if (w >= 0 && between(d, ...ENG.weeks[w])) week++; }
    }
    return { today: daySec(m, t), week, weekNo: w + 1, total, count };
  }
  function engStart() {
    const m = myEng(); if (!E.ready || !m || m.run) return;
    if (todayStr() > ENG.to) { toast('챌린지가 끝났어요'); return; }
    engSave({ run: Date.now() });
  }
  function engStop() {
    const m = myEng(); if (!E.ready || !m || !m.run) return;
    const d = ymdOf(new Date(m.run)), sec = runSec(m);
    engSave({ run: 0, log: { ...(m.log || {}), [d]: ((m.log || {})[d] || 0) + sec } });
  }
  function engTick() {
    const m = myEng(); if (E.ready && m && m.run && runSec(m) >= ENG.cap) { engStop(); toast('3시간이 지나 타이머를 종료했어요'); }
  }
  let engMin = '';
  setInterval(() => {
    engTick();
    const m = myEng(), el = $('#engClock'); if (el && m) el.textContent = clock(daySec(m, todayStr()));
    const now = `${todayStr()} ${new Date().getMinutes()}`;
    if (S.engOpen && now !== engMin) { engMin = now; schedule(); }
  }, 1000);

  /* ---------- 화면 ---------- */
  const dday = () => { const t = todayStr(); if (t > ENG.to) return '종료';
    const n = Math.round((new Date(ENG.to + 'T00:00:00') - new Date(t + 'T00:00:00')) / 86400000); return n ? `D-${n}` : 'D-DAY'; };
  const engList = () => Object.keys(E.members).sort((a, b) => a === S.me ? -1 : b === S.me ? 1 : (E.members[a].joined || 0) - (E.members[b].joined || 0));
  const engAv = (m, px) => avatarOf({ nick: m.nick || '친구', avatar: m.avatar }, okColor(m.color) || PALETTE[0], px);

  function engHome() {
    const head = '<div class="sech"><h2>영어 챌린지</h2></div>';
    if (E.code.length === 16) {
      const ids = engList();
      return `${head}<div class="swipe"><button class="swdel" data-act="engDel">나가기</button><button class="card roomrow" data-act="engEnter">
        <span class="pair">${ids.map(u => engAv(E.members[u], 28)).join('')}</span>
        <span class="mid"><div class="t">${ENG.name}</div><div class="s num">1/4 ~ 1/31 · ${ids.length || 1}/${ENG.size}명</div></span><span class="chev" aria-hidden="true">›</span></button></div>`;
    }
    return `${head}${E.joining ? `<section class="card"><div class="field"><label for="eCode">초대 코드</label><input class="in codein" id="eCode" maxlength="19" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></div>
        <div class="btns" style="margin-top:12px"><button class="btn line" data-act="engJoinClose">취소</button><button class="btn" data-act="engJoin">입장</button></div></section>`
      : '<div class="btns"><button class="btn" data-act="engNew">챌린지 방 만들기</button><button class="btn ghost" data-act="engJoinOpen">코드로 입장</button></div>'}`;
  }
  function roomsView() {
    return location.hash === '#tour' ? financeView() : financeView() + engHome();
  }
  function engView() {
    const m = myEng();
    if (!E.ready || !m) return '<div class="empty">불러오는 중</div>';
    const t = todayStr(), ids = engList(), editing = E.edit || !m.exam;
    const exam = E.tmpExam || m.exam;
    const before = t < ENG.from;
    const goal = editing ? `<section class="card">
        <div class="flab">시험</div>
        <div class="fopts">${EXAMS.map(x => `<button data-act="engExam" data-v="${x}" aria-pressed="${exam === x}">${x}</button>`).join('')}</div>
        <div class="flab">목표 점수</div>
        <input class="in" id="eGoal" maxlength="10" autocomplete="off" aria-label="목표 점수" placeholder="${exam === '오픽' ? 'IH' : '140'}" value="${esc(m.goal || '')}">
        <button class="btn wide" data-act="engGoal" style="margin-top:12px">저장</button></section>`
      : `<button class="card ego" data-act="engEdit"><span>${esc(m.exam)} <b>${esc(m.goal)}</b></span><span class="chev" aria-hidden="true">›</span></button>`;
    const rows = ids.map(u => { const x = E.members[u], s = engStats(x);
      return `<div class="erow">${engAv(x, 36)}
        <div class="mid"><div class="t">${esc(x.nick || '친구')}${x.run ? '<em>공부 중</em>' : ''}</div>
          <div class="s num">${x.exam ? `${esc(x.exam)} ${esc(x.goal)} · ` : ''}총 ${hm(s.total)}</div>${(x.memo || {})[t] ? `<div class="em">${esc(x.memo[t])}</div>` : ''}</div>
        <div class="rt num"><b class="${s.today >= ENG.min ? 'ok' : ''}">${s.today >= ENG.min ? '✓ ' : ''}${hm(s.today)}</b><span>${s.weekNo ? `이번 주 ${s.week}/${ENG.perWeek}` : before ? '1/4 시작' : `${s.count}일 인증`}</span></div></div>`; }).join('');
    return `<div class="ehead"><h2>${ENG.name}</h2><span class="num">1/4 ~ 1/31 · ${dday()}</span></div>
      <section class="card etimer ${m.run ? 'on' : ''}">
        <div class="lab">오늘 공부 시간</div>
        <div class="num" id="engClock">${clock(daySec(m, t))}</div>
        <button class="btn wide" data-act="${m.run ? 'engStop' : 'engStart'}">${m.run ? '종료' : '공부 시작'}</button>
        <div class="note">하루 합계 1시간 이상이면 인증</div></section>
      <section class="card"><div class="flab" style="margin-top:0">오늘 내가 한 공부</div>
        <div class="ememo"><input class="in" id="eMemo" maxlength="60" autocomplete="off" aria-label="오늘 내가 한 공부" placeholder="예: 21회 모의고사" value="${esc(E.draft != null ? E.draft : (m.memo || {})[t] || '')}"><button class="btn ghost" data-act="engMemo">저장</button></div></section>
      ${goal}
      <section class="card elist">${rows}</section>
      ${ids.length < ENG.size ? `<section class="card" style="text-align:center"><div class="flab" style="margin-top:0">초대 코드 · ${ids.length}/${ENG.size}명</div>
        <div class="codebox">${fmtCode(E.code)}</div><button class="btn ghost wide" data-act="engCopy">코드 복사</button></section>` : ''}`;
  }

  /* ---------- 방 만들기 · 입장 · 나가기 ---------- */
  async function engNew() {
    if (E.code) return;
    await updProfile({ eng: genCode() }); engWatch(); S.engOpen = true; window.scrollTo(0, 0); schedule();
  }
  async function engJoin() {
    const el = $('#eCode'), code = normCode(el && el.value);
    if (code.length !== 16) { toast('코드 16자리를 확인해주세요'); return; }
    if (E.busy) return; E.busy = true;
    try {
      const r = await roomOf(code); let others = 0, mine = false;
      for (const x of (await roomDocs(r.rid).get()).docs.map(d => d.data())) {
        if (x.id !== 'eng' || !(await dec(r.key, x))) continue;
        if (x.uid === S.me) mine = true; else others++;
      }
      if (!others && !mine) toast('이 코드의 챌린지를 찾지 못했어요');
      else if (!mine && others >= ENG.size) toast(`이미 ${ENG.size}명이 모두 들어온 방이에요`);
      else { E.joining = false; await updProfile({ eng: code }); engWatch(); S.engOpen = true; window.scrollTo(0, 0); }
    } catch (e) { toast('인터넷 연결을 확인해주세요'); }
    E.busy = false; schedule();
  }
  function engDel() {
    askTyped('챌린지에서 나갈까요? 내 공부 기록도 지워져요', '삭제할게요', '나가기', async () => {
      const room = E.room; S.engOpen = false;
      await updProfile({ eng: '' }); engWatch();
      if (room) roomDocs(room.rid).doc(`${S.me}~eng`).delete().catch(wfail);
    });
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act]'); if (!t) return;
    switch (t.dataset.act) {
      case 'rooms': S.engOpen = false; E.edit = false; E.tmpExam = null; break;
      case 'engEnter': if (Date.now() - swipedAt < 400) break; if (t.classList.contains('open')) { t.classList.remove('open'); break; } S.engOpen = true; window.scrollTo(0, 0); schedule(); break;
      case 'engNew': engNew(); break;
      case 'engJoinOpen': E.joining = true; schedule(); setTimeout(() => { const i = $('#eCode'); i && i.focus(); }, 80); break;
      case 'engJoinClose': E.joining = false; schedule(); break;
      case 'engJoin': engJoin(); break;
      case 'engDel': engDel(); break;
      case 'engStart': engStart(); break;
      case 'engStop': engStop(); break;
      case 'engExam': { const i = $('#eGoal'), v = i ? i.value : ''; E.tmpExam = t.dataset.v; E.edit = true;
        document.querySelectorAll('[data-act="engExam"]').forEach(b => b.setAttribute('aria-pressed', String(b === t)));
        if (i) { i.placeholder = t.dataset.v === '오픽' ? 'IH' : '140'; i.value = v; } break; }
      case 'engMemo': { const i = $('#eMemo'), m = myEng(); if (!i || !m) break;
        const text = i.value.trim(); E.draft = null; i.blur(); engSave({ memo: { ...(m.memo || {}), [todayStr()]: text } }); toast('저장했어요'); break; }
      case 'engEdit': E.edit = true; E.tmpExam = null; schedule(); break;
      case 'engGoal': { const m = myEng(), exam = E.tmpExam || (m && m.exam), goal = ($('#eGoal').value || '').trim();
        if (!exam) { toast('시험을 골라주세요'); break; } if (!goal) { toast('목표 점수를 입력해주세요'); break; }
        E.edit = false; E.tmpExam = null; t.blur(); engSave({ exam, goal }); break; }
      case 'engCopy': navigator.clipboard.writeText(fmtCode(E.code)).then(() => toast('초대 코드를 복사했어요'), () => toast('코드를 길게 눌러 복사해주세요')); break;
    }
  });
  document.addEventListener('input', e => { if (e.target.id === 'eCode') e.target.value = fmtCode(e.target.value).slice(0, 19);
    if (e.target.id === 'eMemo') E.draft = e.target.value; });

