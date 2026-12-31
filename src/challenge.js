  /* ---------- 영어 챌린지 ----------
     방 데이터는 금융 방과 같은 rooms/{rid}/docs 에 암호화해 저장 (문서 이름: uid~eng) */
  const ENG = { name: '취두부', size: 6, from: '2027-01-04', to: '2027-01-31', perWeek: 5,
    min: 60 * 60,      // 하루 인증 기준
    cap: 3 * 3600,     // 타이머 자동 종료
    fine: 10000,       // 한 주에 5번을 못 채운 사람
    weeks: [['2027-01-04', '2027-01-10'], ['2027-01-11', '2027-01-17'], ['2027-01-18', '2027-01-24'], ['2027-01-25', '2027-01-31']] };
  const EXAMS = ['토익스피킹', '오픽'];
  const E = { code: '', room: null, members: {}, ready: false, off: null, joining: false, tmpExam: null, tmpColor: null, draft: null, tmpGoal: null, tmpDay: null, busy: false, tab: 'cal', stat: 'week' };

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
  // 방 만들기는 방장 전용 링크(?host=)로 접속한 사람만. 코드에는 키의 해시만 둠
  const HOST_HASH = '9890020fab1c17228f5bf6ecd8c64c8705085c294d67da854ea0df6dd7bac77f';
  let hostKey = '', isHost = false;
  function canMake() {
    let k = '';
    try {
      const q = new URLSearchParams(location.search).get('host');
      if (q) localStorage.setItem('engHost', q);
      k = q || localStorage.getItem('engHost') || '';
    } catch (e) {}
    const P = S.mine.profile; k = k || (P && P.engHost) || '';
    if (k && k !== hostKey) {
      hostKey = k;
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(k)).then(b => {
        isHost = Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('') === HOST_HASH; schedule(); });
    }
    // 계정에 저장해 두면 다른 기기에서도 유지
    if (isHost && P && P.engHost !== k) updProfile({ engHost: k });
    return isHost;
  }
  function engSave(patch) {
    const P = S.mine.profile; if (!E.room || !P) return;
    const cur = myEng() || { joined: Date.now(), exam: '', goal: '', c: '', run: 0, log: {}, memo: {} };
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
  // 벌금 집계 시각: 그 주 일요일이 끝난 뒤 0시 5분
  const cutoff = i => { const d = new Date(ENG.weeks[i][1] + 'T00:05:00'); d.setDate(d.getDate() + 1); return d.getTime(); };
  // 타이머는 3시간 또는 그 주의 집계 시각까지만 계산
  const runEnd = m => { const d = ymdOf(new Date(m.run)), i = ENG.weeks.findIndex(([a, b]) => between(d, a, b));
    return Math.min(m.run + ENG.cap * 1000, i < 0 ? Infinity : cutoff(i)); };
  const runSec = m => m && m.run ? Math.max(0, Math.floor((Math.min(Date.now(), runEnd(m)) - m.run) / 1000)) : 0;
  const running = m => !!(m && m.run) && Date.now() < runEnd(m);
  const daySec = (m, d) => (m.log && m.log[d] || 0) + (m.run && ymdOf(new Date(m.run)) === d ? runSec(m) : 0);
  const clock = s => `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  const hm = s => { const m = Math.floor(s / 60); return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`; };
  const between = (d, a, b) => d >= a && d <= b;
  const certified = (m, d) => daySec(m, d) >= ENG.min && !!(m.memo || {})[d];
  // 공부 내용을 적을 날짜. 자정을 넘겨 멈췄으면 시작한 날에 적음 (집계가 끝난 주는 제외)
  function memoDay(m) {
    if (m.run) return ymdOf(new Date(m.run));
    const t = todayStr(), y = ymdOf(new Date(Date.now() - 86400000)), i = ENG.weeks.findIndex(([a, b]) => between(y, a, b));
    return !daySec(m, t) && (m.log || {})[y] && !(m.memo || {})[y] && !(i >= 0 && Date.now() >= cutoff(i)) ? y : t;
  }
  function engStats(m) {
    const t = todayStr(), w = ENG.weeks.findIndex(([a, b]) => between(t, a, b));
    const days = new Set(Object.keys(m.log || {})); if (m.run) days.add(ymdOf(new Date(m.run)));
    let week = 0, total = 0, count = 0;
    for (const d of days) {
      if (!between(d, ENG.from, ENG.to)) continue;
      const s = daySec(m, d); total += s;
      if (certified(m, d)) { count++; if (w >= 0 && between(d, ...ENG.weeks[w])) week++; }
    }
    return { done: certified(m, t), today: daySec(m, t), week, weekNo: w + 1, total, count };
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
    const m = myEng(); if (E.ready && m && m.run && !running(m)) { engStop(); toast('타이머가 자동으로 멈췄어요'); }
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

  function engHome() {
    const head = '<div class="sech"><h2>영어 챌린지</h2></div>';
    if (E.code.length === 16) {
      const ids = engList(), col = engColors();
      return `${head}<div class="swipe"><button class="swdel" data-act="engDel">나가기</button><button class="card roomrow" data-act="engEnter">
        <span class="pair">${ids.map(u => avatarOf({ nick: E.members[u].nick || '친구', avatar: E.members[u].avatar }, col[u], 28)).join('')}</span>
        <span class="mid"><div class="t">${ENG.name}</div><div class="s num">1/4 ~ 1/31 · ${ids.length || 1}/${ENG.size}명</div></span><span class="chev" aria-hidden="true">›</span></button></div>`;
    }
    return `${head}${E.joining ? `<section class="card"><div class="field"><label for="eCode">초대 코드</label><input class="in codein" id="eCode" maxlength="19" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></div>
        <div class="btns" style="margin-top:12px"><button class="btn line" data-act="engJoinClose">취소</button><button class="btn" data-act="engJoin">입장</button></div></section>`
      : `<div class="btns">${canMake() ? '<button class="btn" data-act="engNew">챌린지 방 만들기</button>' : ''}<button class="btn ghost" data-act="engJoinOpen">코드로 입장</button></div>`}`;
  }
  function roomsView() {
    return location.hash === '#tour' ? financeView() : financeView() + engHome();
  }
  // 들어온 순서대로 고른 색을 확정. 아직 안 골랐거나 겹치면 남는 색을 씀
  function engColors() {
    const order = Object.keys(E.members).sort((a, b) => (E.members[a].joined || 0) - (E.members[b].joined || 0) || (a < b ? -1 : 1)), out = {};
    for (const u of order) { const c = okColor(E.members[u].c); if (c && !Object.values(out).includes(c)) out[u] = c; }
    for (const u of order) if (!out[u]) { const used = Object.values(out), c = okColor(E.members[u].color);
      out[u] = c && !used.includes(c) ? c : PALETTE.find(x => !used.includes(x)) || PALETTE[0]; }
    return out;
  }
  const hmm = s => `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}`;
  const weekText = s => s.weekNo ? `${s.week}/${ENG.perWeek}` : todayStr() < ENG.from ? '1/4 시작' : `${s.count}일`;
  const person = (x, c, px) => avatarOf({ nick: x.nick || '친구', avatar: x.avatar }, c, px);
  // 화면에는 토익스피킹을 '토스'로 줄여 표기 (저장 값은 그대로)
  const examName = v => v === '토익스피킹' ? '토스' : v;
  const examParts = x => [
    x.exam ? `<span class="xp"><i class="etag">${esc(examName(x.exam))}</i>${esc(x.goal)}</span>` : '',
    x.day ? `<span class="xp num"><i class="etag">일정</i>${+x.day.slice(5, 7)}/${+x.day.slice(8)} (${'일월화수목금토'[new Date(x.day + 'T00:00:00').getDay()]})</span>` : ''].filter(Boolean);
  const examLine = x => `<span class="xline">${examParts(x).join('<span class="xsep">|</span>')}</span>`;
  function engPanel(ids, col) {
    const x = E.members[S.me], s = engStats(x);
    const others = ids.filter(u => u !== S.me).map(u => { const o = E.members[u], v = engStats(o);
      return `<div class="emate">${person(o, col[u], 24)}<span class="nm">${esc(o.nick || '친구')}${running(o) ? '<i class="live" style="background:' + col[u] + '" aria-label="공부 중"></i>' : ''}</span>
        <span class="tm num ${v.done ? 'ok' : ''}">${v.done ? '✓ ' : ''}${hmm(v.today)}</span><span class="wk num">${weekText(v)}</span>${o.exam || o.day ? examLine(o) : ''}</div>`; }).join('');
    return `<section class="card egp ${others ? '' : 'solo'}"><button class="eme" data-act="engEdit">${person(x, col[S.me], 44)}
        <span class="nm">${esc(x.nick || '나')}</span>
        ${examLine(x)}
        <b class="num ${s.done ? 'ok' : ''}">${s.done ? '✓ ' : ''}${hm(s.today)}</b>
        <span class="bar"><i style="width:${Math.min(100, s.week / ENG.perWeek * 100)}%;background:${col[S.me]}"></i></span>
        <span class="wk num">${weekText(s)}</span></button>
      ${others ? `<div class="emates">${others}</div>` : ''}</section>`;
  }
  function engCal(ids, col) {
    const today = todayStr(), ym = ENG.from.slice(0, 7), N = nweeks(ym), off = (new Date(ym + '-01T00:00:00').getDay() + 6) % 7;
    let rows = '';
    for (let w = 1; w <= N; w++) {
      const [a, b] = wRange(ym, w); let cells = '', len = 0;
      if (w === 1) for (let i = 0; i < off; i++) { cells += '<div class="day blank"></div>'; len++; }
      for (let d = a; d <= b; d++) {
        const ds = `${ym}-${pad(d)}`, done = ids.filter(u => certified(E.members[u], ds));
        const dots = done.map(u => `<i style="background:${col[u]}"></i>`).join('');
        cells += `<button class="day ${ds === today ? 'today' : ''} ${between(ds, ENG.from, ENG.to) ? '' : 'out'}" data-act="engDay" data-date="${ds}" aria-label="1월 ${d}일 인증 ${done.length}명"><span class="dn">${d}</span><span class="dots">${dots}</span></button>`; len++;
      }
      for (; len < 7; len++) cells += '<div class="day blank"></div>';
      rows += `<div class="cal">${cells}</div>`;
    }
    return `<div class="emon num">${+ym.slice(0, 4)}년 ${+ym.slice(5)}월</div>
      <section class="card calcard ecal"><div class="dow">${DOWM.map(d => `<span>${d}</span>`).join('')}</div>${rows}</section>`;
  }
  // 납부 표시는 누른 사람의 문서에 저장하고, 가장 나중에 누른 값을 씀
  const payMark = k => Object.values(E.members).reduce((best, m) => { const x = (m.marks || {})[k]; return x && x.t > best.t ? x : best; }, { v: false, t: 0 });
  // 한 주의 벌금 내용. 집계 전이면 집계 시각을 보여줌
  function fineBlock(i, ids, col) {
    const [a, b] = ENG.weeks[i], md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`, at = new Date(cutoff(i));
    let sum = '', body = `<div class="efr wait">${at.getMonth() + 1}/${at.getDate()} 0시 5분 집계</div>`;
    if (Date.now() >= cutoff(i)) {
      const late = ids.filter(u => ymdOf(new Date(E.members[u].joined || 0)) <= b).map(u => {
        const days = Object.keys(E.members[u].log || {}).concat(E.members[u].run ? [ymdOf(new Date(E.members[u].run))] : []);
        return { u, n: [...new Set(days)].filter(d => between(d, a, b) && certified(E.members[u], d)).length };
      }).filter(x => x.n < ENG.perWeek);
      const paid = u => payMark(`${i}:${u}`).v;
      const state = u => `<button class="pay" data-act="engPaid" data-k="${i}:${u}" aria-pressed="${paid(u)}">${paid(u) ? '✓ 납부' : '미납'}</button>`;
      if (late.length) sum = `<b class="sum num">모인 벌금 ${won(late.filter(x => paid(x.u)).length * ENG.fine)}</b>`;
      body = late.length ? late.map(x => `<div class="efr"><i style="background:${col[x.u]}"></i><span class="nm">${esc(E.members[x.u].nick || '친구')}</span><span class="num n">${x.n}/${ENG.perWeek}</span><b class="num">${won(ENG.fine)}</b>${state(x.u)}</div>`).join('') : '<div class="efr">벌금 없음</div>';
    }
    return `<div class="efine"><div class="eft"><b>${i + 1}주차</b><span class="num">${md(a)} ~ ${md(b)}</span>${sum}</div>${body}</div>`;
  }
  function engDay(ds) {
    const ids = engList(), col = engColors();
    const rows = ids.map(u => { const x = E.members[u], v = daySec(x, ds), memo = (x.memo || {})[ds] || '';
      if (!v && !memo) return '';
      return `<div class="erow">${avatarOf({ nick: x.nick || '친구', avatar: x.avatar }, col[u], 36)}
        <div class="mid"><div class="t">${esc(x.nick || '친구')}</div>${memo ? `<div class="em">${esc(memo)}</div>` : ''}</div>
        <div class="rt num"><b class="${certified(x, ds) ? 'ok' : ''}">${certified(x, ds) ? '✓ ' : ''}${hm(v)}</b></div></div>`; }).join('');
    S.dlg = () => {};
    $('#dlg').innerHTML = `<div class="scrim enter" data-act="dlgNo"><div class="sheet fsheet" role="dialog" aria-modal="true" aria-label="${dateLabel(ds)}">
      <div class="fhead"><h2>${dateLabel(ds)}</h2><button data-act="fclose" aria-label="닫기">×</button></div>
      ${rows || '<div class="empty" style="padding:18px">이 날은 기록이 없어요</div>'}</div></div>`;
  }
  function engTabs() {
    $('#tabbar').hidden = false;
    $('#tabs').innerHTML = TABS.map(([k, l]) =>
      `<button data-act="engTab" data-tab="${k}" ${E.tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${l}</button>`).join('');
  }
  const examFields = (m, exam) => `<div class="flab">시험</div>
        <div class="fopts">${EXAMS.map(x => `<button data-act="engExam" data-v="${x}" aria-pressed="${exam === x}">${examName(x)}</button>`).join('')}</div>
        <div class="flab">목표 점수</div>
        <input class="in" id="eGoal" maxlength="10" autocomplete="off" aria-label="목표 점수" placeholder="${exam === '오픽' ? 'IH' : '140'}" value="${esc(E.tmpGoal != null ? E.tmpGoal : m.goal || '')}">
        <div class="flab">시험 날짜</div>
        <input class="in" type="date" id="eDate" aria-label="시험 날짜" value="${esc(E.tmpDay != null ? E.tmpDay : m.day || '')}">`;
  const colorField = (pick, taken) => `<div class="swatches ecolor" role="group" aria-label="색상">${PALETTE.map(c => `<button class="sw" style="background:${c}" data-act="engColor" data-v="${c}" aria-pressed="${pick === c}" aria-label="색상 ${c}" ${taken.includes(c) ? 'disabled' : ''}></button>`).join('')}</div>`;
  function engMe(m, ids, col) {
    const taken = ids.filter(u => u !== S.me && E.members[u].c).map(u => col[u]), P = S.mine.profile;
    if (S.editProf) { const pick = E.tmpColor || (taken.includes(m.c) ? '' : m.c);
      return `<section class="card">
        <button class="avbtn" data-act="pickAv" aria-label="사진 바꾸기">${avatarOf({ nick: P.nick, avatar: S.tmpAv || P.avatar }, pick || col[S.me], 96)}<span class="avedit">변경</span></button>
        <div class="stack" style="margin-top:12px">
          <div class="field"><label for="sNick">이름</label><input class="in" id="sNick" maxlength="12" value="${esc(S.tmpNick != null ? S.tmpNick : (P.nick || ''))}"></div>
          <div class="field"><span class="lab">내 색상</span>${colorField(pick, taken)}</div>
          <div class="field">${examFields(m, E.tmpExam || m.exam)}</div>
          <div style="display:flex;gap:8px"><button class="btn line" style="flex:1" data-act="engCancel">취소</button><button class="btn" style="flex:1" data-act="engProfSave">저장</button></div></div></section>`; }
    const row = (act, label) => `<button class="myrow" data-act="${act}"><span>${label}</span>${svgI('<path d="M9 5l7 7-7 7"/>', 18)}</button>`;
    return `<div class="myhead"><div class="myav">${person(m, col[S.me], 96)}</div>
        <button class="myname" data-act="engEdit">${esc(P.nick || '')}${svgI('<path d="M9 5l7 7-7 7"/>', 16)}</button>
        <div class="note">${examLine(m)}</div></div>
      <section class="card" style="text-align:center"><div class="flab" style="margin-top:0">초대 코드 · ${ids.length}/${ENG.size}명</div>
        <div class="codebox">${fmtCode(E.code)}</div><button class="btn ghost wide" data-act="engCopy">코드 복사</button></section>
      <div class="mylist"><label class="myrow myday"><span>시험 날짜</span><input type="date" id="eDateMe" value="${esc(m.day || '')}"></label>${WEB.hasGoogle() ? '' : row('myCode', '내 코드 확인하기') + row('linkGoogle', 'Google 계정 연결')}${row('engDel', '이 방 나가기')}</div>`;
  }
  function engStat(ids, col) {
    const md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`;
    const data = {};
    for (const u of ids) { const x = E.members[u];
      data[u] = ENG.weeks.map(([a, b]) => { const days = new Set(Object.keys(x.log || {})); if (x.run) days.add(ymdOf(new Date(x.run)));
        const list = [...days].filter(d => between(d, a, b));
        return { sec: list.reduce((t, d) => t + daySec(x, d), 0), n: list.filter(d => certified(x, d)).length }; }); }
    const max = Math.max(1, ...ids.flatMap(u => data[u].map(w => w.sec)));
    const name = u => esc(E.members[u].nick || '친구');
    const line = (label, u, w) => `<div class="es"><span class="nm">${label}</span><div class="bar"><i style="width:${w.sec / max * 100}%;background:${col[u]}"></i></div>
      <span class="v num">${w.sec ? hmm(w.sec) : '-'}</span><span class="c num ${w.n >= ENG.perWeek ? 'ok' : ''}">${w.n}/${ENG.perWeek}</span></div>`;
    const seg = `<div class="seg" style="margin-bottom:12px">${[['week', '주차별'], ['member', '멤버별'], ['fine', '벌금 현황']].map(([v, l]) => `<button data-act="engStatMode" data-v="${v}" aria-pressed="${E.stat === v}">${l}</button>`).join('')}</div>`;
    const cards = E.stat === 'fine' ? '' : E.stat === 'week'
      ? ENG.weeks.map(([a, b], i) => `<div class="cat"><div class="n"><span>${i + 1}주차</span><small class="num">${md(a)} ~ ${md(b)}</small></div>${ids.map(u => line(name(u), u, data[u][i])).join('')}</div>`).join('')
      : ids.map(u => `<div class="cat"><div class="n">${person(E.members[u], col[u], 28)}<span>${name(u)}</span><small class="num">총 ${hm(data[u].reduce((t, w) => t + w.sec, 0))}</small></div>${data[u].map((w, i) => line(`${i + 1}주차`, u, w)).join('')}</div>`).join('');
    const fines = E.stat === 'fine' ? ENG.weeks.map((w, i) => fineBlock(i, ids, col)).join('') : '';
    return `${seg}<section class="card ${fines ? 'efines' : ''}" style="padding-block:6px">${fines || cards}</section>`;
  }
  function engView() {
    const m = myEng();
    if (!E.ready || !m) return '<div class="empty">불러오는 중</div>';
    const t = todayStr(), ids = engList(), col = engColors(), editing = !m.exam || !m.c;
    if (E.tab === 'me') return engMe(m, ids, col);
    if (E.tab === 'stat') return engStat(ids, col);
    const exam = E.tmpExam || m.exam, taken = ids.filter(u => u !== S.me && E.members[u].c).map(u => col[u]);
    const pick = E.tmpColor || (taken.includes(m.c) ? '' : m.c);
    const md = memoDay(m);
    const goal = editing ? `<section class="card egoal">
        ${examFields(m, exam)}
        <div class="flab">내 색상</div>
        ${colorField(pick, taken)}
        <button class="btn wide" data-act="engGoal" style="margin-top:12px">저장</button></section>` : '';
    return `<div class="ehead"><h2>${ENG.name}</h2><span class="num">1/4 ~ 1/31 · ${dday()}</span></div>
      ${goal}
      ${engPanel(ids, col)}
      <section class="card etimer ${m.run ? 'on' : ''}">
        <div class="etop"><div><div class="lab">오늘 공부 시간</div><div class="num" id="engClock">${clock(daySec(m, t))}</div></div>
          <button class="btn" data-act="${m.run ? 'engStop' : 'engStart'}">${m.run ? '일시정지' : daySec(m, t) ? '다시 시작' : '공부 시작'}</button></div>
        <div class="ememo"><input class="in" id="eMemo" maxlength="60" autocomplete="off" aria-label="오늘 내가 한 공부" placeholder="${md === t || m.run ? '오늘' : '어제'} 내가 한 공부" value="${esc(E.draft != null ? E.draft : (m.memo || {})[md] || '')}"><button class="btn ghost" data-act="engMemo">저장</button></div>
        <div class="note">1시간 이상 + 공부한 내용을 적으면 인증</div></section>
      ${engCal(ids, col)}`;
  }

  /* ---------- 방 만들기 · 입장 · 나가기 ---------- */
  async function engNew() {
    if (E.code || !canMake()) return;
    await updProfile({ eng: genCode() }); engWatch(); S.engOpen = true; window.scrollTo(0, 0); schedule();
  }
  // 코드로 들어갈 수 있는 방인지 확인
  async function engCheck(code) {
    if (code.length !== 16) { toast('코드 16자리를 확인해주세요'); return false; }
    try {
      const r = await roomOf(code); let others = 0, mine = false;
      for (const x of (await roomDocs(r.rid).get()).docs.map(d => d.data())) {
        if (x.id !== 'eng' || !(await dec(r.key, x))) continue;
        if (x.uid === S.me) mine = true; else others++;
      }
      if (!others && !mine) { toast('이 코드의 챌린지를 찾지 못했어요'); return false; }
      if (!mine && others >= ENG.size) { toast(`이미 ${ENG.size}명이 모두 들어온 방이에요`); return false; }
      return true;
    } catch (e) { toast('인터넷 연결을 확인해주세요'); return false; }
  }
  async function engJoin() {
    const el = $('#eCode'), code = normCode(el && el.value);
    if (E.busy) return; E.busy = true;
    if (await engCheck(code)) { E.joining = false; await updProfile({ eng: code }); engWatch(); S.engOpen = true; window.scrollTo(0, 0); }
    E.busy = false; schedule();
  }

  /* ---------- 가입: 챌린지 선택 ---------- */
  function wiz2() {
    if (S.wiz.pick === 'money') return wizGoal();
    if (S.wiz.pick === 'eng') return `<section class="card wiz"><h2 style="margin-bottom:18px">영어 챌린지</h2>
      <div class="field"><label for="eCode">초대 코드</label><input class="in codein" id="eCode" maxlength="19" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></div>
      <div class="btns" style="margin-top:12px"><button class="btn line" data-act="wizBack">이전</button><button class="btn" data-act="wizEngJoin">입장</button></div>
      ${canMake() ? '<button class="linkbtn wiznew" data-act="wizEngNew">챌린지 방 만들기</button>' : ''}</section>`;
    return `<section class="card wiz"><h2 style="margin-bottom:18px">챌린지 선택</h2>
      <div class="picks"><button data-act="wizPick" data-v="money">금융</button><button data-act="wizPick" data-v="eng">영어</button></div>
      <div class="btns" style="margin-top:16px"><button class="btn line" data-act="wizBack">이전</button></div></section>`;
  }
  async function wizEng(make) {
    if (location.hash === '#tour') { toast('체험 모드에서는 입장할 수 없어요'); return; }
    const el = $('#eCode'), code = make ? genCode() : normCode(el && el.value);
    if (E.busy || (make && !canMake())) return; E.busy = true;
    if (make || await engCheck(code)) {
      if (document.activeElement) document.activeElement.blur();
      const W = S.wiz, prof = { nick: (W.nick || '').trim() || S.myName || '나', color: W.color || PALETTE[0], pays: [], favs: [], rooms: [], pacts: {}, createdAt: Date.now(), eng: code };
      if (W.avatar) prof.avatar = W.avatar;
      S.engOpen = true; E.tab = 'cal'; window.scrollTo(0, 0);
      try { await S.db.doc(`data/users/${S.me}/profile`).set(prof); } catch (e) { S.engOpen = false; wfail(e); }
    }
    E.busy = false; schedule();
  }

  function engDel() {
    askTyped('챌린지에서 나갈까요? 내 공부 기록도 지워져요', '삭제할게요', '나가기', async () => {
      const room = E.room; S.engOpen = false; E.tab = 'cal';
      await updProfile({ eng: '' }); engWatch();
      if (room) roomDocs(room.rid).doc(`${S.me}~eng`).delete().catch(wfail);
    });
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act]'); if (!t) return;
    switch (t.dataset.act) {
      case 'rooms': S.engOpen = false; E.tab = 'cal'; S.editProf = false; E.tmpExam = E.tmpColor = E.tmpGoal = E.tmpDay = null; break;
      case 'engEnter': if (Date.now() - swipedAt < 400) break; if (t.classList.contains('open')) { t.classList.remove('open'); break; } S.engOpen = true; E.tab = 'cal'; S.editProf = false; window.scrollTo(0, 0); schedule(); break;
      case 'engNew': engNew(); break;
      case 'engJoinOpen': E.joining = true; schedule(); setTimeout(() => { const i = $('#eCode'); i && i.focus(); }, 80); break;
      case 'engJoinClose': E.joining = false; schedule(); break;
      case 'engJoin': engJoin(); break;
      case 'wizPick': S.wiz.pick = t.dataset.v; window.scrollTo(0, 0); schedule(); break;
      case 'wizEngJoin': wizEng(false); break;
      case 'wizEngNew': wizEng(true); break;
      case 'engDel': engDel(); break;
      case 'engDay': engDay(t.dataset.date); break;
      case 'engStart': engStart(); break;
      case 'engStop': engStop(); break;
      case 'engColor': E.tmpColor = t.dataset.v;
        document.querySelectorAll('.ecolor .sw').forEach(b => b.setAttribute('aria-pressed', String(b === t))); break;
      case 'engExam': { const i = $('#eGoal'), v = i ? i.value : ''; E.tmpExam = t.dataset.v;
        document.querySelectorAll('[data-act="engExam"]').forEach(b => b.setAttribute('aria-pressed', String(b === t)));
        if (i) { i.placeholder = t.dataset.v === '오픽' ? 'IH' : '140'; i.value = v; } break; }
      case 'engMemo': { const i = $('#eMemo'), m = myEng(); if (!i || !m) break;
        const text = i.value.trim(); E.draft = null; i.blur(); engSave({ memo: { ...(m.memo || {}), [memoDay(m)]: text } }); toast('저장했어요'); break; }
      case 'engEdit': E.tab = 'me'; S.editProf = true; S.tmpNick = S.tmpAv = E.tmpExam = E.tmpColor = E.tmpGoal = E.tmpDay = null; window.scrollTo(0, 0); schedule(); break;
      case 'engCancel': S.editProf = false; S.tmpNick = S.tmpAv = E.tmpExam = E.tmpColor = E.tmpGoal = E.tmpDay = null; schedule(); break;
      case 'engTab': E.tab = t.dataset.tab; S.editProf = false; E.tmpExam = E.tmpColor = E.tmpGoal = E.tmpDay = null; window.scrollTo(0, 0); schedule(); break;
      case 'engStatMode': E.stat = t.dataset.v; schedule(); break;
      case 'engPaid': { const m = myEng(); if (!m) break; const k = t.dataset.k, cur = payMark(k);
        engSave({ marks: { ...(m.marks || {}), [k]: { v: !cur.v, t: Math.max(Date.now(), cur.t + 1) } } }); break; }
      case 'engProfSave': { const m = myEng(), day = $('#eDate').value, nick = ($('#sNick').value || '').trim(), goal = ($('#eGoal').value || '').trim(), exam = E.tmpExam || m.exam,
          sw = document.querySelector('.ecolor [aria-pressed="true"]:not(:disabled)'), c = sw ? sw.dataset.v : '';
        if (!nick) { toast('이름을 입력해주세요'); break; } if (!exam) { toast('시험을 골라주세요'); break; } if (!goal) { toast('목표 점수를 입력해주세요'); break; } if (!c) { toast('색상을 골라주세요'); break; }
        const patch = { nick }; if (S.tmpAv) patch.avatar = S.tmpAv;
        S.editProf = false; S.tmpNick = S.tmpAv = E.tmpExam = E.tmpColor = E.tmpGoal = E.tmpDay = null; t.blur();
        updProfile(patch); engSave({ exam, goal, c, day }); toast('저장했어요'); break; }
      case 'engGoal': { const m = myEng(), day = $('#eDate').value, exam = E.tmpExam || (m && m.exam), goal = ($('#eGoal').value || '').trim(), sw = document.querySelector('.ecolor [aria-pressed="true"]:not(:disabled)'), c = sw ? sw.dataset.v : '';
        if (!exam) { toast('시험을 골라주세요'); break; } if (!goal) { toast('목표 점수를 입력해주세요'); break; }
        if (!c) { toast('색상을 골라주세요'); break; }
        E.tmpExam = E.tmpColor = E.tmpGoal = E.tmpDay = null; t.blur(); engSave({ exam, goal, c, day }); break; }
      case 'engCopy': navigator.clipboard.writeText(fmtCode(E.code)).then(() => toast('초대 코드를 복사했어요'), () => toast('코드를 길게 눌러 복사해주세요')); break;
    }
  });
  document.addEventListener('input', e => { if (e.target.id === 'eCode') e.target.value = fmtCode(e.target.value).slice(0, 19);
    if (e.target.id === 'eMemo') E.draft = e.target.value;
    if (e.target.id === 'eGoal') E.tmpGoal = e.target.value;
    if (e.target.id === 'eDate') E.tmpDay = e.target.value; });
  // 내 정보의 시험 날짜는 고르는 즉시 저장 (연도를 직접 치는 중인 값은 건너뜀)
  document.addEventListener('change', e => { const v = e.target.value;
    if (e.target.id !== 'eDateMe' || (v && v < '2026-01-01') || !myEng() || v === (myEng().day || '')) return;
    engSave({ day: v }); toast('저장했어요'); });

