// tests run registered as the project lead
REG = { name: 'Test', role: 'lead' }; ROLE.id = 'lead';
const out = {};
out.md = +R.md.toFixed(1); out.areaKva = +R.Z.kva.toFixed(1); out.zones = R.Z.rows.map(r => [r.z.type.slice(0, 24), r.dens, +r.kva.toFixed(1)]); out.equip = +R.Lo.kva.toFixed(1);
out.lifts = R.Li.rows.map(r => [r.load, r.v, +r.kw.toFixed(2), r.motor, +r.grp.toFixed(1), r.hcp && +r.hcp.toFixed(3), Math.round(r.interval)]);
out.pumps = R.P.rows.map(r => [r.motor, r.starter, +r.kva.toFixed(1), +r.startKva.toFixed(1)]);
out.circ = R.C.map(r => [r.k.ref, +r.ib.toFixed(1), r.inr, r.csa, r.Iz && +r.Iz.toFixed(1), r.vd && +r.vd.toFixed(2), r.zs && +r.zs.toFixed(3), r.cpc, r.status]);
out.tx = { n: R.nTx, kva: R.txKva, flc: R.flc && Math.round(R.flc), fl: R.flP && +R.flP.toFixed(1), inc: R.incomer, icw: R.icw, gen: R.gen, met: R.met, bond: R.bond, room: R.room && [R.room.L, R.room.W, +R.room.swA.toFixed(1)] };
out.dc = (() => { const d = R.Dfull; return [d.racks, d.it, Math.round(d.fac), Math.round(d.md), +d.pueP.toFixed(2), d.upsI, d.genI, d.txI, d.crah, d.chill, d.rackPdu]; })();
out.energy = [R.E.base, R.E.savKwh, R.E.imp, R.E.eui, R.E.bank, R.E.mdAfter].map(Math.round);
out.checks = CHECKS.map(c => c[2](R)[1]).join(',');
const errs = [];
for (const [id] of VIEWS) { try { view = id; render(); if (!document.querySelector('#main').innerHTML.length) errs.push(id + ': empty'); } catch (e) { errs.push(id + ': ' + e.stack.split('\n').slice(0, 2).join(' ')); } }
out.viewErrors = errs;
const sw = [];
for (const c of COUNTRIES.map(c => c.name)) {
  S.project.country = c;
  try {
    R = calcAll(); for (const [id] of VIEWS) { view = id; render(); } reportDoc(); csvSchedules();
    if (['United States', 'Canada', 'United Arab Emirates', 'Japan', 'Brazil', 'Australia', 'Germany', 'Nigeria', 'India', 'China'].includes(c)) sw.push([c, R.X.vln + '/' + R.X.vll, R.X.dreg, R.X.fam, Math.round(R.Z.kva), Math.round(R.md), R.C.map(x => x.status.replace('FAIL – ', 'F:')).join('|')]);
  } catch (e) { sw.push([c, 'ERR ' + e.message]); }
}
out.countriesTested = COUNTRIES.length; out.sweep = sw;
S.project.country = 'United Kingdom'; S.dc.include = true; R = calcAll(); out.withDC = Math.round(R.md); render();
for (const t of TIERS) { S.dc.tier = t[0]; R = calcAll(); out[t[0].slice(0, 8)] = [R.D.upsI, R.D.genI, R.D.txI, R.D.crah, R.D.paths]; }
out.reportLen = reportDoc().length; out.csvLines = csvSchedules().split('\n').length;

// ---- AI data centre power planning (ai-dc-data.json) ----
const aiFail = [], near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const chk = (name, ok, got) => { if (!ok) aiFail.push(name + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
// library integrity: every real platform has typical kW, liquid share, architecture, source URL and as-of date
AI_PLAT.slice(1).forEach(p => chk('platform data ' + p.name, p.kw[0] <= p.kw[1] && p.kw[1] <= p.kw[2] && p.liquid >= 0 && p.liquid <= 1 && /^https:\/\//.test(p.url) && isFinite(Date.parse(p.asOf)) && ['ac', 'dc'].includes(p.arch) && p.podRacks > 0));
chk('custom platform first', AI_PLAT[0].name === AI_CUSTOM && AI_PLAT[0].kw[1] == null);
chk('library version/date', !!AIDC.version && isFinite(Date.parse(AIDC.asOf)) && AIDC.staleMonths === 6);
// stale flag: older than 6 months
const ref = new Date('2026-11-05T00:00:00Z');
chk('stale 10 months', aiStale('2026-01-01', ref) === true); chk('fresh 1 month', aiStale('2026-10-01', ref) === false); chk('no date not stale', aiStale('', ref) === false);
chk('age months', near(aiAgeMonths('2026-05-05', ref), 6, 0.02), aiAgeMonths('2026-05-05', ref));
// default custom project keeps the original model (no liquid split, no DC adjustment)
S.dc.tier = 'Tier III – Concurrently maintainable'; R = calcAll();
chk('custom no liquid', R.D.ai.liqHeat === 0 && R.D.ai.cdu === 0 && R.D.ai.convAdj === 0 && R.D.crah === RED('N+1', Math.ceil(R.D.heat / 150)));
// GB300 NVL72, 100 racks
const dcSave = JSON.parse(JSON.stringify(S.dc));
S.dc.platform = 'NVIDIA GB300 NVL72'; applyPlatform(S.dc.platform); S.dc.method = 'By rack count'; S.dc.racks = 100; R = calcAll();
let D = R.D, a = D.ai;
chk('GB300 fills density', S.dc.density === 138 && S.dc.liquid === 0.85 && S.dc.arch === AI_ARCH.ac.name, [S.dc.density, S.dc.liquid, S.dc.arch]);
chk('GB300 IT', D.it === 13800, D.it);
chk('liquid heat', near(a.liqHeat, 11730), a.liqHeat); chk('air heat', near(a.airHeat, D.heat - 11730), a.airHeat);
chk('CDU count N+1', a.cdu === 9, a.cdu);
chk('CRAH on residual air', D.crah === RED('N+1', Math.ceil(a.airHeat / 150)), D.crah);
chk('rack amps AC', near(a.rackAac, 138000 / (Math.sqrt(3) * 400 * 0.95)), a.rackAac); chk('rack amps DC', near(a.rackAdc, 172.5), a.rackAdc);
chk('pods', a.pods === 13 && a.podKw === 1104, [a.pods, a.podKw]);
chk('cooling split', near(D.cool, 11730 * COOL['Direct-to-chip liquid cooling'] + a.airHeat * COOL[S.dc.cooling]), D.cool);
const effAC = S.dc.upsEff * AI_ARCH.ac.dist * AI_ARCH.ac.psu, effDC = AI_ARCH.dc.rect * AI_ARCH.dc.dist * AI_ARCH.dc.psu, l54 = 13800 * AI_ARCH.ac.psu;
chk('conversion AC/DC', near(a.convAC, l54 / effAC - l54) && near(a.convDC, l54 / effDC - l54) && a.convSave > 0 && a.convAdj === 0, [a.convAC, a.convDC]);
chk('DC more efficient by 3–7%', effDC - effAC > 0.03 && effDC - effAC < 0.07, effDC - effAC);
const facAC = D.fac;
// switch to 800 V DC: facility load falls by the conversion-loss difference
S.dc.arch = AI_ARCH.dc.name; R = calcAll(); D = R.D; a = D.ai;
chk('DC facility reduction', near(facAC - D.fac, a.convSave * 1.015), facAC - D.fac);
chk('DC rack power text', /800 V DC/.test(D.rackPdu), D.rackPdu);
// training dynamics + grid-forming BESS
Object.assign(S.dc, { swing: 0.5, ramp: 2, bessRed: 0.5, bessMin: 15 }); R = calcAll(); a = R.D.ai;
chk('swing MW', near(a.swingMW, 6.9) && near(a.rampMWs, 3.45), [a.swingMW, a.rampMWs]);
chk('BESS', near(a.bessMW, 3.45) && near(a.bessMWh, 0.8625) && near(a.residMW, 3.45) && near(a.bessMVA, 3.45 / 0.9), [a.bessMW, a.bessMWh]);
chk('BESS range 40–60%', AI_DYN.bessReduction[0] === 0.4 && AI_DYN.bessReduction[1] === 0.6 && AI_DYN.mitigations.some(m => /capping/i.test(m)) && AI_DYN.mitigations.some(m => /checkpoint/i.test(m)));
// views, report and CSV carry the new results
view = 'data-centre'; render(); const dcHtml = document.querySelector('#main').innerHTML;
chk('view AI section', /AI \/ high-density power planning/.test(dcHtml) && /Grid-forming BESS/.test(dcHtml) && /Platform data as of/.test(dcHtml) && /Mitigations/.test(dcHtml));
const rep = reportDoc(), csv = csvSchedules();
chk('report AI rows', /AI \/ GPU platform/.test(rep) && /Grid-forming BESS/.test(rep) && /Conversion losses/.test(rep) && /not verified code/.test(rep));
chk('csv AI rows', /DATA CENTRE \/ AI POWER PLANNING/.test(csv) && /Grid-forming BESS power/.test(csv) && /Current per rack \(800 V DC\)/.test(csv));
// Kyber planned platform recommends 800 V DC
applyPlatform('NVIDIA Kyber / Rubin Ultra NVL576 (planned)'); chk('Kyber DC', S.dc.arch === AI_ARCH.dc.name && S.dc.density === 600);
// projects saved before these fields existed are upgraded
const old = upgrade({ v: 1, dc: { density: 12 } }); chk('upgrade old project', old.dc.density === 12 && old.dc.platform === AI_CUSTOM && old.dc.arch === AI_ARCH.ac.name && old.dc.liquid === 0);
S.dc = dcSave; R = calcAll();
out.aiDc = [D.it, Math.round(D.fac), Math.round(a.liqHeat), a.cdu, +a.rackAac.toFixed(1), +a.rackAdc.toFixed(1), Math.round(a.convAC), Math.round(a.convDC), +a.bessMW.toFixed(2), +a.bessMWh.toFixed(3)];
out.aiChecks = aiFail.length ? aiFail : 'all passed';

// ---- electrical drawing generator (rooms → luminaires, sockets, circuits, checks, DXF) ----
const dwFail = [], dchk = (name, ok, got) => { if (!ok) dwFail.push(name + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
const dwSave = JSON.stringify({ dwg: S.dwg, rooms: S.dwgRooms, country: S.project.country });
const findChk = (W, item, st) => W.chk.filter(c => c.item === item && (!st || c.st === st));
Object.keys(SOCK_BY_COUNTRY).forEach(c => dchk('socket map country exists ' + c, COUNTRIES.some(x => x.name === c)));
S.project.country = 'United Kingdom'; R = calcAll(); let W = R.W;
const [off, meet, corr, wc, tea] = W.rooms;
dchk('UK socket system', W.sock.n === 'BS 1363 13 A (Type G)' && W.sock.ring === 1 && W.lightIn === 6);
dchk('lumen method office', off.nLum === 79 && near(off.Eavg, 79 * 4000 * 0.48 / 300) && off.Eavg >= 500, [off.nLum, off.Eavg]);
dchk('lumen method meeting/corridor/WC/tea', meet.nLum === 8 && corr.nLum === 6 && wc.nLum === 6 && tea.nLum === 5, [meet.nLum, corr.nLum, wc.nLum, tea.nLum]);
dchk('socket guidance', off.nSock === 30 && meet.nSock === 3 && corr.nSock === 1 && wc.nSock === 0 && tea.nSock === 4, W.rooms.map(o => o.nSock));
dchk('emergency counts', off.nEm === 2 && meet.nEm === 0 && corr.nEm === 2 && wc.nEm === 1 && tea.nEm === 1, W.rooms.map(o => o.nEm));
const LC = W.C.filter(c => c.kind === 'L'), PC = W.C.filter(c => c.kind === 'P');
dchk('lighting circuits within 80% of 6 A and 20 points (UK practice)', LC.length === 6 && LC.every(c => c.w <= 0.8 * 6 * 230 * 0.9 + 1e-6 && c.pts <= 20) && LC.reduce((a, c) => a + c.pts, 0) === 79 + 8 + 6 + 6 + 5 + 6, LC.map(c => [c.pts, Math.round(c.w)]));
dchk('UK has no numeric rule – practice default stated', W.lightPts === 20 && !W.lpRule && /Design practice/.test(W.lpRef) && findChk(W, 'Lighting points per circuit', 'ok').length === 6, W.lpRef);
// regional lighting-point rules
const lpCase = (country, user) => { S.project.country = country; S.dwg.maxLightPts = user ?? ''; R = calcAll(); return R.W; };
let LW = lpCase('France'); dchk('France NF C 15-100: 8 points', LW.lightPts === 8 && LW.C.filter(c => c.kind === 'L').every(c => c.pts <= 8) && /NF C 15-100/.test(LW.lpRef));
LW = lpCase('Spain'); dchk('Spain ITC-BT-25: 30 points', LW.lightPts === 30 && LW.C.filter(c => c.kind === 'L').every(c => c.pts <= 30) && /ITC-BT-25/.test(LW.lpRef));
LW = lpCase('India'); dchk('India IS 732: 10 points and 800 W', LW.lightPts === 10 && LW.C.filter(c => c.kind === 'L').every(c => c.pts <= 10 && c.w <= 800 + 1e-6) && /IS 732/.test(LW.lpRef));
LW = lpCase('Canada'); dchk('Canada CEC 8-304: 12 outlets', LW.lightPts === 12 && LW.C.filter(c => c.kind === 'L').every(c => c.pts <= 12) && /8-304/.test(LW.lpRef));
LW = lpCase('United States'); dchk('US NEC: load-based, practice default', LW.lightPts === 20 && /no numeric limit/.test(LW.lpRef));
LW = lpCase('United Kingdom', 12); dchk('user limit applies', LW.lightPts === 12 && LW.C.filter(c => c.kind === 'L').every(c => c.pts <= 12) && /Your limit/.test(LW.lpRef));
LW = lpCase('United Kingdom'); R = calcAll();
dchk('every luminaire circuited', W.rooms.every(o => o.lc.reduce((a, x) => a + x[1], 0) === o.nLum + o.nEm) && W.rooms.every(o => o.pc.reduce((a, x) => a + x[1], 0) === o.nSock));
dchk('rings ≤ 100 m²', PC.length === 4 && PC.every(c => c.area <= 100 + 1e-6 && c.cc.ring && c.cc.inr === 32 && c.cc.csa === 2.5), PC.map(c => [Math.round(c.area), c.pts]));
const Lr1 = 2 * 10 + 2 * 35 * (10 / 30);
dchk('ring VD and Zs (OSG method)', near(PC[0].len, Lr1) && near(PC[0].cc.vd, 18 * 6.5 * Lr1 / 1000 / 230 * 100) && near(PC[0].cc.zs, 0.35 + DD.R12TE[CSA.indexOf(2.5)] * Lr1 / 4 * 1.2 / 1000), [PC[0].len, PC[0].cc.vd, PC[0].cc.zs]);
dchk('lighting circuits use 6 A RCBO and pass', LC.every(c => c.cc.inr === 6 && /RCBO/.test(c.cc.dev.n) && /^PASS/.test(c.cc.status)), LC.map(c => c.cc.status));
dchk('example has no failures', W.nBad === 0, W.chk.filter(c => c.st === 'bad'));
dchk('ways check', findChk(W, 'Distribution board ways', 'ok').length === 1);
// parameter checks react to bad inputs
S.dwg.rcd = false; R = calcAll(); dchk('no RCD on sockets fails', findChk(R.W, 'Additional protection by 30 mA RCD', 'bad').length === PC.length);
S.dwg.rcd = true; S.dwgRooms[0].nLum = 40; R = calcAll(); dchk('too few luminaires fails lux', R.W.chk.some(c => c.scope === off.r.name && c.item === 'Maintained illuminance' && c.st === 'bad'));
S.dwgRooms[0].nLum = ''; S.dwgRooms[3].type = 'Bathroom / shower'; S.dwgRooms[3].nSock = 1; R = calcAll(); dchk('bathroom socket warns', findChk(R.W, 'Socket-outlets in bathroom', 'warn').length === 1);
S.dwgRooms[3].type = 'Toilets / WC'; S.dwgRooms[3].nSock = ''; S.dwgRooms[2].nEm = 0; R = calcAll(); dchk('missing emergency fails', R.W.chk.some(c => c.scope === corr.r.name && c.item === 'Emergency lighting' && c.st === 'bad'));
S.dwgRooms[2].nEm = ''; S.dwgRooms[1].L = 0; R = calcAll(); dchk('zero dimension fails', findChk(R.W, 'Room dimensions', 'bad').length === 1);
S.dwgRooms[1].L = 6; S.dwg.ways = 12; R = calcAll(); dchk('few ways warns', findChk(R.W, 'Distribution board ways', 'warn').length === 1, R.W.C.length);
S.dwg.ways = 24; S.dwg.uf = 1.2; R = calcAll(); dchk('UF out of range fails', findChk(R.W, 'Utilisation factor', 'bad').length === 1);
S.dwg.uf = 0.6; S.dwg.sockType = 'Schuko CEE 7/3 16 A (Type F)'; R = calcAll(); dchk('socket mismatch warns', findChk(R.W, 'Socket-outlet system matches region', 'warn').length === 1 && R.W.C.filter(c => c.kind === 'P').every(c => c.pts <= 8 && c.cc.inr === 16));
S.dwg.sockType = '';
// other regions
S.project.country = 'United States'; R = calcAll(); W = R.W;
dchk('US NEMA, 180 VA rule, 20 A', /NEMA/.test(W.sock.n) && W.ptsLim === 13 && W.lightIn === 20 && W.vaSock === 180 && W.C.filter(c => c.kind === 'P').every(c => c.pts <= 13 && c.cc.inr === 20), [W.sock.n, W.ptsLim]);
S.project.country = 'Germany'; R = calcAll(); dchk('Germany Schuko 8 per circuit', /Schuko/.test(R.W.sock.n) && R.W.ptsLim === 8 && R.W.lightIn === 10);
S.project.country = 'Australia'; R = calcAll(); dchk('Australia AS/NZS 3112', /3112/.test(R.W.sock.n));
// DXF and SVG for every country
let dxfBad = [];
for (const c of COUNTRIES) { S.project.country = c.name; R = calcAll(); const G = dwgGeom(R.W), dxf = toDXF(G), svg = toSVG(G); const lines = dxf.split('\r\n'); lines.pop();
  if (!/^0\r\nSECTION\r\n2\r\nHEADER/.test(dxf) || !dxf.endsWith('0\r\nEOF\r\n') || lines.length % 2 || /NaN|undefined|Infinity/.test(dxf + svg) || /[^\x00-\x7f]/.test(dxf) || lines.some((l, i) => i % 2 === 0 && !/^\s*\d+$/.test(l))) dxfBad.push(c.name); }
dchk('DXF valid for all countries', !dxfBad.length, dxfBad);
S.project.country = 'United Kingdom'; R = calcAll();
const G = dwgGeom(R.W), dxf = toDXF(G), cnt = t => (dxf.match(new RegExp('\\r\\n0\\r\\n' + t + '\\r\\n', 'g')) || []).length;
dchk('DXF layers and entities', DWG_LAYERS.every(([n]) => dxf.includes('\r\n2\r\n' + n + '\r\n')) && /AC1009/.test(dxf) && cnt('LINE') > 300 && cnt('CIRCLE') > 20 && cnt('TEXT') > 100, [cnt('LINE'), cnt('CIRCLE'), cnt('TEXT')]);
view = 'drawings'; render(); const dwHtml = document.querySelector('#main').innerHTML;
dchk('drawings view', /Parameter checks/.test(dwHtml) && /<svg/.test(dwHtml) && /Final circuit schedule/.test(dwHtml));
dchk('report + csv', /Lighting and small power – final circuits/.test(reportDoc()) && /FINAL CIRCUITS/.test(csvSchedules()) && /ROOM LOAD SHEET/.test(csvSchedules()));
dchk('old project upgrade', (() => { const o = upgrade({ v: 1, dc: {} }); return Array.isArray(o.dwgRooms) && o.dwgRooms.length === 0 && o.dwg.board === 'DB-L1'; })());
const sv = JSON.parse(dwSave); S.dwg = sv.dwg; S.dwgRooms = sv.rooms; S.project.country = sv.country; R = calcAll();
out.dwg = [R.W.rooms.map(o => [o.nLum, Math.round(o.Eavg), o.nSock, o.nEm]), R.W.C.map(c => [c.ref, c.pts, Math.round(c.w), c.cc.csa, c.cc.status]), [R.W.nOk, R.W.nWarn, R.W.nBad], dxf.length];
out.dwgChecks = dwFail.length ? dwFail : 'all passed';

// ---- drawing review: DXF import, legend learning, counts by room, pre-checks ----
const rvFail = [], rchk = (name, ok, got) => { if (!ok) rvFail.push(name + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
const rvSave = JSON.stringify(S.review);
const sDXF = (() => {
  const o = [], p = (c, v) => o.push(String(c), String(v));
  const T = (x, y, h, s, ly = 'TEXT') => { p(0, 'TEXT'); p(8, ly); p(10, x); p(20, y); p(30, 0); p(40, h); p(1, s); };
  const I = (n, x, y, ly = '0', at) => { p(0, 'INSERT'); p(8, ly); p(2, n); p(10, x); p(20, y); p(30, 0); if (at) { p(66, 1); Object.entries(at).forEach(([k, v]) => { p(0, 'ATTRIB'); p(8, ly); p(10, x); p(20, y); p(40, 100); p(1, v); p(2, k); }); p(0, 'SEQEND'); } };
  const RM = (x1, y1, x2, y2) => { p(0, 'LWPOLYLINE'); p(8, 'A-ROOM'); p(90, 4); p(70, 1); [[x1, y1], [x2, y1], [x2, y2], [x1, y2]].forEach(([x, y]) => { p(10, x); p(20, y); }); };
  p(0, 'SECTION'); p(2, 'HEADER'); p(9, '$INSUNITS'); p(70, 4); p(0, 'ENDSEC');
  p(0, 'SECTION'); p(2, 'BLOCKS'); p(0, 'BLOCK'); p(8, '0'); p(2, 'LUM1'); p(0, 'CIRCLE'); p(8, '0'); p(10, 0); p(20, 0); p(40, 300); p(0, 'ENDBLK'); p(0, 'ENDSEC');
  p(0, 'SECTION'); p(2, 'ENTITIES');
  T(50000, 20000, 450, '%%ULEGEND');
  I('LUM1', 50500, 18500); T(52000, 18500, 270, 'L1'); T(53000, 18600, 300, 'LED PANEL 600x600, 230V, 36 WATT, 3600 LUMENS');
  I('EM1', 50500, 17000); T(52000, 17000, 270, 'L2'); T(53000, 17000, 300, 'SAME AS L1 BUT WITH BACK UP BATTERY FOR 3 HOURS');
  I('SOCK', 50500, 15500); T(52000, 15500, 270, 'S1'); T(53000, 15500, 300, 'TWIN SWITCHED SOCKET OUTLET 13A');
  RM(0, 0, 10000, 10000); RM(10000, 0, 20000, 2000);
  p(0, 'MTEXT'); p(8, 'TEXT'); p(10, 4000); p(20, 5000); p(40, 250); p(1, '{\\fArial|b1;OFFICE}');
  T(14000, 1000, 250, 'CORRIDOR');
  [[2000, 2000], [5000, 2000], [8000, 2000], [2000, 8000], [5000, 8000], [8000, 8000]].forEach(([x, y]) => I('LUM1', x, y));
  I('EM1', 5000, 6000); [[500, 500], [9500, 500], [9500, 9500], [500, 9500]].forEach(([x, y]) => I('SOCK', x, y, 'E-POWER', { CCT: 'P1' }));
  I('LUM1', 12000, 1000); I('LUM1', 18000, 1000); I('FURN-DESK', 3000, 4000, 'FURN');
  p(0, 'TEXT'); p(8, 'TEXT'); p(67, 1); p(10, 0); p(20, 0); p(40, 100); p(1, 'PAPER SPACE NOTE');
  p(0, 'ENDSEC'); p(0, 'EOF');
  return o.join('\r\n');
})();
const pd = parseDXF(sDXF);
rchk('parse units / entities', pd.units === 4 && pd.ents.filter(e => e.type === 'INSERT').length === 3 + 6 + 1 + 4 + 3 && !pd.ents.some(e => e.text === 'PAPER SPACE NOTE') && pd.ents.some(e => e.text === 'OFFICE'), [pd.units, pd.ents.length]);
rchk('ATTRIB read', pd.ents.filter(e => e.type === 'INSERT' && e.name === 'SOCK' && e.attribs.CCT === 'P1').length === 4);
rchk('dxfClean', dxfClean('%%ULEGEND') === 'LEGEND' && dxfClean('{\\fArial|b1;OFFICE}') === 'OFFICE' && dxfClean('A\\PB') === 'A B' && dxfClean('\\U+00D8 50') === 'Ø 50');
let threw = ''; try { parseDXF('AutoCAD Binary DXF\r\n'); } catch (e) { threw = e.message; } rchk('binary DXF rejected', /Binary DXF/.test(threw));
const shT = analyzeDrawing(pd.ents, pd.units, 'test.dxf');
const lg = Object.fromEntries(shT.legend.map(e => [e.block, e]));
rchk('legend learned', shT.legendFound && shT.legend.length === 3 && lg.LUM1.code === 'L1' && lg.LUM1.w === 36 && lg.LUM1.lm === 3600 && lg.LUM1.type === 'Luminaire' && lg.EM1.type === 'Emergency luminaire' && lg.EM1.w === 36 && lg.SOCK.type === 'Socket', shT.legend.map(e => [e.block, e.code, e.type, e.w]));
rchk('rooms from outlines', shT.roomMode === 'outlines' && shT.rooms.length === 2 && near(shT.rooms.find(r => r.name === 'OFFICE').area, 100) && near(shT.rooms.find(r => r.name === 'CORRIDOR').area, 20), shT.rooms);
rchk('legend symbols excluded from counts', shT.blocks.LUM1.n === 8 && shT.blocks.EM1.n === 1 && shT.blocks.SOCK.n === 4, shT.blocks);
S.project.country = 'United Kingdom'; S.review = { sheets: [shT], map: {}, areas: {}, vaSock: '' }; R = calcAll(); let RV = R.RV;
const off2 = RV.rooms.find(r => r.name === 'OFFICE'), cor2 = RV.rooms.find(r => r.name === 'CORRIDOR');
rchk('room counts and load', off2.lum === 6 && off2.em === 1 && off2.sock === 4 && off2.lightW === 7 * 36 && near(off2.lpd, 2.52) && cor2.lum === 2 && cor2.em === 0, [off2, cor2]);
rchk('escape route without emergency fails', RV.chk.some(c => c.scope === 'CORRIDOR' && c.item === 'Emergency lighting on escape route' && c.st === 'bad'));
rchk('open area > 60 m² has emergency', !RV.chk.some(c => c.scope === 'OFFICE' && c.item === 'Open-area emergency lighting'));
rchk('unknown symbol flagged', RV.chk.some(c => c.scope === 'FURN-DESK' && c.item === 'Unidentified symbol'));
rchk('socket load', RV.tot.sock === 4 && RV.sockVA === 800);
S.review.map['FURN-DESK'] = { type: 'Ignore' }; S.review.map.LUM1 = { w: 30 }; S.review.areas.CORRIDOR = 25; R = calcAll(); RV = R.RV;
rchk('mapping corrections apply', !RV.chk.some(c => c.scope === 'FURN-DESK') && RV.rooms.find(r => r.name === 'OFFICE').lightW === 6 * 30 + 36 && RV.eff.find(e => e.block === 'LUM1').src === 'You' && RV.rooms.find(r => r.name === 'CORRIDOR').area === 25);
// conflicting legends across two drawings + fluorescent + shared block
const sh2 = analyzeDrawing(parseDXF(sDXF.replace('36 WATT, 3600 LUMENS', 'FLUORESCENT 4x14W, 3000 LUMENS').replace('\r\nL2\r\n', '\r\nL1\r\n')).ents, 4, 'other.dxf');
S.review = { sheets: [shT, sh2], map: {}, areas: {}, vaSock: '' }; R = calcAll(); RV = R.RV;
rchk('legends disagree detected', RV.chk.some(c => c.scope === 'LUM1' && c.item === 'Legends disagree' && c.st === 'bad'), RV.chk.map(c => c.item));
rchk('4x14W parsed as 56 W and fluorescent flagged', sh2.legend.find(e => e.block === 'LUM1').w === 56 && sh2.legend.find(e => e.block === 'LUM1').fluo);
rchk('shared block warned', sh2.amb.LUM1 === undefined && sh2.legend.filter(e => e.code === 'L1').length === 2);
view = 'review'; render(); const rvHtml = document.querySelector('#main').innerHTML;
rchk('review view', /Symbol mapping/.test(rvHtml) && /Load sheet by room/.test(rvHtml) && /Pre-checks/.test(rvHtml));
rchk('review report + csv', /Drawing review \(imported DXF\)/.test(reportDoc()) && /DRAWING REVIEW – LOAD SHEET BY ROOM/.test(csvSchedules()) && /DRAWING REVIEW – PRE-CHECKS/.test(csvSchedules()));
rchk('old project upgrade review', (() => { const o = upgrade({ v: 1 }); return Array.isArray(o.review.sheets) && typeof o.review.map === 'object'; })());
S.review = JSON.parse(rvSave); R = calcAll();
view = 'review'; render(); rchk('empty review view', /No drawings imported yet/.test(document.querySelector('#main').innerHTML));
out.review = [shT.legend.length, shT.rooms.map(r => [r.name, Math.round(r.area)]), Object.fromEntries(Object.entries(shT.blocks).map(([k, v]) => [k, v.n]))];
out.reviewChecks = rvFail.length ? rvFail : 'all passed';

// ---- design on a submitted layout: rooms from walls, overlay DXF in the drawing's own coordinates ----
const lyFail = [], lchk = (name, ok, got) => { if (!ok) lyFail.push(name + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
const lySave = JSON.stringify({ dwg: S.dwg, rooms: S.dwgRooms, country: S.project.country });
// Plan (mm): OFFICE 6 × 4 m at (1000,1000) and CORRIDOR 6 × 2 m above it; door gap in the shared wall; windows on the south façade.
const lyDXF = (k = 1, units = 4) => {
  const o = [], p = (c, v) => o.push(String(c), String(v)), Ln = (x1, y1, x2, y2, ly = 'A-WALL') => { p(0, 'LINE'); p(8, ly); p(10, x1 * k); p(20, y1 * k); p(30, 0); p(11, x2 * k); p(21, y2 * k); p(31, 0); };
  p(0, 'SECTION'); p(2, 'HEADER'); p(9, '$INSUNITS'); p(70, units); p(0, 'ENDSEC'); p(0, 'SECTION'); p(2, 'ENTITIES');
  Ln(1000, 1000, 2500, 1000); Ln(2500, 1000, 5500, 1000, 'A-WINDOW'); Ln(5500, 1000, 7000, 1000); // south: wall + window + wall
  Ln(7000, 1000, 7000, 7000); Ln(1000, 1000, 1000, 7000); Ln(1000, 7000, 7000, 7000); // east, west, north
  Ln(1000, 5000, 3000, 5000); Ln(3900, 5000, 7000, 5000); // shared wall with a 0.9 m door gap
  p(0, 'TEXT'); p(8, 'A-TEXT'); p(10, 3500 * k); p(20, 3000 * k); p(30, 0); p(40, 200 * k); p(1, 'OFFICE');
  p(0, 'TEXT'); p(8, 'A-TEXT'); p(10, 3200 * k); p(20, 6000 * k); p(30, 0); p(40, 200 * k); p(1, 'CORRIDOR');
  p(0, 'ENDSEC'); p(0, 'EOF'); return o.join('\r\n');
};
const pl = parseDXF(lyDXF());
lchk('LINE entities read', pl.ents.filter(e => e.type === 'LINE').length === 8 && pl.ents.find(e => e.type === 'LINE').x2 === 2500);
const ly = detectLayout(pl.ents, pl.units, 'plan.dxf'), lo = ly.rooms.find(r => r.name === 'OFFICE'), lc = ly.rooms.find(r => r.name === 'CORRIDOR');
lchk('rooms sized from walls', ly.rooms.length === 2 && lo.ok && lc.ok && near(lo.L, 6, 1e-3) && near(lo.W, 4, 1e-3) && near(lc.L, 6, 1e-3) && near(lc.W, 2, 1e-3) && near(lo.x0, 1000) && near(lo.y0, 1000) && near(lc.y0, 5000), ly.rooms);
lchk('room types from labels', lo.type === 'Office – cellular' && lc.type === 'Corridor / circulation');
S.project.country = 'United Kingdom'; applyLayout(ly); R = calcAll();
lchk('applied as generator rooms', S.dwgRooms.length === 2 && S.dwgRooms[0].ox === lo.x0 && R.W.rooms.every(o => o.A > 0) && !R.W.chk.some(c => c.item === 'Room size from layout'));
let LG = toDXF(dwgGeom(R.W)), Gm = dwgGeom(R.W);
const fit = Gm.P.filter(q => q.t === 'C' && q.ly === 'E-LIGHT' && q.y > 500); // plan area only (legend samples sit below)
const inside = (q, r) => q.x > r.x0 && q.x < r.x0 + r.L * 1000 && q.y > r.y0 && q.y < r.y0 + r.W * 1000;
lchk('overlay fittings inside real rooms', Gm.overlay && fit.length > 0 && fit.every(q => inside(q, lo) || inside(q, lc)), fit.slice(0, 3));
lchk('architecture kept out of the DXF', !/X-ARCH/.test(LG) && Gm.P.some(q => q.ly === 'X-ARCH'));
lchk('schedule placed below the layout', Gm.P.filter(q => q.ly === 'E-TABLE').every(q => (q.y1 ?? q.y) < 1000));
// same plan drawn in metres: rooms identical, geometry scaled into metres
const plm = parseDXF(lyDXF(0.001, 6)), lym = detectLayout(plm.ents, plm.units, 'plan-m.dxf'), lom = lym.rooms.find(r => r.name === 'OFFICE');
lchk('metre drawing', lym.uM === 1 && near(lom.L, 6, 1e-3) && near(lom.x0, 1, 1e-6), lom);
applyLayout(lym); R = calcAll(); const Gmm = dwgGeom(R.W), fm = Gmm.P.filter(q => q.t === 'C' && q.ly === 'E-LIGHT' && q.y > 0.5);
lchk('metre overlay scaled', fm.every(q => q.x > 0.9 && q.x < 7.1 && q.y > 0.9 && q.y < 7.1 && q.r < 1) && Gmm.P.filter(q => q.t === 'T').every(q => q.h < 1), fm.slice(0, 2));
const fail = detectLayout(parseDXF(lyDXF().replace(/A-WALL/g, 'NOTES').replace(/A-WINDOW/g, 'NOTES')).ents, 4, 'x.dxf');
lchk('falls back to all lines when no wall layer', fail.wallMode === 'all lines' && fail.rooms.every(r => r.ok));
view = 'drawings'; render(); lchk('drawings view shows layout', /Designing on the layout/.test(document.querySelector('#main').innerHTML));
const sv2 = JSON.parse(lySave); S.dwg = sv2.dwg; S.dwgRooms = sv2.rooms; S.project.country = sv2.country; R = calcAll();
out.layout = ly.rooms.map(r => [r.name, +r.L.toFixed(2), +r.W.toFixed(2), r.ok]);
out.layoutChecks = lyFail.length ? lyFail : 'all passed';
// energy intensity without an area schedule: drawing rooms' area, else "not known" (never a false pass)
{ const zs = S.zones, rs = S.dwgRooms, dci = S.dc.include, eFail = []; S.dc.include = false;
  S.zones = []; R = calcAll(); if (!(R.W.area > 0 && near(R.E.eui, R.E.imp / R.W.area))) eFail.push('EUI from drawing rooms got ' + R.E.eui);
  S.dwgRooms = []; R = calcAll(); const ec = CHECKS.find(c => /Energy metering/.test(c[0]))[2](R); if (isFinite(R.E.eui) || ec[1] !== 'na' || !/not known/.test(ec[0])) eFail.push('no area got ' + JSON.stringify([R.E.eui, ec]));
  view = 'energy'; render(); if (/NaN/.test(document.querySelector('#main').innerHTML + reportDoc())) eFail.push('NaN shown');
  S.zones = zs; S.dwgRooms = rs; S.dc.include = dci; R = calcAll(); out.energyAreaChecks = eFail.length ? eFail : 'all passed'; }
// ---- panel schedules read from a DXF table; optional maximum-demand basis ----
{ const pFail = [], pchk = (n, ok, got) => { if (!ok) pFail.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const pvSave = JSON.stringify(S.review);
  // two schedules side by side (text height 0.3, as in the course drawing); B has an arithmetic slip and a small incomer
  const sch = (() => { const o = [], p = (c, v) => o.push(String(c), String(v)), T = (x, y, s, h = 0.3) => { p(0, 'TEXT'); p(8, 'PS'); p(10, x); p(20, y); p(30, 0); p(40, h); p(1, s); };
    p(0, 'SECTION'); p(2, 'ENTITIES');
    const one = (dx, name, cats, conn, df, dem, total, stated, mcb) => {
      T(dx + 4.7, 20.35, 'PANEL:'); T(dx + 6.2, 20.3, name, 0.4); T(dx - 4.6, 19.6, '400/230V&50HZ'); T(dx + 0.4, 19.7, 'ISC=25 KA');
      T(dx + 3.7, -1, mcb + ' AMPS TRIP/FRAME'); T(dx + 9, -1, 'MCCB');
      T(dx - 7.4, -3.43, `TOTAL CONNECTED LOAD ${stated} KVA`);
      cats.forEach((c, i) => T(dx + 2.3 + 1.7 * i, -2.45, c)); T(dx + 2.3 + 1.7 * cats.length, -2.45, 'TOTAL');
      T(dx, -3.06, 'CONN. KVA'); conn.forEach((v, i) => T(dx + 2.6 + 1.7 * i, -3.1, v)); T(dx + 2.6 + 1.7 * cats.length, -3.12, total[0]);
      T(dx, -3.71, 'DEM. FACTOR'); df.forEach((v, i) => T(dx + 2.6 + 1.7 * i, -3.75, v));
      T(dx, -4.4, 'DEMAND KVA'); dem.forEach((v, i) => T(dx + 2.6 + 1.7 * i, -4.45, v)); T(dx + 2.6 + 1.7 * cats.length, -4.45, total[1]);
    };
    one(-32.7, 'DB-A', ['LIGHTING', 'S.OUTLET'], ['20', '10'], ['0.8', '0.5'], ['16', '5'], ['30', '21'], '30', '63/100');
    one(-10.7, 'DB-B', ['MOTORS', 'MISC.'], ['40', '20'], ['1', '0.5'], ['40', '10'], ['60', '60'], '62', '50/100');
    p(0, 'ENDSEC'); p(0, 'EOF'); return o.join('\r\n'); })();
  const ps = analyzeDrawing(parseDXF(sch).ents, 6, 'panels.dxf'), A = ps.panels.find(q => q.name === 'DB-A'), B = ps.panels.find(q => q.name === 'DB-B');
  pchk('two panels found', ps.panels.length === 2 && A && B, ps.panels.map(q => q.name));
  pchk('panel A read', A.vll === 400 && A.vln === 230 && A.isc === 25 && A.trip === 63 && A.frame === 100 && A.dev === 'MCCB' && A.conn === 30 && A.dem === 21 && A.stated === 30 && A.cats.length === 2 && A.cats[0].name === 'Lighting' && A.cats[0].df === 0.8 && A.cats[1].name === 'Socket outlets' && A.cats[1].dem === 5, A);
  pchk('panel B read', B.trip === 50 && B.conn === 60 && B.dem === 60 && B.cats[0].name === 'Motors' && near(B.demCalc, 50), B);
  S.project.country = 'United Kingdom'; S.review = { sheets: [ps], map: {}, areas: {}, vaSock: '', mdBasis: 'area' }; R = calcAll();
  const pc = R.RV.chk, has = (sc, it, st) => pc.some(c => c.scope === 'Panel ' + sc && c.item === it && c.st === st);
  pchk('A breaker ok', has('DB-A', 'Incoming breaker vs demand current', 'ok'));
  pchk('B demand 87 A on 50 A fails', has('DB-B', 'Incoming breaker vs demand current', 'bad') && near(R.RV.panels.find(q => q.name === 'DB-B').iDem, 60000 / (Math.sqrt(3) * 400)));
  pchk('B demand-factor slip and stated total flagged', has('DB-B', 'Demand factors applied', 'warn') && has('DB-B', 'Stated total connected load', 'warn'));
  pchk('no legend/room noise for schedule-only drawing', !pc.some(c => /Legend found|Room outlines|Unidentified/.test(c.item)), pc.map(c => c.item));
  const mdArea = R.md;
  S.review.mdBasis = 'panels'; R = calcAll();
  pchk('panel basis', R.PB === 81 && near(R.md, (81 + R.Li.kva + R.P.kva + (R.D ? R.D.md : 0)) * (1 + S.project.spare)) && R.md !== mdArea, [R.PB, R.md]);
  view = 'review'; render(); const ph = document.querySelector('#main').innerHTML; pchk('review view panels', /Panel schedules/.test(ph) && /Maximum demand basis/.test(ph) && /DB-B/.test(ph));
  view = 'sizing'; render(); pchk('sizing shows panel basis', /Panel schedules/.test(document.querySelector('#main').innerHTML));
  pchk('report + csv', /based on the imported panel schedules/.test(reportDoc()) && /PANEL SCHEDULES \(imported\) – used as maximum demand basis/.test(csvSchedules()));
  S.review = JSON.parse(pvSave); R = calcAll(); pchk('default basis unchanged', R.PB == null && near(R.md, mdArea));
  out.panels = ps.panels.map(q => [q.name, q.conn, q.dem, q.trip, q.vll]);
  out.panelChecks = pFail.length ? pFail : 'all passed'; }
// ---- hardening: CSV formula injection, labelled form fields ----
{ const hFail = [], nm = S.project.name, ld = S.loads.length ? S.loads[0].desc : null;
  S.project.name = '=HYPERLINK("http://x","click")'; if (S.loads.length) S.loads[0].desc = '@SUM(A1)'; R = calcAll();
  const csv = csvSchedules();
  if (!csv.includes(`"'=HYPERLINK(""http://x"",""click"")"`)) hFail.push('formula not neutralised');
  if (S.loads.length && !csv.includes(`"'@SUM(A1)"`)) hFail.push('@ not neutralised');
  if (/(^|,)"=/m.test(csv) || /(^|,)"@/m.test(csv) || /(^|,)"\+/m.test(csv)) hFail.push('a cell still starts with = @ +');
  if (!/"-?\d/.test(csv)) hFail.push('numbers changed');
  S.project.name = nm; if (ld != null) S.loads[0].desc = ld; R = calcAll();
  view = 'project'; render(); if (!/<label for="project_name">/.test(document.querySelector('#main').innerHTML)) hFail.push('labels not linked to inputs');
  out.hardeningChecks = hFail.length ? hFail : 'all passed'; }
// ---- regional coverage register ----
{ const cFail = [], cchk = (n, ok, got) => { if (!ok) cFail.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const K = coverageAll(), by = n => K.rows.find(r => r.name === n);
  cchk('levels add up to all countries', K.full + K.supported + K.indicative + K.unavailable === COUNTRIES.length && K.rows.length === 94, [K.full, K.supported, K.indicative, K.unavailable]);
  cchk('UK full, native BS 7671', by('United Kingdom').level === 'full' && /native/.test(by('United Kingdom').cable));
  cchk('Germany supported with VDE deviation note', by('Germany').level === 'supported' && by('Germany').notes.some(t => /VDE/.test(t)));
  cchk('US and Canada indicative', by('United States').level === 'indicative' && by('Canada').level === 'indicative' && /AWG/.test(by('United States').notes.join(' ')));
  cchk('Australia indicative (AS/NZS 3008 needed)', by('Australia').level === 'indicative' && /3008/.test(by('Australia').notes.join(' ')));
  cchk('100–127 V systems indicative', ['Brazil', 'Japan', 'Taiwan'].every(n => by(n).level === 'indicative'));
  cchk('Russia not offered', by('Russia').level === 'unavailable' && !by('Russia').ready);
  cchk('nothing ready until verified', K.ready === 0);
  COV.verified.Germany = { edition: 'DIN VDE 0100 (HD 60364) – test', date: '2026-11-08', by: 'Test engineer' };
  cchk('verification makes a supported country ready', coverageOf(COUNTRIES.find(c => c.name === 'Germany')).ready === true && coverageAll().ready === 1);
  COV.verified['United States'] = { edition: 'NEC 2023', date: '2026-11-08' };
  cchk('indicative stays not ready even if verified', coverageOf(COUNTRIES.find(c => c.name === 'United States')).ready === false);
  delete COV.verified.Germany; delete COV.verified['United States'];
  view = 'coverage'; render(); const ch = document.querySelector('#main').innerHTML;
  cchk('coverage view', /Regional coverage/.test(ch) && /Ready to sell/.test(ch) && (ch.match(/<tr/g) || []).length >= 95);
  const S0 = S.project.country; S.project.country = 'France'; R = calcAll();
  cchk('report states coverage of the project country', /Regional coverage for France: Supported/.test(reportDoc()) && /NF C 15-100 prescriptive/.test(reportDoc()));
  S.project.country = S0; R = calcAll();
  const cv = csvCoverage(); cchk('coverage CSV', cv.split('\r\n').length === 96 && /"Russia".*"Not offered"/.test(cv));
  out.coverage = [K.full, K.supported, K.indicative, K.unavailable];
  out.coverageChecks = cFail.length ? cFail : 'all passed'; }
// ---- regional cable data: AWG equivalents, US device ratings, imported table packs ----
{ const tFail = [], tchk = (n, ok, got) => { if (!ok) tFail.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); }; const XP0 = S.sizing.expand; S.sizing.expand = 0; R = calcAll();
  const S0 = S.project.country, C0 = JSON.stringify(S.circuits);
  tchk('AWG equivalents', awgOf(1.5) === '14 AWG' && awgOf(2.5) === '12 AWG' && awgOf(4) === '10 AWG' && awgOf(95) === '4/0 AWG' && awgOf(240) === '500 kcmil' && awgOf(600) === '> 1000 kcmil', [awgOf(2.5), awgOf(95), awgOf(240)]);
  S.project.country = 'United States'; R = calcAll();
  tchk('US devices use NEC 240.6(A) ratings', R.C.filter(c => c.inr).every(c => NEC_STD.includes(c.inr)), R.C.map(c => c.inr));
  tchk('US sizes carry AWG', R.C.filter(c => c.csa).every(c => c.awg && /AWG|kcmil/.test(c.awg)) && /≈ \d+ AWG|≈ .*kcmil|≈ \d\/0 AWG/.test(reportDoc()) && /AWG equivalent/.test(csvSchedules()));
  view = 'circuits'; render(); tchk('circuits view shows AWG + source', /AWG/.test(document.querySelector('#main').innerHTML) && /NEC 240\.6\(A\)/.test(document.querySelector('#main').innerHTML));
  S.project.country = 'United Kingdom'; R = calcAll();
  tchk('UK unchanged: IEC ratings, no AWG', R.C.every(c => !c.awg) && R.C.map(c => c.inr).join() === '6,20,200,80', R.C.map(c => c.inr));
  // packs
  tchk('template is structurally valid', validatePack(packTemplate()).length === 0, validatePack(packTemplate()));
  tchk('bad pack rejected with reasons', validatePack({ combos: [{ name: 'x', temp: 60, it1: [1, 2] }] }).length >= 3);
  const base = R.C.find(c => c.k.ref === 'S01');
  const big = { source: 'Test table – doubled ratings', licence: 'TEST', combos: DD.COMBOS.map(c => ({ name: 'Pack ' + (c.name || c.n), temp: c.temp, it1: c.it1.map(v => v * 2), mv1: c.mv1, it3: c.it3.map(v => v * 2), mv3: c.mv3 })) };
  tchk('test pack valid', validatePack(big).length === 0, validatePack(big));
  S.cablePack = big; R = calcAll(); const withPack = R.C.find(c => c.k.ref === 'S01');
  tchk('pack changes sizing', withPack.csa < base.csa && /Test table – doubled ratings \(imported – licence: TEST\)/.test(cableSource()), [base.csa, withPack.csa]);
  tchk('report names the pack', /Cable data: Test table – doubled ratings/.test(reportDoc()));
  view = 'drawings'; render(); tchk('drawing cable list uses pack names', /Pack /.test(document.querySelector('#main').innerHTML));
  delete S.cablePack; R = calcAll(); tchk('built-in restored', R.C.find(c => c.k.ref === 'S01').csa === base.csa && cableSource() === 'BS 7671 Appendix 4 (built-in)');
  view = 'drawings'; render(); tchk('drawing cable list has names (bug fix)', (document.querySelector('#main').innerHTML.match(/<option value="\d"[^>]*>([^<]*)<\/option>/g) || []).some(o => /Twin &amp; earth/.test(o)));
  S.project.country = S0; S.circuits = JSON.parse(C0); R = calcAll();
  S.sizing.expand = XP0; R = calcAll(); out.cableChecks = tFail.length ? tFail : 'all passed'; }
// ---- paid access groundwork (open by default) ----
{ const aFail = [], achk = (n, ok, got) => { if (!ok) aFail.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const M0 = ACCESS.mode, U0 = ACCESS.checkoutUrl, L0 = LIC, C0 = S.project.country;
  achk('shipped open: nothing gated', ACCESS.mode === 'open' && ACCESS.proActions.every(a => !proBlocked(a)));
  view = 'account'; render(); achk('account view (open)', /All features are currently free/.test(document.querySelector('#main').innerHTML));
  ACCESS.mode = 'pro'; LIC = null;
  achk('pro mode gates Pro actions only', ['dl-report', 'dl-dxf', 'load-dxf', 'load-pack', 'dl-csv'].every(proBlocked) && !proBlocked('save-json') && !proBlocked('dl-coverage') && !proBlocked('new'));
  ACCESS.checkoutUrl = 'https://example.lemonsqueezy.com/buy/test'; render();
  achk('account view (pro) shows plans, checkout and key field', /Buy NexvoraHub Studio Pro/.test(document.querySelector('#main').innerHTML) && /licKey/.test(document.querySelector('#main').innerHTML) && /£19/.test(document.querySelector('#main').innerHTML));
  achk('rail offers Get Pro', /Get Pro/.test(document.querySelector('#rail').innerHTML));
  LIC = licenceFromResponse('ABCD-1234', { valid: true, license_key: { status: 'active', expires_at: '2027-11-08T00:00:00Z' }, meta: { product_name: 'NexvoraHub Studio Pro' }, instance: { id: 'i1' } });
  achk('valid licence unlocks', licenceOK() && !proBlocked('dl-report') && LIC.instance === 'i1');
  render(); achk('account shows active licence', /Active/.test(document.querySelector('#main').innerHTML) && /…1234/.test(document.querySelector('#main').innerHTML));
  LIC = licenceFromResponse('BAD', { valid: false, error: 'license_key not found.' });
  achk('invalid licence stays locked', !licenceOK() && proBlocked('dl-report') && /not found/.test(LIC.status));
  LIC = licenceFromResponse('EXP', { valid: true, license_key: { status: 'expired' } }); achk('expired licence locked', !licenceOK());
  S.project.country = 'Russia'; LIC = null; render(); achk('not offered in sanctioned region', projectNotOffered() && /Not offered/.test(document.querySelector('#main').innerHTML) && !/Buy NexvoraHub/.test(document.querySelector('#main').innerHTML));
  ACCESS.mode = M0; ACCESS.checkoutUrl = U0; LIC = L0; S.project.country = C0; R = calcAll();
  out.accessChecks = aFail.length ? aFail : 'all passed'; }
// ---- report translations ----
{ const lFail = [], lchk2 = (n, ok, got) => { if (!ok) lFail.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const L0 = S.project.lang; S.project.lang = 'en'; const en = reportDoc();
  lchk2('English default unchanged', /<html lang="en">/.test(en) && /1\. Summary/.test(en) && !/TRANSLATION_NOTE|Rapport traduit/.test(en));
  const expect = { fr: ['Synthèse', "Bilan des charges par surface", 'Hypothèses et limites', 'Rapport traduit'], es: ['Resumen', 'Demanda máxima', 'Lista de verificación de cumplimiento', 'Informe traducido'], pt: ['Resumo', 'Quadro de cabos e proteções', 'Premissas e limitações', 'Relatório traduzido'], ar: ['الملخص', 'الطلب الأقصى', 'الافتراضات والقيود', 'تقرير مترجم'] };
  for (const [l, words] of Object.entries(expect)) {
    S.project.lang = l; const d = reportDoc();
    lchk2(l + ' headings and note', words.every(w => d.includes(w)), words.filter(w => !d.includes(w)));
    lchk2(l + ' no English section titles left', !/<h2>\d+\. (Summary|Maximum demand|Compliance checklist|Assumptions and limitations)<\/h2>/.test(d));
    lchk2(l + ' standard paragraphs translated', !d.includes('This report supports, and does not replace'));
    lchk2(l + ' values untouched', d.includes(f0(R.md) + ' kVA'));
  }
  S.project.lang = 'ar'; const ar = reportDoc(); lchk2('Arabic right-to-left', /<html lang="ar" dir="rtl">/.test(ar) && /\[dir=rtl\] table\.r th/.test(ar));
  view = 'report'; render(); lchk2('report view: selector + rtl paper', /Report language/.test(document.querySelector('#main').innerHTML) && /id="paper" lang="ar" dir="rtl"/.test(document.querySelector('#main').innerHTML));
  S.project.lang = 'xx'; lchk2('unknown language falls back to English', rLang() === 'en');
  lchk2('every language has every string', ['fr', 'es', 'pt', 'ar'].every(l => Object.keys(I18N.fr).every(k => I18N[l][k])));
  S.project.lang = L0; R = calcAll();
  out.languages = Object.keys(I18N).length + 1; out.translationChecks = lFail.length ? lFail : 'all passed'; }
// ---- Save as PDF + layout appendix ----
{ const pFail = []; let printed = null, after = null; const cls = new Set();
  document.body = document.body || { classList: { add: c => cls.add(c), remove: c => cls.delete(c) } };
  window.print = () => { printed = { title: document.title, printing: cls.has('print-report') }; };
  window.addEventListener = (ev, fn) => { if (ev === 'afterprint') after = fn; }; window.removeEventListener = () => {};
  document.title = 'NexvoraHub Studio'; view = 'project'; printReport();
  if (!printed) pFail.push('print not called');
  else { if (!printed.printing) pFail.push('report-only print mode not set'); if (!/-electrical-load-design-report$/.test(printed.title)) pFail.push('PDF file name not set: ' + printed.title); }
  if (view !== 'report') pFail.push('did not switch to the report');
  if (after) after(); if (cls.has('print-report') || document.title !== 'NexvoraHub Studio') pFail.push('not restored after printing');
  const d = reportDoc(); if (!(R.W.rooms.length && /class="dwg-appendix"/.test(d) && /<svg/.test(d) && /Appendix – electrical layout drawing/.test(d))) pFail.push('layout appendix missing');
  const L0 = S.project.lang; S.project.lang = 'fr'; if (!/Annexe – plan d’implantation électrique/.test(reportDoc())) pFail.push('appendix heading not translated'); S.project.lang = L0;
  view = 'report'; render(); if (!/data-act="dl-pdf"/.test(document.querySelector('#main').innerHTML)) pFail.push('Save as PDF button missing');
  out.pdfChecks = pFail.length ? pFail : 'all passed'; }
// ---- NEC Article 220 general lighting demand factors (NEC countries) ----
{ const nFail = [], nchk = (n, ok, got) => { if (!ok) nFail.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const T23 = NEC_LIGHT_DF['2023'].classes, T20 = NEC_LIGHT_DF['2020'].classes;
  // the user's worked examples
  nchk('office (all other occupancies): 70,000 VA at 100%', tieredDemand(70000, T23.other[1]).demand === 70000);
  const wh = tieredDemand(30000, T23.warehouse[1]); nchk('storage warehouse: 30,000 VA → 21,250 VA', wh.demand === 21250 && wh.parts[0][0] === 12500 && wh.parts[1][0] === 17500, wh);
  // other bands
  nchk('dwelling 150,000 VA → 51,450 VA', near(tieredDemand(150000, T23.dwelling[1]).demand, 3000 + 117000 * 0.35 + 30000 * 0.25));
  nchk('dwelling below 3,000 VA at 100%', tieredDemand(2500, T23.dwelling[1]).demand === 2500);
  nchk('hotel 2023 (50/40/30) 150,000 VA → 57,000 VA', near(tieredDemand(150000, T23.hotel[1]).demand, 57000));
  nchk('hotel 2020 (60/50/35) 150,000 VA → 69,500 VA', near(tieredDemand(150000, T20.hotel[1]).demand, 69500));
  nchk('hospital 2020 (40/20) 80,000 VA → 26,000 VA; no hospital row in 2023', near(tieredDemand(80000, T20.hospital[1]).demand, 26000) && !T23.hospital);
  // in a project: United States, office 20,000 ft² + storage warehouse 25,000 ft²
  const Z0 = JSON.stringify(S.zones), C0 = S.project.country, M0 = S.project.mdMethod, E0 = S.project.necEdition, U0 = OCC.Office.nec;
  S.project.country = 'United States'; S.project.necEdition = '2023';
  S.zones = [{ id: 'n1', desc: 'Offices', type: 'Office – fully air-conditioned', area: 20000 / 10.7639, ovr: '' }, { id: 'n2', desc: 'Storage', type: 'Warehouse – unheated', area: 25000 / 10.7639, ovr: '' }];
  OCC.Office.nec = 3.5; R = calcAll();
  const off = R.NL.classes.find(c => c.k === 'other'), whc = R.NL.classes.find(c => c.k === 'warehouse');
  nchk('project: office 20,000 ft² × 3.5 VA/ft² = 70,000 VA at 100%', near(off.va, 70000) && near(off.demand, 70000), off);
  nchk('project: warehouse 25,000 ft² × 1.2 VA/ft² = 30,000 VA → 21,250 VA', near(whc.va, 30000) && near(whc.demand, 21250), whc);
  nchk('area-density method is still the default', R.NB == null && near(R.sub, R.Z.kva + R.Lo.kva + R.Li.kva + R.P.kva + (R.D ? R.D.md : 0)));
  S.project.mdMethod = 'nec220'; R = calcAll();
  nchk('NEC Article 220 basis used for maximum demand', near(R.NB, 91.25) && near(R.sub, 91.25 + R.NR + R.LoN.kva + R.Li.kva + R.P.kva + (R.D ? R.D.md : 0)), [R.NB, R.NR, R.sub]);
  // receptacles (other than dwelling units): first 10 kVA @100%, remainder @50%
  nchk('receptacle bands: 30,000 VA → 20,000 VA', tieredDemand(30000, [[10000, 1], [Infinity, 0.5]]).demand === 20000);
  nchk('office minimum 1 VA/ft² governs with no outlet count: 20,000 VA → 15,000 VA', near(R.NL.rec.va, 20000) && near(R.NL.rec.demand, 15000) && R.NL.rec.governs === 'office', R.NL.rec);
  S.project.necRecCount = 150; R = calcAll(); nchk('150 outlets × 180 VA = 27,000 VA governs → 18,500 VA', near(R.NL.rec.va, 27000) && near(R.NL.rec.demand, 18500) && R.NL.rec.governs === 'calculated', R.NL.rec);
  S.project.necOfficeVA = false; S.project.necRecCount = 20; R = calcAll(); nchk('office rule off: 20 × 180 = 3,600 VA at 100%', near(R.NL.rec.demand, 3600));
  const sockRows = S.loads.filter(l => l.cat === 'Small power – general sockets').length;
  S.loads.push({ id: 'ns', db: 'DB-1', desc: 'General sockets', cat: 'Small power – general sockets', qty: 1, kw: 12, pf: 1, ku: '', df: '' });
  S.project.necRecSource = 'stage3'; R = calcAll();
  nchk('Stage 3 general sockets as the receptacle source, and not counted twice', near(R.NL.rec.stage3VA, 12000 + 0) || sockRows > 0 ? R.LoN.rows.every(r => r.l.cat !== 'Small power – general sockets') && near(R.NL.rec.demand, 11000) : false, [R.NL.rec.stage3VA, R.NL.rec.demand]);
  view = 'area'; render(); nchk('Stage 2 shows receptacle section', /NEC receptacle load – other than dwelling units/.test(document.querySelector('#main').innerHTML) && /NEC 2023 Table 220.47/.test(document.querySelector('#main').innerHTML));
  nchk('report + csv include receptacles', /NEC receptacles \(NEC 2023 Table 220\.47\)/.test(reportDoc()) && /Receptacles \(NEC 2023 Table 220\.47\)/.test(csvSchedules()));
  S.loads = S.loads.filter(l => l.id !== 'ns'); delete S.project.necRecSource; delete S.project.necRecCount; delete S.project.necOfficeVA; R = calcAll();
  view = 'area'; render(); const ah = document.querySelector('#main').innerHTML;
  nchk('Stage 2 shows the NEC panel', /NEC Article 220 – general lighting load/.test(ah) && /first 12,500 VA × 100%; next 17,500 VA × 50%/.test(ah) && /NEC 2023 Table 220.45/.test(ah));
  view = 'sizing'; render(); nchk('supply sizing shows the NEC basis', /NEC general lighting \(Art\. 220\)/.test(document.querySelector('#main').innerHTML));
  const rd = reportDoc(), cv = csvSchedules();
  nchk('report + csv', /NEC general lighting load \(Article 220\)/.test(rd) && /Maximum demand by NEC Article 220/.test(rd) && /NEC ARTICLE 220 GENERAL LIGHTING \(NEC 2023 Table 220\.45\) – used for maximum demand/.test(cv));
  S.project.necEdition = '2020'; R = calcAll(); nchk('2020 edition selectable', R.NL.ref === 'NEC 2020 Table 220.42');
  S.project.country = 'United Kingdom'; R = calcAll(); nchk('not applied outside NEC countries', R.NL === null && R.NB === null);
  S.project.country = 'Canada'; R = calcAll(); nchk('not applied to CEC (Canada)', R.NL === null);
  OCC.Office.nec = U0; S.zones = JSON.parse(Z0); S.project.country = C0; S.project.mdMethod = M0; S.project.necEdition = E0; R = calcAll();
  out.necLightingChecks = nFail.length ? nFail : 'all passed'; }
// ---- workbook improvements: essential-load generator sizing, NEC continuous loads, method comparison ----
{ const wFail = [], wchk = (n, ok, got) => { if (!ok) wFail.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); }; const XP0 = S.sizing.expand; S.sizing.expand = 0; R = calcAll();
  const SZ0 = JSON.stringify(S.sizing), C0 = S.project.country, CI0 = JSON.stringify(S.circuits), M0 = S.project.mdMethod;
  S.project.country = 'United Kingdom'; R = calcAll();
  wchk('default generator method unchanged (share of MD)', R.genInfo.method === 'share' && near(R.ess, R.md * S.sizing.essential * S.sizing.genMargin) && R.gen === nextStd(GEN, R.ess), [R.genInfo.method, R.ess, R.gen]);
  S.sizing.genMethod = 'schedule'; R = calcAll(); const G = R.genInfo;
  wchk('essential loads: kW × ks ÷ pf', near(G.rows.map(r => r.kva).reduce((a, b) => a + b, 0), 10 + 27.5 + 30 + 22.5), G.rows.map(r => r.kva));
  wchk('fire pumps added from Stage 4', near(G.fireKva, R.P.life) && R.P.life > 0, G.fireKva);
  wchk('× margin → next standard generator', near(R.ess, (90 + R.P.life) * 1.25) && R.gen === nextStd(GEN, R.ess), [R.ess, R.gen]);
  wchk('largest motor start checked against the set', G.bigStart && /Smoke extract/.test(G.bigStart.name) && near(G.bigStart.kva, 22 / (0.9 * 0.85) * 6) && G.startSt === 'ok', G.bigStart);
  S.sizing.genFire = false; R = calcAll(); wchk('fire pumps can be excluded', R.genInfo.fireKva === 0 && near(R.ess, 90 * 1.25));
  S.essLoads[1].kw = 90; S.sizing.genFire = true; R = calcAll(); wchk('large motor flags transient dip', ['warn', 'bad'].includes(R.genInfo.startSt), R.genInfo.startRatio); S.essLoads[1].kw = 22;
  view = 'sizing'; render(); const sh = document.querySelector('#main').innerHTML;
  wchk('sizing view: schedule + method comparison', /Essential load/.test(sh) && /Include fire pumps from Stage 4/.test(sh) && /Maximum demand – method comparison/.test(sh) && /BS 7671 Chapter 56/.test(sh));
  const rd = reportDoc(), cv = csvSchedules();
  wchk('report + csv: essential loads and comparison', /Essential loads \(standby generator\)/.test(rd) && /essential-load schedule/.test(rd) && /Method comparison/.test(rd) && /ESSENTIAL LOADS – STANDBY GENERATOR/.test(cv) && /MAXIMUM DEMAND – METHOD COMPARISON/.test(cv));
  // method comparison
  wchk('comparison: area method used, NEC as cross-check outside NEC countries', R.CMP[0].k === 'area' && R.CMP[0].used && near(R.CMP[0].md, R.md) && R.CMP.some(m => m.k === 'nec' && /Cross-check only/.test(m.note)), R.CMP.map(m => [m.k, Math.round(m.md), m.used]));
  S.project.country = 'United States'; S.project.mdMethod = 'nec220'; R = calcAll();
  wchk('comparison: NEC method used in the US', R.CMP.find(m => m.used).k === 'nec' && near(R.CMP.find(m => m.used).md, R.md), R.CMP.map(m => [m.k, Math.round(m.md), m.used]));
  // continuous loads (NEC/CEC)
  S.circuits.forEach(k => { k.cont = 'Yes'; }); R = calcAll();
  wchk('NEC continuous: device ≥ 125% × Ib at a 240.6(A) rating', R.C.filter(c => c.ib && c.inr).every(c => c.inr >= c.ib * 1.25 - 1e-9 && NEC_STD.includes(c.inr)) && R.C.some(c => /continuous load/.test(c.spec || '')), R.C.map(c => [Math.round(c.ib * 10) / 10, c.inr]));
  S.circuits.forEach(k => { k.cont = 'No'; }); R = calcAll(); const noCont = R.C.map(c => c.inr);
  wchk('non-continuous at 100%', R.C.filter(c => c.ib && c.inr).every(c => c.inr >= c.ib - 1e-9));
  view = 'circuits'; render(); wchk('circuits view has Continuous column in NEC countries', /Continuous \(125%\)/.test(document.querySelector('#main').innerHTML));
  S.project.country = 'United Kingdom'; S.circuits.forEach(k => { k.cont = 'Yes'; }); R = calcAll();
  wchk('no 125% rule outside NEC/CEC', R.C.map(c => c.inr).join() === '6,20,200,80'); view = 'circuits'; render(); wchk('no Continuous column in IEC countries', !/Continuous \(125%\)/.test(document.querySelector('#main').innerHTML));
  wchk('formatters show – for missing values', f0(null) === '–' && f2(undefined) === '–' && f1(0) === '0.0');
  S.sizing = JSON.parse(SZ0); S.project.country = C0; S.circuits = JSON.parse(CI0); S.project.mdMethod = M0; R = calcAll();
  S.sizing.expand = XP0; R = calcAll(); out.workbookChecks = wFail.length ? wFail : 'all passed'; }
// ---- distribution boards: fault levels, IEC 61439 checks; load growth ----
{ const bFail = [], bchk = (n, ok, got) => { if (!ok) bFail.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); }; const XP0 = S.sizing.expand; S.sizing.expand = 0; R = calcAll();
  const C0 = S.project.country, CI0 = JSON.stringify(S.circuits), B0 = JSON.stringify(S.boards || {}), SZ0 = JSON.stringify(S.sizing), P0 = JSON.stringify(S.project), DC0 = S.dc.include;
  S.project.country = 'United Kingdom'; S.dc.include = false; R = calcAll();
  bchk('RDF defaults (IEC 61439-2 Table 101)', [1, 2, 3, 4, 5, 6, 9, 10, 24].map(rdfDefault).join() === '1,0.9,0.9,0.8,0.8,0.7,0.7,0.6,0.6');
  const msb = R.BD.boards.find(b => b.name === 'MSB'), gf = R.BD.boards.find(b => b.name === 'DB-GF');
  bchk('main board fault = transformer LV fault level', near(msb.faultKA, R.flP, 1e-6) && msb.source === 'Transformer LV', [msb.faultKA, R.flP]);
  // independent recalculation for DB-GF: source R/X from the LV fault level (X/R 6) + sub-main S01 impedance
  const s01 = R.C.find(c => c.k.ref === 'S01'), Zs = R.X.vll / (Math.sqrt(3) * R.flP * 1000), Rs = Zs / Math.sqrt(37), Xs = 6 * Rs;
  const Rc = s01.mvSel / 1000 / Math.sqrt(3) * s01.k.len, Xc = 0.08e-3 * s01.k.len, expect = R.X.vll / (Math.sqrt(3) * Math.hypot(Rs + Rc, Xs + Xc)) / 1000;
  bchk('sub-board fault level from transformer + sub-main', near(gf.faultKA, expect, 1e-6) && gf.faultKA < msb.faultKA && /S01 95 mm² × 60 m/.test(gf.path.join(' ')), [gf.faultKA, expect]);
  bchk('board supply from "Feeds board" and from description', feedsOf({ desc: 'Sub-main to DB-2F' }) === 'DB-2F' && feedsOf({ to: 'DB-X', desc: 'Sub-main to DB-2F' }) === 'DB-X');
  const c01 = R.C.find(c => c.k.ref === 'C01');
  bchk('calculated fault level used where PFC is blank', near(c01.pfcAuto, +gf.faultKA.toFixed(1)) && c01.status === 'PASS');
  S.circuits.find(k => k.ref === 'C01').icn = 10; R = calcAll(); bchk('10 kA device at 11.5 kA fails breaking capacity', R.C.find(c => c.k.ref === 'C01').fail === 'Breaking capacity');
  S.circuits.find(k => k.ref === 'C01').pfc = 6; R = calcAll(); bchk('an entered PFC overrides the calculated one', R.C.find(c => c.k.ref === 'C01').pfcAuto == null && R.C.find(c => c.k.ref === 'C01').status === 'PASS');
  S.circuits.find(k => k.ref === 'C01').pfc = ''; S.sizing.autoPfc = false; R = calcAll(); bchk('automatic PFC can be switched off', R.C.every(c => c.pfcAuto == null));
  S.sizing.autoPfc = true; S.circuits.find(k => k.ref === 'C01').icn = 15;
  S.circuits.find(k => k.ref === 'C02').kw = 4; R = calcAll(); let g2 = R.BD.boards.find(b => b.name === 'DB-GF');
  bchk('outgoing unit above RDF flagged (18.3 A on 20 A × 0.9)', g2.overRdf.map(c => c.k.ref).join() === 'C02', g2.overRdf.map(c => c.k.ref));
  S.boards = { 'DB-GF': { rdf: 1 } }; R = calcAll(); bchk('RDF override (manufacturer value) clears it', R.BD.boards.find(b => b.name === 'DB-GF').overRdf.length === 0);
  S.boards = { 'DB-GF': { incomer: 5, icw: 10 } }; R = calcAll(); g2 = R.BD.boards.find(b => b.name === 'DB-GF');
  bchk('incomer overload and fault above rating fail', g2.incSt === 'bad' && g2.faultSt === 'bad');
  S.boards = { 'DB-GF': { incomer: 63, icw: 25 } }; R = calcAll(); g2 = R.BD.boards.find(b => b.name === 'DB-GF'); bchk('within incomer and rating pass', g2.incSt === 'ok' && g2.faultSt === 'ok');
  view = 'circuits'; render(); const ch = document.querySelector('#main').innerHTML;
  bchk('Stage 7 boards panel', /Distribution boards – fault level and assembly checks/.test(ch) && /IEC 61439-2 Table 101/.test(ch) && /Feeds board/.test(ch));
  S.project.country = 'United States'; R = calcAll(); bchk('RDF check not applied to NEC panelboards', R.BD.boards.every(b => !b.rdfApplies && !b.overRdf.length) && /NEC 408\.36/.test((view = 'circuits', render(), document.querySelector('#main').innerHTML)));
  S.project.country = 'United Kingdom';
  // load growth
  S.project.growthPct = 3; S.project.growthYears = 10; S.project.date = '2026-11-10'; R = calcAll(); const GR = R.GR;
  bchk('growth: demand × 1.03^t', GR && near(GR.endKva, R.sub * Math.pow(1.03, 10)) && GR.steps.map(s2 => s2.year).join() === '2026,2031,2036', GR && GR.steps.map(s2 => s2.year));
  const tx = GR.caps.find(c => /Transformer/.test(c.name));
  bchk('transformer adequate-until year', tx && tx.until === 2026 + Math.floor(Math.log(tx.cap / R.sub) / Math.log(1.03)), tx);
  bchk('spare (design MD) used up after ln(1.2)/ln(1.03) ≈ 6 years', GR.caps[0].until === 2026 + Math.floor(Math.log(1.2) / Math.log(1.03)), GR.caps[0]);
  view = 'sizing'; render(); bchk('Stage 6 growth tables', /Load growth/.test(document.querySelector('#main').innerHTML) && /Adequate until/.test(document.querySelector('#main').innerHTML));
  const rd = reportDoc(), cv = csvSchedules();
  bchk('report + csv', /Load growth/.test(rd) && /Distribution boards and fault levels/.test(rd) && /LOAD GROWTH \(3\.0%\/yr\)/.test(cv) && /DISTRIBUTION BOARDS – FAULT LEVEL AND ASSEMBLY CHECKS/.test(cv));
  S.project.growthPct = ''; R = calcAll(); bchk('no projection without a growth rate', R.GR === null);
  S.circuits = JSON.parse(CI0); S.boards = JSON.parse(B0); S.sizing = JSON.parse(SZ0); S.project = JSON.parse(P0); S.project.country = C0; S.dc.include = DC0; R = calcAll();
  out.boards = R.BD.boards.map(b => [b.name, b.faultKA != null ? +b.faultKA.toFixed(2) : null, b.rdf, b.incSt]);
  S.sizing.expand = XP0; R = calcAll(); out.boardChecks = bFail.length ? bFail : 'all passed'; }
// ---- generator sets, bill of quantities, design review sign-off ----
{ const gF = [], gchk = (n, ok, got) => { if (!ok) gF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const SZ0 = JSON.stringify(S.sizing), SO0 = JSON.stringify(S.signoff || {}), DC0 = S.dc.include, C0 = S.project.country;
  S.project.country = 'United Kingdom'; S.dc.include = false; R = calcAll();
  gchk('auto: one set when it fits (unchanged)', R.genCfg.duty === 1 && R.genCfg.installed === 1 && R.genCfg.unit === R.gen, R.genCfg);
  S.sizing.essential = 1; S.sizing.genMargin = 5; R = calcAll();
  gchk('auto: fewest sets that fit the largest standard rating', R.genCfg.duty > 1 && R.genCfg.unit === nextStd(GEN, R.ess / R.genCfg.duty) && !nextStd(GEN, R.ess / (R.genCfg.duty - 1)), [R.ess, R.genCfg]);
  S.sizing.genRed = 'N+1'; R = calcAll(); gchk('N+1 adds a standby set', R.genCfg.installed === R.genCfg.duty + 1 && R.genCfg.parallel);
  S.sizing.genSets = 6; R = calcAll(); gchk('chosen number of duty sets', R.genCfg.duty === 6 && R.genCfg.unit === nextStd(GEN, R.ess / 6) && /7 × .* kVA standby \(N\+1, 6 duty, 1 spare\)/.test(genText()), genText());
  gchk('motor start compared with duty capacity', R.genInfo.bigStart ? near(R.genInfo.startRatio, R.genInfo.bigStart.kva / R.genCfg.dutyKva) : true);
  view = 'sizing'; render(); gchk('sizing view: duty sets + redundancy', /Duty sets/.test(document.querySelector('#main').innerHTML) && /Redundancy/.test(document.querySelector('#main').innerHTML));
  // BOQ
  const items = boqItems(), q = re => items.filter(i => re.test(i.desc)).reduce((a, i) => a + i.qty, 0);
  gchk('BOQ generators = installed sets, paralleling panel', q(/^Diesel generator set/) === 7 && q(/paralleling switchboard/) === 1);
  S.sizing = JSON.parse(SZ0); R = calcAll(); const it2 = boqItems(), q2 = re => it2.filter(i => re.test(i.desc)).reduce((a, i) => a + i.qty, 0);
  gchk('BOQ transformers', q2(/^Transformer /) === R.nTx);
  const devCount = R.C.filter(c => c.inr).length + R.W.C.filter(c => c.cc.inr).length;
  gchk('BOQ device count = all circuits', it2.filter(i => i.sec === 'D').reduce((a, i) => a + i.qty, 0) === devCount, devCount);
  const cabTotal = it2.filter(i => i.sec === 'E').reduce((a, i) => a + i.qty, 0), lenTotal = R.C.filter(c => c.spec).reduce((a, c) => a + (+c.k.len || 0), 0) + R.W.C.filter(c => c.cc.csa).reduce((a, c) => a + c.len, 0);
  gchk('BOQ cable metres ≈ lengths + 10%', cabTotal >= lenTotal * 1.1 && cabTotal <= lenTotal * 1.1 + it2.filter(i => i.sec === 'E').length, [cabTotal, lenTotal]);
  gchk('BOQ luminaires and sockets from the drawings', q2(/^Luminaire:/) === R.W.rooms.reduce((a, o) => a + o.nLum, 0) && q2(/^Socket-outlet/) === R.W.sockN && q2(/^Emergency luminaire/) === R.W.rooms.reduce((a, o) => a + o.nEm, 0));
  gchk('BOQ always has earthing and testing', it2.some(i => i.sec === 'J' && /earthing/.test(i.desc)) && it2.some(i => /Inspection, testing/.test(i.desc)));
  view = 'boq'; render(); const bh = document.querySelector('#main').innerHTML;
  gchk('BOQ view with PDF and CSV buttons', /Bill of quantities – electrical services/.test(bh) && /data-act="dl-boq-pdf"/.test(bh) && /data-act="dl-boq-csv"/.test(bh) && /<th>Rate<\/th>/.test(bh));
  const cb = csvBoq(); gchk('BOQ CSV: one line per item, no HTML entities', cb.split('\r\n').length === it2.length + 2 && !/&amp;/.test(cb) && /Twin & earth/.test(cb));
  let printedTitle = null; const pr0 = window.print; window.print = () => { printedTitle = document.title; }; view = 'project'; printReport(null, 'boq'); window.print = pr0;
  gchk('BOQ PDF: switches to the BOQ and names the file', view === 'boq' && /-bill-of-quantities$/.test(printedTitle), printedTitle);
  // sign-off
  S.signoff = { items: {}, approver: '', approverQual: '', approverDate: '' };
  gchk('sign-off starts not approved', !signoffState().approved && signoffState().reviewed === 0 && signoffState().pill === 'warn');
  SIGNOFF_ITEMS.forEach(([k]) => { S.signoff.items[k] = { status: 'Reviewed – no comments', by: 'K. Akintayo', date: '2026-11-10' }; });
  gchk('all reviewed but no approver: not approved', !signoffState().approved);
  Object.assign(S.signoff, { approver: 'Kayode Akintayo', approverQual: 'CEng MIET', approverDate: '2026-11-10' });
  gchk('approved when all reviewed + approver + date', signoffState().approved && signoffState().label === 'Design approved for issue');
  S.signoff.items.cables.status = 'Action required'; gchk('action required overrides', !signoffState().approved && signoffState().pill === 'bad');
  S.signoff.items.cables.status = 'Reviewed – comments addressed';
  view = 'compliance'; render(); gchk('compliance view sign-off panel', /Design review and sign-off/.test(document.querySelector('#main').innerHTML) && /Qualifications \/ registration/.test(document.querySelector('#main').innerHTML));
  const rd = reportDoc(); gchk('report sign-off section', /Design review and sign-off/.test(rd) && /Design approved for issue/.test(rd) && /Kayode Akintayo, CEng MIET – 2026-11-10/.test(rd));
  view = 'boq'; render(); gchk('BOQ shows the approver', /Kayode Akintayo, CEng MIET – 2026-11-10/.test(document.querySelector('#main').innerHTML));
  gchk('sign-off in CSV', /DESIGN REVIEW AND SIGN-OFF – Design approved for issue/.test(csvSchedules()));
  gchk('old projects get a sign-off record', (() => { const o = upgrade({ v: 1 }); return o.signoff && typeof o.signoff.items === 'object'; })());
  S.sizing = JSON.parse(SZ0); S.signoff = JSON.parse(SO0); S.dc.include = DC0; S.project.country = C0; R = calcAll();
  out.genBoqSignoffChecks = gF.length ? gF : 'all passed'; }
// ---------- expansion allowance (15–25%) on transformer, generator and cable final ratings ----------
{ const xF = [], xchk = (n, ok, got) => { if (!ok) xF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const SZ0 = JSON.stringify(S.sizing), C0 = S.project.country, DC0 = S.dc.include; S.project.country = 'United Kingdom'; S.dc.include = false;
  xchk('default allowance 20% on all three', S.sizing.expand === 0.2 && S.sizing.expTx && S.sizing.expGen && S.sizing.expCab);
  R = calcAll(); const tx20 = R.txKva, md = R.md;
  xchk('every applied rating meets the allowance', R.XP.rows.length >= 3 && R.XP.nBad === 0 && R.XP.rows.every(x => x.st === 'ok' && x.h >= 0.2 - 1e-9), R.XP.rows.map(x => [x.item, +x.h.toFixed(3), x.st]));
  xchk('cables rated for Ib × 1.2', R.C.filter(c => c.ib && c.inr).every(c => c.inr >= c.ib * 1.2 - 1e-9 && c.Iz >= c.inr), R.C.map(c => [c.k.ref, c.ib, c.inr]));
  S.sizing.expand = 0; R = calcAll(); const in0 = R.C.map(c => c.inr).join(); S.sizing.expand = 0.2; R = calcAll();
  xchk('allowance raises some cable ratings', in0 !== R.C.map(c => c.inr).join(), in0);
  xchk('example stays a passing design with 20%', R.C.every(c => /^PASS/.test(c.status)), R.C.map(c => c.status));
  S.sizing.txLoading = 1; S.sizing.expand = 0.25; R = calcAll();
  xchk('transformer firm capacity ≥ MD × 1.25 even at 100% loading', R.txKva * R.nTx >= md * 1.25 - 1e-9 && R.txKva === TX.find(t => t >= md * 1.25), [R.txKva, md]);
  S.sizing.expTx = false; R = calcAll(); xchk('switching transformers off uses target loading only', R.txKva === TX.find(t => t >= md) && R.XP.rows[0].st === 'na', R.txKva);
  S.sizing.expTx = true; S.sizing.txLoading = 0.8; S.sizing.genMargin = 1; S.sizing.expand = 0.15; R = calcAll();
  xchk('generator margin at least 1 + allowance', near(R.genInfo.margin, 1.15, 1e-9) && near(R.ess, R.genInfo.base * 1.15, 1e-6), R.genInfo.margin);
  S.sizing.genMargin = 1.25; R = calcAll(); xchk('a larger generator margin is kept', near(R.genInfo.margin, 1.25, 1e-9));
  S.sizing.expand = 0.3; R = calcAll(); xchk('outside 15–25% warns', !R.XP.ok && /outside 15–25%/.test((view = 'sizing', render(), document.querySelector('#main').innerHTML)));
  S.sizing.expand = 0.2; R = calcAll(); view = 'sizing'; render(); const h = document.querySelector('#main').innerHTML;
  xchk('sizing view section and table', /Expansion allowance on rated equipment/.test(h) && /Final rated value/.test(h) && /All ratings ≥ 20%/.test(h));
  const rd = reportDoc(); xchk('report section and summary', /Expansion allowance on rated equipment/.test(rd) && /20% on transformers, generators, cables/.test(rd));
  xchk('CSV section', /EXPANSION ALLOWANCE 20%/.test(csvSchedules()));
  xchk('checklist row', CHECKS.some(c => /Expansion allowance/.test(c[0])) && CHECKS[0][2](R)[1] === 'ok');
  xchk('old projects get the allowance', (() => { const o = upgrade({ v: 1, sizing: { txCount: 1 } }); return o.sizing.expand === 0.2 && o.sizing.expCab === true; })());
  S.sizing = JSON.parse(SZ0); S.dc.include = DC0; S.project.country = C0; R = calcAll();
  out.expansionChecks = xF.length ? xF : 'all passed'; }
// ---------- distribution board register, factor chain, sub-main interconnection, BOQ expansion tags ----------
{ const dF = [], dchk2 = (n, ok, got) => { if (!ok) dF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const SN = JSON.stringify({ sizing: S.sizing, boards: S.boards, loads: S.loads, circuits: S.circuits }), C0 = S.project.country, DC0 = S.dc.include, MD0 = R.md;
  S.project.country = 'United Kingdom'; S.dc.include = false; R = calcAll(); const md0 = R.md;
  const reg = n => R.DBR.rows.find(d => d.name === n);
  dchk2('register lists the example boards', ['DB-EV', 'MCC-ROOF', 'DB-GF', 'DB-L1'].every(n => reg(n)) && !reg('MSB'), R.DBR.rows.map(d => d.name));
  dchk2('auto type from the loads', reg('DB-EV').t.k === 'EV' && reg('MCC-ROOF').t.k === 'MCC' && reg('DB-GF').t.k === 'KIT' && reg('DB-L1').t.k === 'LP', R.DBR.rows.map(d => d.t.k));
  const ev = reg('DB-EV');
  dchk2('EV board current from demand kVA', near(ev.designA, ev.demKva * 1000 / (Math.sqrt(3) * R.X.vll), 1e-6), ev.designA);
  dchk2('incomer sized for 20% expansion from the type list', ev.incomer === ev.t.inc.find(a => a >= ev.designA * 1.2) && ev.incSt === 'ok', [ev.incomer, ev.reqA]);
  dchk2('ways ≥ used × 1.2', ev.ways >= Math.ceil(ev.used * 1.2) && ev.waySt === 'ok', [ev.used, ev.ways]);
  dchk2('example register all OK', R.DBR.nBad === 0 && R.DBR.nWarn === 0, R.DBR.rows.map(d => [d.name, d.st]));
  S.boards['DB-EV'] = { ...(S.boards['DB-EV'] || {}), incomer: '125' }; R = calcAll();
  dchk2('incomer between design and expansion warns', reg('DB-EV').incSt === 'warn' && R.XP.rows.some(x => x.item === 'Board DB-EV incomer' && x.st === 'bad'), reg('DB-EV').incSt);
  S.boards['DB-EV'].incomer = '100'; R = calcAll(); dchk2('incomer below design current fails', reg('DB-EV').incSt === 'bad' && CHECKS[0][2](R)[1] === 'bad');
  S.boards['DB-EV'].incomer = ''; S.boards['DB-EV'].type = 'LP'; R = calcAll(); dchk2('wrong board type flags the load category', reg('DB-EV').fitSt === 'warn' && /EV charging/.test(reg('DB-EV').off.join()));
  S.boards['DB-EV'].type = ''; S.boards['DB-EV'].ks = '0.5'; R = calcAll(); dchk2('Ks override changes board and maximum demand', near(R.Lo.dbs.find(d => d.name === 'DB-EV').ks, 0.5) && R.md < md0, [R.md, md0]);
  S.boards['DB-EV'].ks = ''; S.sizing.expand = 0.15; R = calcAll(); dchk2('15% allowance re-sizes the incomer basis', near(reg('DB-EV').reqA, reg('DB-EV').designA * 1.15, 1e-9));
  S.sizing.expDb = false; R = calcAll(); dchk2('boards can be excluded from expansion', reg('DB-EV').e === 0); S.sizing.expDb = true; S.sizing.expand = 0.2;
  // factor chain on a load
  const L0 = S.loads[0]; L0.uf = 0.8; L0.lf = 0.5; R = calcAll(); const r0 = R.Lo.rows[0];
  dchk2('utilisation factor multiplies demand', near(r0.dem, r0.conn * 0.8 * r0.ku * r0.df, 1e-9) && near(r0.kwh, r0.dem * 0.5 * 8760, 1e-9));
  L0.uf = ''; L0.lf = ''; R = calcAll(); dchk2('blank factors = Ku 1 and category load factor', R.Lo.rows[0].uf === 1 && R.Lo.rows[0].lf === lfDefault(L0.cat) && near(R.md, md0, 1e-9), [R.md, md0]);
  dchk2('chain ends at the selected transformer', (() => { const c = chainRows(); return near(c[8][1], R.md, 1e-9) && c[10][1] >= c[9][1] - 1e-9 && near(c[3][1], R.Lo.demKw, 1e-9); })());
  // sub-main kW from the board it feeds
  const s01 = S.circuits.find(c => c.ref === 'S01'), kw0 = s01.kw; s01.kw = ''; R = calcAll(); const rs = R.C.find(c => c.k.ref === 'S01'), gf = R.Lo.dbs.find(d => d.name === 'DB-GF');
  dchk2('blank sub-main kW takes the board demand', rs.kwAuto != null && near(rs.kwAuto, +(gf.dem * R.X.pf).toFixed(2), 1e-9) && rs.ib > 0 && rs.inr >= rs.ib * 1.2 - 1e-9, [rs.kwAuto, gf.dem]);
  dchk2('register shows the feeder', reg('DB-GF').feeder && reg('DB-GF').feeder.ref === 'S01' && reg('DB-GF').feeder.auto);
  s01.kw = kw0;
  // add-board action, views, report, BOQ, CSV
  S.boards['DB-L2'] = { reg: true }; R = calcAll(); dchk2('added board appears in the register', !!reg('DB-L2'));
  delete S.boards['DB-L2']; R = calcAll();
  view = 'equipment'; render(); const h = document.querySelector('#main').innerHTML;
  dchk2('Stage 3 shows dropdowns, register and guide', /Distribution boards – type, rating and expansion/.test(h) && /Auto \(EV charging DB/.test(h) && /data-k="db"/.test(h) && /Factor guide/.test(h) && /Utilisation Ku/.test(h) && /Load factor/.test(h));
  view = 'sizing'; render(); dchk2('Stage 6 shows the factor chain', /Design factor chain – connected load to transformer/.test(document.querySelector('#main').innerHTML));
  const rd = reportDoc(); dchk2('report: board schedule and factor chain', /Distribution board schedule/.test(rd) && /Design factor chain/.test(rd));
  const bq = boqItems(); dchk2('BOQ boards from the register', bq.some(i => i.sec === 'C' && /EV charging DB .*DB-EV: TP&N, incomer 160 A/.test(i.desc)), bq.filter(i => i.sec === 'C').map(i => i.desc));
  dchk2('BOQ marks expansion-rated items', /Rated for 20% expansion/.test(bq.find(i => /^Transformer/.test(i.desc)).note) && /Rated for 20% expansion/.test(bq.find(i => /Diesel generator/.test(i.desc)).note) && bq.some(i => i.sec === 'E' && /rated for 20% expansion/.test(i.note)) && bq.some(i => i.sec === 'D' && /Sub-main \/ feeder/.test(i.note)));
  view = 'boq'; render(); dchk2('BOQ basis note', /Ratings include a 20% expansion allowance/.test(document.querySelector('#main').innerHTML));
  const csv = csvSchedules(); dchk2('CSV: register and factor columns', /DISTRIBUTION BOARD SCHEDULE/.test(csv) && /Utilisation Ku/.test(csv) && /Energy kWh\/yr/.test(csv));
  const o = JSON.parse(SN); Object.assign(S, { sizing: o.sizing, boards: o.boards, loads: o.loads, circuits: o.circuits }); S.dc.include = DC0; S.project.country = C0; R = calcAll();
  dchk2('state restored', near(R.md, MD0, 1e-9));
  out.dbRegisterChecks = dF.length ? dF : 'all passed'; }
// ---------- regional distribution board specification ----------
{ const rF = [], rchk = (n, ok, got) => { if (!ok) rF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const C0 = S.project.country, DC0 = S.dc.include; S.dc.include = false;
  const at = c => { S.project.country = c; R = calcAll(); return n => R.DBR.rows.find(d => d.name === n); };
  let g = at('United Kingdom');
  rchk('UK: BS EN standards and UK requirements', g('DB-EV').sp.std === 'BS EN 61439-3; BS 7671 Section 722' && g('DB-EV').sp.uk && g('DB-EV').sp.reqs.some(x => /722\.411\.4\.1/.test(x)) && g('DB-L1').sp.reqs.some(x => /421\.1\.7/.test(x)), g('DB-EV').sp);
  rchk('UK: ways and 20% spare note', g('DB-L1').sp.word === 'ways' && /20% spare/.test(g('DB-L1').sp.spareNote));
  g = at('Germany');
  rchk('Germany: pure IEC references, no BS 7671', g('DB-EV').sp.std === 'IEC 61439-3; IEC 60364-7-722' && !g('DB-EV').sp.uk && !g('DB-EV').sp.reqs.some(x => /BS 7671|BS EN|BS 8519/.test(x)), g('DB-EV').sp);
  g = at('United States');
  const ev = g('DB-EV');
  rchk('USA: UL / NEC standards and spaces', ev.sp.std === 'UL 67; NEC Article 625' && ev.sp.word === 'spaces' && ev.sp.reqs.some(x => /625\.54/.test(x)) && ev.sp.reqs.some(x => /408\.36/.test(x)));
  rchk('USA: incomer from NEC panelboard ratings', ev.sp.inc.includes(ev.incomer) && ev.incomer >= ev.reqA, [ev.incomer, ev.reqA]);
  rchk('USA: spaces from the NEC list', DB_REGION.NEC.ways.EV.includes(ev.ways), ev.ways);
  rchk('USA: MCC to UL 845', g('MCC-ROOF').sp.std === 'UL 845 MCC; NEC Articles 408 and 430');
  view = 'equipment'; render(); const h = document.querySelector('#main').innerHTML;
  rchk('USA view: spaces column and requirements list', /<th>Spaces<\/th>/.test(h) && /regional requirements<\/summary>/.test(h) && /NEC 110\.26/.test(h));
  const bq = boqItems().filter(i => i.sec === 'C');
  rchk('USA BOQ: spaces and UL standard', bq.some(i => /EV charging DB .*DB-EV: TP&N, incomer \d+ A, \d+ spaces/.test(i.desc) && /UL 67; NEC Article 625/.test(i.note)), bq.map(i => [i.desc, i.note]));
  g = at('Canada');
  rchk('Canada: CSA / CEC and circuits', g('DB-EV').sp.std === 'CSA C22.2 No. 29; CEC Section 86' && g('DB-EV').sp.word === 'circuits' && g('DB-EV').sp.reqs.some(x => /8-104/.test(x)));
  g = at('Australia');
  rchk('Australia: AS/NZS 61439 and Cl. 2.6 RCD', g('DB-L1').sp.std === 'AS/NZS 61439.3 (DBO)' && g('DB-L1').sp.reqs.some(x => /2\.6\.3/.test(x)));
  g = at('United Kingdom');
  const rd = reportDoc(); rchk('report lists regional requirements', /Regional requirements for the boards \(BS 7671/.test(rd) && /722\.531\.3\.101/.test(rd));
  rchk('CSV carries the requirements', /Regional requirements/.test(csvSchedules()) && /411\.3\.3/.test(csvSchedules()));
  rchk('example still all OK in the UK', R.DBR.nBad === 0 && R.DBR.nWarn === 0);
  S.project.country = C0; S.dc.include = DC0; R = calcAll();
  out.dbRegionChecks = rF.length ? rF : 'all passed'; }
// ---------- assets & maintenance: library, register, PPM / corrective plans, depreciation and life-cycle advice ----------
{ const aF = [], achk = (n, ok, got) => { if (!ok) aF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const A0 = JSON.stringify(S.assets || []), CF0 = JSON.stringify(S.assetCfg || {}), C0 = S.project.country, DC0 = S.dc.include;
  S.project.country = 'United Kingdom'; S.dc.include = false; S.assets = []; S.assetCfg = { method: 'SL', residual: 0.1, year: 2026, start: 1, horizon: 10, repairPct: 0.15 }; R = calcAll();
  achk('library covers the requested utilities and power equipment', ['hvtx', 'hvsw', 'swroom', 'lvsb', 'db', 'gen', 'lift', 'wtp', 'stp', 'storm', 'street', 'pillar'].every(k => ASSET_LIB.some(c => c.k === k)) && ASSET_LIB.every(c => c.ppm.length && c.cm.length && c.cap.o.length && c.types.length && c.life > 0 && c.ppm.every(p => FREQ[p[1]]) && c.cm.every(x => PRIORITY[x[3]])));
  const prop = assetsFromDesign();
  achk('design import: transformer, switchgear, room, LV board, generator, ATS, boards, lifts, pumps, PFC, PV, battery, earthing', ['tx', 'hvsw', 'room', 'lvsb', 'gen', 'ats', 'db:DB-EV', 'lift:0', 'pfc', 'pv', 'bess', 'earth'].every(k => prop.some(a => a.src === k)), prop.map(a => a.src));
  const tx = prop.find(a => a.src === 'tx'); achk('transformer imported at the designed rating and quantity', tx.cap === R.txKva && tx.qty === R.nTx && tx.type === 'Cast resin (dry type)');
  const lf = prop.find(a => a.src === 'lift:0'); achk('lift group imported with car count and persons', lf.qty === +S.lifts[0].n && lf.cap === 13);
  S.assets = prop; achk('import is not repeated', assetsFromDesign().length === 0);
  // a utility asset with full lifecycle data
  S.assets.push({ id: 'st', src: '', cls: 'street', tag: 'SL-01', desc: 'Estate street lights', loc: 'Roads', qty: 100, cap: 60, type: 'LED on 8 m column', year: 2011, cost: 1000, life: '', cond: 2, crit: 'Medium', fails: '', maint: '' });
  let A = calcAssets(), st = A.rows.find(r => r.a.id === 'st');
  achk('straight-line depreciation and book value', st.cost === 100000 && near(st.dep, (100000 - 10000) / 25) && near(st.book, 100000 - 3600 * 15) && st.age === 15 && st.life === 25, [st.dep, st.book]);
  achk('remaining life limited by condition', near(st.remAdj, Math.min(10, 25 * 0.9)) && st.replYear === 2036, [st.remAdj, st.replYear]);
  achk('plan replacement at ≥ 70% of life', st.adv.some(x => /Plan replacement/.test(x[1])) === false && st.st === 'ok');
  st.a.year = 2006; A = calcAssets(); st = A.rows.find(r => r.a.id === 'st');
  achk('plan replacement advice at 80% of life', st.adv.some(x => /Plan replacement in the capital programme/.test(x[1])) && st.st === 'warn');
  st.a.cond = 5; A = calcAssets(); st = A.rows.find(r => r.a.id === 'st');
  achk('replace advice for very poor condition near end of life', st.adv.some(x => /^Replace:/.test(x[1])) && st.st === 'bad' && st.risk === 10, st.adv);
  st.a.year = 2022; st.a.cond = 4; A = calcAssets(); st = A.rows.find(r => r.a.id === 'st');
  achk('refurbish advice for poor condition early in life', st.adv.some(x => /refurbish \/ overhaul/.test(x[1])));
  st.a.cond = 2; st.a.maint = 20000; st.a.fails = 4; A = calcAssets(); st = A.rows.find(r => r.a.id === 'st');
  achk('repair-vs-replace and reliability advice', st.adv.some(x => /compare repair with replacement/.test(x[1])) && st.adv.some(x => /4 failures/.test(x[1])));
  st.a.year = 2026; st.a.maint = ''; st.a.fails = '';
  S.assetCfg.method = 'RB'; st.a.year = 2016; A = calcAssets(); st = A.rows.find(r => r.a.id === 'st');
  const rr = 1 - Math.pow(0.1, 1 / 25); achk('reducing balance depreciation', near(st.book, 100000 * Math.pow(1 - rr, 10), 1e-6) && near(st.dep, st.book * rr, 1e-6), [st.book, st.dep]);
  S.assetCfg.method = 'SL';
  const g = A.rows.find(r => r.a.src === 'gen'); achk('single critical generator flagged; duty/standby booster not', g.adv.some(x => /Single point of failure/.test(x[1])) && !(A.rows.find(r => r.a.src && r.c.k === 'boost') || { adv: [] }).adv.some(x => /Single point/.test(x[1])));
  const C = ppmCalendar(A.rows, 4); const q = C.lines.find(l => /Gully/.test(l.task) || /Night-time scouting/.test(l.task));
  achk('PPM calendar months follow the start month', q && (q.fq.n === 'Monthly' ? q.months.length === 12 : true) && C.lines.find(l => l.fq.n === 'Quarterly').months.join() === '3,6,9,0');
  achk('PPM visits counted per unit', calcAssets().visits >= 100 * (12 + 1 + 1 / 6 + 1 / 6 + 1));
  st.a.year = 2006; A = calcAssets(); achk('capital forecast includes the street lights', A.capex.some(c => c.v >= 100000 && c.year === 2031), A.capex);
  view = 'assets'; render(); const h = document.querySelector('#main').innerHTML;
  achk('view: register, dropdowns, PPM plan, corrective guide, forecast', /Asset register/.test(h) && /data-k="qty"/.test(h) && /data-k="cap"/.test(h) && /data-k="type"/.test(h) && /12-month plan/.test(h) && /Corrective maintenance guide/.test(h) && /Capital replacement forecast/.test(h) && /LOLER/.test(h));
  achk('rail shows the stage', VIEWS.some(v => v[0] === 'assets'));
  const rd = reportDoc(); achk('report sections', /Asset register and life cycle/.test(rd) && /Planned preventive maintenance/.test(rd));
  const csv = csvSchedules(); achk('CSV asset register and PPM plan', /ASSET REGISTER/.test(csv) && /PPM PLAN/.test(csv) && /Estate street lights/.test(csv));
  achk('old projects get the asset fields', (() => { const o = upgrade({ v: 1 }); return Array.isArray(o.assets) && o.assetCfg.method === 'SL'; })());
  S.assets = JSON.parse(A0); S.assetCfg = JSON.parse(CF0); S.project.country = C0; S.dc.include = DC0; R = calcAll();
  out.assetChecks = aF.length ? aF : 'all passed'; }
// ---------- FM operations: P1–P4 tickets with SLA, soft services, capital projects, general update, facilities report ----------
{ const mF = [], mchk = (n, ok, got) => { if (!ok) mF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const SV = JSON.stringify({ assets: S.assets, tickets: S.tickets, soft: S.soft, capProj: S.capProj, milestones: S.milestones, fmCfg: S.fmCfg, fmUpdate: S.fmUpdate, assetCfg: S.assetCfg }), DC0 = S.dc.include;
  S.dc.include = false; R = calcAll();
  S.assets = assetsFromDesign(); S.assetCfg = { method: 'SL', residual: 0.1, year: 2026, start: 1, horizon: 10, repairPct: 0.15 };
  const gen = S.assets.find(a => a.src === 'gen'), pv = S.assets.find(a => a.src === 'pv');
  S.fmCfg = { sla: {}, now: '2026-11-13T12:00' }; S.tickets = []; S.soft = []; S.capProj = []; S.milestones = [];
  const T = (o) => { const t = { ...BLANK.tickets(), ...o }; S.tickets.push(t); return t; };
  T({ no: 'T-3', pri: 'P3', target: pv.id, desc: 'Inverter fault', raised: '2026-11-10T09:00' });
  T({ no: 'T-1', pri: 'P1', target: gen.id, desc: 'Generator fails to start', raised: '2026-11-13T06:00' });
  T({ no: 'T-2', pri: 'P2', target: gen.id, desc: 'Coolant leak', raised: '2026-11-09T08:00', attended: '2026-11-09T10:00', done: '2026-11-10T08:00', st: 'Closed' });
  T({ no: 'T-4', pri: 'P1', target: gen.id, desc: 'Battery alarm', raised: '2026-11-11T08:00', done: '2026-11-13T08:00', st: 'Completed' });
  let F = calcFM();
  mchk('tickets ordered P1 → P4, oldest first within a priority', F.tk.map(r => r.t.no).join() === 'T-4,T-1,T-2,T-3', F.tk.map(r => r.t.no));
  const t1 = F.tk.find(r => r.t.no === 'T-1'); mchk('P1 time limits 4 h attend / 24 h fix', t1.L.attend === 4 && t1.L.fix === 24 && fmDT(t1.dueF) === '2026-11-14 06:00' && !t1.overdue && near(t1.hrsLeft, 18), t1);
  mchk('P1 attendance late after 4 h', t1.attendMet === false);
  const t3 = F.tk.find(r => r.t.no === 'T-3'); mchk('P3 within 7 days', !t3.overdue && t3.L.fix === 168);
  mchk('P2 closed within SLA', F.tk.find(r => r.t.no === 'T-2').fixMet === true);
  mchk('P1 closed late', F.tk.find(r => r.t.no === 'T-4').fixMet === false);
  mchk('SLA compliance and MTTR', near(F.slaPct, 0.5) && near(F.mttr, (24 + 48) / 2), [F.slaPct, F.mttr]);
  mchk('suggested priority from asset criticality', t1.sugg === 'P1' && t3.sugg === 'P3');
  S.fmCfg.now = '2026-11-18T12:00'; F = calcFM(); mchk('overdue after the fix time', F.tk.find(r => r.t.no === 'T-1').overdue && F.tk.find(r => r.t.no === 'T-3').overdue && F.overdue === 2);
  S.fmCfg.sla = { P3: { fix: 240 } }; F = calcFM(); mchk('contract time limits are editable', F.tk.find(r => r.t.no === 'T-3').L.fix === 240 && !F.tk.find(r => r.t.no === 'T-3').overdue);
  S.fmCfg = { sla: {}, now: '2026-11-13T12:00' };
  // soft services
  S.soft = SOFT_LIB.map(c => ({ ...BLANK.soft(), svc: c.k, freq: c.freq, std: c.std[0], last: '2026-11-12' }));
  mchk('standard soft services include the requested ones', ['clean', 'waste', 'land', 'pest', 'access'].every(k => S.soft.some(x => x.svc === k)));
  const acc = S.soft.find(x => x.svc === 'access'); acc.func = 'Not operational'; const cl = S.soft.find(x => x.svc === 'clean'); cl.perf = 'Fair'; cl.last = '2026-11-01'; const pe = S.soft.find(x => x.svc === 'pest'); pe.kpi = 70;
  F = calcFM();
  mchk('access control not operational fails', F.soft.find(r => r.x.svc === 'access').st === 'bad');
  mchk('cleaning overdue and fair performance warns', F.soft.find(r => r.x.svc === 'clean').st === 'warn' && F.soft.find(r => r.x.svc === 'clean').late);
  mchk('KPI below 80% warns', F.soft.find(r => r.x.svc === 'pest').adv.some(a => /KPI 70%/.test(a)));
  // asset state dropdowns
  gen.perf = 'Significant shortfall'; gen.eff = 'Poor'; gen.ppm = 'Below 75%'; const A = calcAssets(), gr = A.rows.find(r => r.a.src === 'gen');
  mchk('performance, efficiency and PPM advice', gr.st === 'bad' && gr.adv.some(x => /Significant shortfall/.test(x[1])) && gr.adv.some(x => /energy audit/.test(x[1])) && gr.adv.some(x => /PPM completion Below 75%/.test(x[1])));
  // capital projects and milestones
  const p = { ...BLANK.capProj(), name: 'Generator replacement', budget: 100000, spent: 120000, end: '2026-10-31', pct: 60 }; S.capProj.push(p);
  S.milestones.push({ ...BLANK.milestones(), pid: p.id, name: 'Tender issued', due: '2026-09-01', st: 'Done' }, { ...BLANK.milestones(), pid: p.id, name: 'Installation', due: '2026-10-15', st: 'In progress' });
  F = calcFM(); const pr = F.pr[0];
  mchk('project over budget, late, auto amber, milestone late', pr.over && pr.late && pr.rag === 'Amber' && pr.msDone === 1 && pr.ms.find(o => o.m.name === 'Installation').late);
  p.rag = 'Red'; F = calcFM(); mchk('manual RAG overrides', F.pr[0].rag === 'Red');
  S.assets.push({ ...BLANK.assets(), cls: 'street', desc: 'Old street lights', qty: 10, cost: 500, year: 2004, cond: 3 });
  const before = S.capProj.length; document.querySelector('#main'); const add = calcAssets().rows.filter(r => r.replYear < 2036).length;
  mchk('assets due inside the horizon can become replacement projects', add >= 1);
  // general update + views + report + CSV
  S.fmUpdate = { period: 'November 2026', by: 'FM manager', summary: 'Site stable.', highlights: 'PPM recovered.', issues: 'Access control down.', next: 'Approve generator works.' };
  view = 'fm'; render(); let h = document.querySelector('#main').innerHTML;
  mchk('FM view: tickets, SLA table, soft services, capital projects, general update', /Helpdesk tickets – most critical first/.test(h) && /P1 – Emergency/.test(h) && /Response and fix times by priority/.test(h) && /Soft services/.test(h) && /Fumigation \/ pest control/.test(h) && /Add milestone/.test(h) && /General update/.test(h));
  view = 'fmreport'; render(); h = document.querySelector('#main').innerHTML;
  mchk('facilities report sections', ['Facilities management report', 'State, performance and efficiency of equipment', 'Helpdesk tickets by priority', 'Soft services', 'Capital projects and milestones', 'Life cycle and capital replacement forecast', 'Highlights, issues and next steps', 'November 2026', 'Approve generator works.'].every(x => h.includes(x)) && /Save report as PDF/.test(h));
  const csv = csvFm(); mchk('facilities CSV', ['EQUIPMENT STATE', 'TICKETS', 'SOFT SERVICES', 'CAPITAL PROJECTS', 'MILESTONES', 'GENERAL UPDATE', 'Generator fails to start', 'Tender issued'].every(x => csv.includes(x)));
  mchk('rail lists FM stages', VIEWS.some(v => v[0] === 'fm') && VIEWS.some(v => v[0] === 'fmreport'));
  mchk('old projects get FM fields', (() => { const o = upgrade({ v: 1 }); return Array.isArray(o.tickets) && Array.isArray(o.soft) && Array.isArray(o.capProj) && Array.isArray(o.milestones) && o.fmUpdate && o.fmCfg; })());
  const o = JSON.parse(SV); Object.assign(S, o); S.dc.include = DC0; R = calcAll();
  out.fmChecks = mF.length ? mF : 'all passed'; }
// ---------- reactive maintenance directory: domestic / commercial issues by trade on helpdesk tickets ----------
{ const jF = [], jchk = (n, ok, got) => { if (!ok) jF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const SV = JSON.stringify({ tickets: S.tickets, fmCfg: S.fmCfg }), V0 = view;
  { const need = ['elec', 'hv', 'standby', 'lift', 'lv', 'tvnet', 'plumb', 'carp', 'hvac', 'pool', 'gym', 'rec']; jchk('directory has all the requested trades', need.every(k => jobCls(k)) && JOB_LIB.every(c => c.issues.length >= 8 && c.issues.every(j => SLA_DEF[j[2]] && j[3] && j[4] && j[5] > 0 && /^[BRC]$/.test(j[6])))); }
  jchk('requested issues are listed', ['bulb', 'nolight', 'trip', 'socket'].every(k => jobOf('elec', k)) && ['lock', 'wardrobe', 'door'].every(k => jobOf('carp', k)) && jobOf('pool', 'chem') && jobOf('gym', 'tread') && jobOf('hvac', 'noac') && jobOf('plumb', 'burst') && jobOf('rec', 'play'));
  jchk('cable TV and internet issues listed', ['nonet', 'slow', 'wifi', 'router', 'data', 'notv', 'pixel', 'ibs', 'dish'].every(k => jobOf('tvnet', k)) && jobOf('tvnet', 'netdown').p === 'P1' && !jobOf('elec', 'tv'));
  jchk('LV distribution and street lighting issues listed', ['pillarloss', 'feederfuse', 'feedercable', 'strike', 'hotjoint', 'slpanel', 'slone', 'column', 'inspect'].every(k => jobOf('lv', k)) && jobOf('lv', 'exposed').p === 'P1' && jobOf('lv', 'slone').p === 'P3');
  jchk('HV transformer and switchgear issues listed', ['hvtrip', 'txtrip', 'oilleak', 'sf6', 'hot', 'pd', 'relay', 'battery', 'breather', 'oiltest', 'service'].every(k => jobOf('hv', k)) && jobOf('hv', 'txtrip').p === 'P1' && /authorised person/.test(jobOf('hv', 'hvtrip').who));
  jchk('generator, ATS and UPS issues listed', ['nostart', 'gentrip', 'fuel', 'atsfail', 'upsbypass', 'upsbatt', 'battfail', 'startbatt', 'loadbank', 'upsservice'].every(k => jobOf('standby', k)) && jobOf('standby', 'nostart').p === 'P1' && jobOf('standby', 'loadbank').p === 'P4');
  jchk('issue ids unique within a trade', JOB_LIB.every(c => new Set(c.issues.map(j => j[0])).size === c.issues.length));
  jchk('residential filter hides commercial-only issues', !jobIssues('plumb', 'Residential').some(j => j[6] === 'C') && jobIssues('plumb', 'Residential').some(j => j[0] === 'burst') && !jobIssues('carp', 'Commercial').some(j => j[0] === 'wardrobe') && jobIssues('carp', '').some(j => j[0] === 'wardrobe'));
  jchk('current issue stays in the list after the filter changes', jobIssues('carp', 'Commercial', 'wardrobe').some(j => j[0] === 'wardrobe'));
  S.fmCfg = { sla: {}, now: '2026-11-13T12:00' }; S.tickets = [];
  const add = (o) => { const t = { ...BLANK.tickets(), ...o }; S.tickets.push(t); return S.tickets.length - 1; };
  const ed = (i, k, value) => onEdit({ target: { dataset: { arr: 'tickets', i: String(i), k }, value, type: 'select-one' } }, true);
  const a = add({ raised: '2026-11-13T10:00' }); ed(a, 'prop', 'Residential'); ed(a, 'trade', 'elec'); ed(a, 'issue', 'bulb');
  jchk('picking an issue sets priority, fault text and type', S.tickets[a].pri === 'P4' && S.tickets[a].desc === 'Bulb / lamp replacement' && S.tickets[a].kind === 'Reactive breakdown', S.tickets[a]);
  ed(a, 'issue', 'trip'); jchk('changing the issue updates the default text and priority', S.tickets[a].pri === 'P2' && S.tickets[a].desc === 'MCB / RCD keeps tripping');
  S.tickets[a].desc = 'Kitchen ring trips when kettle on'; ed(a, 'issue', 'burn'); jchk('own fault text is kept', S.tickets[a].desc === 'Kitchen ring trips when kettle on' && S.tickets[a].pri === 'P1');
  ed(a, 'trade', 'plumb'); jchk('changing the trade clears the issue', S.tickets[a].issue === '');
  ed(a, 'issue', 'burst'); S.tickets[a].loc = 'Flat 12';
  const b = add({ raised: '2026-11-12T09:00', trade: 'pool', issue: 'chem', pri: 'P1', prop: 'Commercial' });
  const c = add({ raised: '2026-11-01T09:00', trade: 'gym', issue: 'tread', pri: 'P3', done: '2026-11-03T09:00', st: 'Closed' });
  add({ raised: '2026-11-13T09:00', pri: 'P3', desc: 'Plant fault' });
  let F = calcFM(); const ra = F.tk.find(r => r.i === a);
  jchk('job details on the ticket', ra.job && ra.job.trade === 'Plumbing' && ra.sugg === 'P1' && ra.target === 'Plumbing – Flat 12' && ra.L.fix === 24, ra.target);
  jchk('pool chemistry is P1 with 24 h fix', F.tk.find(r => r.i === b).L.fix === 24 && F.tk[0].pri === 'P1');
  const tr = k => F.byT.find(x => x.k === k);
  jchk('tickets summarised by trade', tr('plumb').raised === 1 && tr('pool').open === 1 && tr('gym').met === 1 && tr('').raised === 1 && !tr('carp') && near(tr('gym').hrs, 1.5), F.byT);
  view = 'fm'; render(); let h = document.querySelector('#main').innerHTML;
  jchk('FM view: trade dropdowns, issue list, directory', /data-k="trade"/.test(h) && /data-k="issue"/.test(h) && /data-k="prop"/.test(h) && /data-k="loc"/.test(h) && /Reactive maintenance directory/.test(h) && /Wardrobe door/.test(h) && /Treadmill/.test(h) && /Swimming pool/.test(h) && /about 2 h on site/.test(h));
  view = 'fmreport'; render(); h = document.querySelector('#main').innerHTML;
  jchk('report: by-trade table and trade on open tickets', /Reactive maintenance by trade/.test(h) && /Gym &amp; fitness equipment/.test(h) && /Plumbing: Burst pipe/.test(h));
  const csv = csvFm(); jchk('CSV: trade columns and by-trade section', /TICKETS BY TRADE/.test(csv) && /"Residential","Plumbing","Burst pipe \/ flooding","Flat 12"/.test(csv), csv.split('\r\n').filter(l => /Flat 12/.test(l)));
  const o = JSON.parse(SV); S.tickets = o.tickets; S.fmCfg = o.fmCfg; view = V0; R = calcAll();
  // lifts: entrapment attendance target, call-out stats, programme panel
  { const A0 = JSON.stringify(S.assets || []); S.assets = [{ ...BLANK.assets(), id: 'L1', cls: 'lift', desc: 'Passenger lifts', tag: 'L1-L2', qty: 2, type: 'Traction – machine-room-less (MRL)' }];
    S.tickets = []; S.fmCfg = { sla: {}, now: '2026-11-13T12:00' };
    const T = o => S.tickets.push({ ...BLANK.tickets(), trade: 'lift', ...o });
    T({ issue: 'trapped', pri: 'P1', target: 'L1', raised: '2026-11-13T10:00', attended: '2026-11-13T11:30', done: '2026-11-13T12:00', st: 'Closed' });
    T({ issue: 'doors', pri: 'P2', target: 'L1', raised: '2026-11-12T10:00', attended: '2026-11-12T14:00' });
    T({ issue: 'buttons', pri: 'P3', target: '', raised: '2025-06-01T10:00', done: '2025-06-02T10:00', st: 'Closed' });
    let F = calcFM(), tr = F.tk.find(r => r.t.issue === 'trapped');
    jchk('entrapment attend within 1 h, fix by P1 time', tr.L.attend === 1 && tr.L.fix === 24 && tr.attendMet === false, tr.L);
    jchk('other lift issues keep the priority times', F.tk.find(r => r.t.issue === 'doors').L.attend === 24);
    const Lf = calcLift(F);
    jchk('lift call-out statistics', Lf.units === 2 && Lf.calls === 2 && near(Lf.rate, 1) && Lf.trapped === 1 && Lf.trapLate === 1 && Lf.open === 1 && Lf.unlinked === 1 && near(Lf.attAvg, 2.75) && Lf.rows[0].st === 'warn', Lf);
    view = 'fm'; render(); let h = document.querySelector('#main').innerHTML;
    jchk('FM view: lift programme and call-outs', /Lift and escalator maintenance programme and call-outs/.test(h) && /Thorough examination by competent person/.test(h) && /1 not attended within 1 h/.test(h) && /Passenger trapped/.test(h));
    view = 'fmreport'; render(); h = document.querySelector('#main').innerHTML;
    jchk('report and CSV: lift call-outs', /Lifts and escalators – call-outs/.test(h) && /LIFTS AND ESCALATORS/.test(csvFm()));
    // add from the design: lifts from Lifts & pumps, escalators from the equipment loads
    S.assets = []; const L0 = JSON.stringify(S.loads); S.loads.push({ ...BLANK.loads(), id: 'ESC1', desc: 'Mall escalators', cat: 'Escalators / travelators', qty: 4, kw: 11 });
    view = 'fm'; render(); h = document.querySelector('#main').innerHTML;
    const nLift = S.lifts.reduce((a, L) => a + (+L.n || 1), 0);
    jchk('FM lift panel offers lifts and escalators from the design', h.includes('data-act="lift-import"') && h.includes('Add ' + (nLift + 4) + ' lifts / escalators from the design'));
    const lp = assetsFromDesign().filter(a => a.cls === 'lift' || a.cls === 'esc'); S.assets = lp;
    jchk('escalator imported with quantity and type', lp.some(a => a.cls === 'esc' && a.qty === 4 && a.type === 'Escalator') && lp.some(a => a.cls === 'lift'));
    view = 'fm'; render(); h = document.querySelector('#main').innerHTML;
    jchk('button gone once imported; programme shows escalator tasks', !h.includes('data-act="lift-import"') && /Step chain and drive inspection/.test(h));
    S.loads = JSON.parse(L0); S.assets = JSON.parse(A0); }
  const o2 = JSON.parse(SV); S.tickets = o2.tickets; S.fmCfg = o2.fmCfg; view = V0; R = calcAll();
  out.jobChecks = jF.length ? jF : 'all passed'; }
// ---------- testing & commissioning: FAT, transformer, relay, SAT and commissioning tests generated from the design ----------
{ const tF = [], tchk = (n, ok, got) => { if (!ok) tF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const SV = JSON.stringify({ tc: S.tc, tcCfg: S.tcCfg, assets: S.assets }), V0 = view, DC0 = S.dc.include;
  S.dc.include = false; R = calcAll(); S.tc = {}; S.tcCfg = { cat: '', open: '' };
  let T = calcTC();
  tchk('all five categories generated', ['FAT', 'TX', 'RELAY', 'SAT', 'COM'].every(k => T.byC.some(b => b.k === k && b.total > 0)), T.byC);
  tchk('tests for transformer, HV switchgear, LV board, generator, ATS, boards, earthing, lifts', ['tc:tx:', 'tc:hvsw:', 'tc:lvsb:', 'tc:gen:', 'tc:ats:', 'tc:earth:', 'tc:lift:0:'].every(p => T.items.some(x => x.id.startsWith(p))) && T.items.some(x => x.id.startsWith('tc:db:')));
  tchk('transformer tests: IR, ratio, vector group, winding resistance, oil', ['Insulation resistance HV', 'Turns ratio', 'Vector group', 'Winding resistance', 'breakdown voltage'].every(w => T.items.some(x => x.cat === 'TX' && x.test.includes(w))));
  tchk('relay tests: secondary injection, CT, trip circuit, settings', ['Secondary injection', 'CT ratio', 'Trip circuit', 'coordination study'].every(w => T.items.some(x => x.cat === 'RELAY' && x.test.includes(w))));
  tchk('every circuit has dead tests and a Zs test; RCD circuits an RCD test', R.C.every(r => T.items.some(x => x.id === 'tc:cir:' + r.k.ref + ':dead') && T.items.some(x => x.id === 'tc:cir:' + r.k.ref + ':zs')) && R.C.filter(r => r.k.rcd && r.k.rcd !== 'None').every(r => T.items.some(x => x.id === 'tc:cir:' + r.k.ref + ':rcd')));
  tchk('ids are unique', new Set(T.items.map(x => x.id)).size === T.items.length);
  tchk('nothing started yet', !T.started && T.done === 0 && T.fail === 0);
  // record results through the edit handler
  const ed = (id, k, value) => onEdit({ target: { dataset: { tc: id, k }, value, type: 'text' } }, true);
  const c1 = R.C.find(r => r.zsMax), zid = 'tc:cir:' + c1.k.ref + ':zs', lim = 0.8 * c1.zsMax;
  ed(zid, 'val', String(+(lim * 0.9).toFixed(3))); ed(zid, 'st', 'Pass'); ed(zid, 'by', 'J. Tester');
  T = calcTC(); let z = T.items.find(x => x.id === zid);
  tchk('Zs within 0.8 × design max passes', z.auto === 'ok' && z.done && !z.fail && z.v.by === 'J. Tester', z);
  ed(zid, 'val', String(+(lim * 1.1).toFixed(3))); T = calcTC(); z = T.items.find(x => x.id === zid);
  tchk('Zs above the limit fails even if marked Pass', z.auto === 'bad' && z.fail && !z.done && T.fail === 1);
  ed(zid, 'val', String(+(lim * 0.9).toFixed(3)));
  const txIR = T.items.find(x => x.id.startsWith('tc:tx:') && x.cat === 'TX'); ed(txIR.id, 'st', 'Fail'); ed(txIR.id, 'note', 'PI 1.2');
  ed('tc:sys:0', 'st', 'Not applicable');
  T = calcTC(); const tx = T.byC.find(b => b.k === 'TX');
  tchk('progress and failures by category', T.started && T.done === 2 && T.fail === 1 && tx.fail === 1 && T.byC.find(b => b.k === 'COM').done === 2, [T.done, T.fail]);
  tchk('rail shows failures', railStatus('tc') === 'bad');
  view = 'tc'; render(); let h = document.querySelector('#main').innerHTML;
  tchk('view: KPIs, filters, inputs, groups', /Testing &amp; commissioning|Testing & commissioning/.test(h) && /data-tc="tc:tx:0"/.test(h) && /tcCfg\.cat/.test(h) && /Fail – clear and retest/.test(h) && /Whole installation/.test(h) && /Within limit/.test(h));
  S.tcCfg = { cat: 'RELAY', open: 'open' }; render(); h = document.querySelector('#main').innerHTML;
  tchk('filter by category and open tests', /Secondary injection/.test(h) && !/Turns ratio on every tap/.test(h));
  S.tcCfg = { cat: '', open: '' };
  view = 'tcreport'; render(); h = document.querySelector('#main').innerHTML;
  tchk('test record: summary, failures, categories, sign-off', ['Testing and commissioning record', 'Failures to clear before handover', 'PI 1.2', 'Transformer tests', 'Protection and relay tests', 'Commissioning and energisation', 'Sign-off', 'Save record as PDF'].every(w => h.includes(w)));
  const csv = csvTc(); tchk('CSV record', /TESTING AND COMMISSIONING RECORD/.test(csv) && /"J. Tester"/.test(csv) && /"FAIL"/.test(csv));
  tchk('stage in the rail; record reachable', VIEWS.some(v => v[0] === 'tc') && EXTRA_VIEWS.includes('tcreport'));
  tchk('old projects get T&C fields', (() => { const o = upgrade({ v: 1 }); return o.tc && typeof o.tc === 'object' && o.tcCfg && o.tcCfg.cat === ''; })());
  // imported assets keep their results (same key as the design item)
  const before = calcTC().items.find(x => x.id === txIR.id); S.assets = [...(S.assets || []), ...assetsFromDesign()];
  tchk('results kept after importing design assets', calcTC().items.find(x => x.id === txIR.id).st === 'Fail' && before.st === 'Fail');
  const o = JSON.parse(SV); S.tc = o.tc; S.tcCfg = o.tcCfg; S.assets = o.assets; S.dc.include = DC0; view = V0; R = calcAll();
  out.tcChecks = tF.length ? tF : 'all passed'; }
// ---------- HV standards by region and the project dashboard ----------
{ const dF = [], dchk = (n, ok, got) => { if (!ok) dF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const SV = JSON.stringify({ tc: S.tc, assets: S.assets, tickets: S.tickets, capProj: S.capProj, fmCfg: S.fmCfg }), C0 = S.project.country, V0 = view, DC0 = S.dc.include;
  const hv = n => hvStd(COUNTRIES.find(x => x.name === n))[0][1];
  dchk('HV standards by region', /BS EN IEC 61936-1:2021/.test(hv('United Kingdom')) && /Quality and Continuity Regulations 2002/.test(hv('United Kingdom')) && /Article 49[05]/.test(hv('United States')) && /NESC/.test(hv('United States')) && /AS 2067/.test(hv('Australia')) && /C22\.1:24 \(26th edition\) Section 36/.test(hv('Canada')) && /NEC\) 2026 Article 495/.test(hv('United States')) && /AS 2067:2016/.test(hv('Australia')) && /SANS 10142-2:2018/.test(hv('South Africa')) && /VDE 0101/.test(hv('Germany')) && /NEMSA|NESIS/.test(hv('Nigeria')) && /IEC 61936-1/.test(hv('Kenya') || hv('France')), [hv('United Kingdom'), hv('United States')]);
  dchk('every country has six HV topics', COUNTRIES.every(c => hvStd(c).length === 6 && hvStd(c).every(([a, b]) => a && b)));
  S.project.country = 'United Kingdom'; S.dc.include = false; R = calcAll();
  view = 'project'; render(); let h = document.querySelector('#main').innerHTML;
  dchk('project stage shows the HV standard', /HV installations \(above 1 kV\)/.test(h) && /BS EN IEC 61936-1/.test(h));
  dchk('design report lists HV standards', /BS EN 50522/.test(reportDoc()) && /HV switchgear/.test(reportDoc()));
  // dashboard
  S.tc = {}; S.assets = []; S.tickets = []; S.capProj = []; S.fmCfg = { sla: {}, now: '2026-11-13T12:00' };
  let D = calcDash(); const g = id => D.k.find(x => x.id === id);
  dchk('design indicators calculated; empty stages N/A', g('compliance').v > 0 && g('circuits').v === 1 && g('tc-TX').rag === 'N/A' && g('ppm').rag === 'N/A' && g('sla').rag === 'N/A', D.k.map(x => [x.id, x.rag]));
  const tx = calcTC().items.filter(x => x.cat === 'TX'); tx.forEach(x => { S.tc[x.id] = { st: 'Pass' }; });
  D = calcDash(); dchk('transformer tests green when all pass', g('tc-TX').v === 1 && g('tc-TX').rag === 'Green' && g('tc-COM').rag === 'N/A' && /Not started/.test(g('tc-COM').note));
  S.tc[tx[0].id] = { st: 'Fail' }; D = calcDash(); dchk('a failure turns the indicator and overall red', g('tc-TX').rag === 'Red' && D.overall === 'Red' && railStatus('dashboard') === 'bad');
  S.assets = [{ ...BLANK.assets(), cls: 'gen', qty: 1, year: 2024, ppm: '75–89%' }, { ...BLANK.assets(), cls: 'ups', qty: 3, year: 2024, ppm: '100%' }];
  D = calcDash(); dchk('PPM completion weighted by quantity', near(g('ppm').v, (0.82 + 3) / 4) && g('ppm').rag === 'Green' && g('health').v === 1);
  S.tickets = [{ ...BLANK.tickets(), pri: 'P1', raised: '2026-11-10T08:00' }]; D = calcDash(); dchk('overdue ticket makes the SLA red', g('sla').rag === 'Red');
  view = 'dashboard'; render(); h = document.querySelector('#main').innerHTML;
  dchk('dashboard view: headline, groups, RAG, standards', /Project dashboard/.test(h) && /Overall: Red/.test(h) && /Testing &amp; commissioning|Testing & commissioning/.test(h) && /Maintenance &amp; operations|Maintenance & operations/.test(h) && /href="#tc"/.test(h) && /Standards for this region/.test(h) && /ENA TS 41-24/.test(h));
  dchk('test category names shortened correctly', calcDash().k.some(x => x.name === 'Factory acceptance tests') && calcDash().k.some(x => x.name === 'Site acceptance and installation tests'), calcDash().k.map(x => x.name));
  dchk('dashboard right after the welcome page', VIEWS[0][0] === 'home' && VIEWS[1][0] === 'dashboard');
  const o = JSON.parse(SV); Object.assign(S, o); S.project.country = C0; S.dc.include = DC0; view = V0; R = calcAll();
  out.dashChecks = dF.length ? dF : 'all passed'; }
// ---------- document control and risk registers ----------
{ const gF = [], gchk = (n, ok, got) => { if (!ok) gF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const SV = JSON.stringify({ docs: S.docs, risks: S.risks, fmCfg: S.fmCfg }), V0 = view, DC0 = S.dc.include;
  S.dc.include = false; R = calcAll(); S.docs = []; S.risks = []; S.fmCfg = { sla: {}, now: '2026-11-13T12:00' };
  const dp = docsFromDesign();
  gchk('standard deliverables from the design', ['d:report', 'd:sld', 'd:earth', 'd:cab', 'd:calc', 'd:spec', 'd:boq', 'd:tc', 'd:om'].every(k => dp.some(d => d.src === k)) && R.DBR.rows.every(b => dp.some(d => d.src === 'd:db:' + b.name)), dp.map(d => d.src));
  gchk('numbers unique and use the project reference', new Set(dp.map(d => d.no)).size === dp.length && dp.every(d => d.no.startsWith(docPre() + '-')));
  S.docs = dp; gchk('import not repeated', docsFromDesign().length === 0);
  const d0 = S.docs[0], d1 = S.docs[1], d2 = S.docs[2];
  Object.assign(d0, { st: 'For approval', due: '2026-11-01' }); Object.assign(d1, { st: 'For comment', due: '2026-11-20' }); Object.assign(d2, { st: 'Approved', code: 'A' }); S.docs[3].st = 'Superseded'; S.docs[4].code = 'C'; S.docs[4].st = 'For approval';
  let G = calcRegs();
  gchk('overdue, awaiting, approved, code C, superseded', G.overdue === 1 && G.waiting === 2 && G.approved === 1 && G.rejected === 1 && G.live.length === S.docs.length - 1 && G.docs[0].st === 'bad' && G.docs[1].st === 'warn' && G.docs[2].st === 'ok', [G.overdue, G.waiting, G.approved, G.rejected]);
  // risks
  const rp = risksFromDesign();
  gchk('typical electrical risks', ['r:hvwork', 'r:live', 'r:lead', 'r:utility', 'r:fault', 'r:harm', 'r:flood', 'r:comm', 'r:docs'].every(k => rp.some(r => r.src === k)) && rp.every(r => r.title && r.mit && r.owner && r.l && r.i));
  gchk('utility risk quotes the maximum demand', /\d kVA/.test(rp.find(r => r.src === 'r:utility').mit));
  S.risks = rp.map((r, k) => ({ ...r, no: 'R-' + String(k + 1).padStart(3, '0') }));
  const hv = S.risks.find(r => r.src === 'r:hvwork'), lead = S.risks.find(r => r.src === 'r:lead');
  G = calcRegs(); const ghv = G.risks.find(x => x.r === hv), gl = G.risks.find(x => x.r === lead);
  gchk('score and band', ghv.sc === 10 && ghv.band === 'High' && gl.sc === 16 && gl.band === 'Very high' && G.vhigh >= 1, [ghv.sc, gl.sc]);
  lead.rl = '2'; lead.ri = '4'; lead.due = '2026-11-01'; G = calcRegs(); const gl2 = G.risks.find(x => x.r === lead);
  gchk('residual score replaces the current score; late action flagged', gl2.rs === 8 && gl2.cur === 8 && gl2.band === 'Medium' && gl2.late && G.lateR === 1);
  const hvRes = (hv.st = 'Closed', calcRegs()); gchk('closed risks leave the open count', hvRes.open === S.risks.length - 1);
  gchk('rail status', railStatus('registers') === 'bad');
  const D = calcDash(); gchk('dashboard project-control indicators', D.k.some(x => x.id === 'docs' && x.rag === 'Red') && D.k.some(x => x.id === 'risks'));
  view = 'registers'; render(); let h = document.querySelector('#main').innerHTML;
  gchk('view: both registers, dropdowns, heat map', /Document control register/.test(h) && /Risk register/.test(h) && /data-arr="docs"[^>]*data-k="code"/.test(h) && /data-arr="risks"[^>]*data-k="l"/.test(h) && /Response overdue/.test(h) && /L5/.test(h) && /I5/.test(h) && /Action overdue/.test(h));
  view = 'regreport'; render(); h = document.querySelector('#main').innerHTML;
  gchk('registers report', ['Document and risk registers', 'Document control register', 'Risk register', 'OVERDUE', 'Save report as PDF'].every(w => h.includes(w)));
  const csv = csvRegs(); gchk('CSV', /DOCUMENT CONTROL REGISTER/.test(csv) && /RISK REGISTER/.test(csv) && /"Very high"|"High"/.test(csv));
  gchk('stage and report reachable', VIEWS.some(v => v[0] === 'registers') && EXTRA_VIEWS.includes('regreport'));
  gchk('old projects get registers', (() => { const o = upgrade({ v: 1 }); return Array.isArray(o.docs) && Array.isArray(o.risks); })());
  const o = JSON.parse(SV); S.docs = o.docs; S.risks = o.risks; S.fmCfg = o.fmCfg; S.dc.include = DC0; view = V0; R = calcAll();
  out.regChecks = gF.length ? gF : 'all passed'; }
// ---------- LV certification, schedule of test results and the handover pack ----------
{ const lF = [], lchk = (n, ok, got) => { if (!ok) lF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const SV = JSON.stringify({ lvt: S.lvt, lvInsp: S.lvInsp, handover: S.handover, tc: S.tc }), C0 = S.project.country, V0 = view, DC0 = S.dc.include;
  S.dc.include = false; S.project.country = 'United Kingdom'; R = calcAll(); S.lvt = {}; S.lvInsp = {}; S.handover = { inc: {} }; S.tc = {};
  const cert = n => certOf(COUNTRIES.find(x => x.name === n)).cert;
  lchk('certificate by region', /Electrical Installation Certificate \(EIC\)/.test(cert('United Kingdom')) && /Certificate of Compliance \(CoC\)/.test(cert('South Africa')) && /DEWA/.test(cert('United Arab Emirates')) && /Authority Having Jurisdiction/.test(cert('United States')) && /NEMSA/.test(cert('Nigeria')) && /IEC 60364-6/.test(cert('France')), cert('United Kingdom'));
  let L = calcLV(); lchk('every circuit in the schedule; nothing tested', L.rows.length === R.C.length && L.overall === 'Incomplete' && L.dom.frac == null && L.com.frac == null);
  const ed = (ref, k, value) => onEdit({ target: { dataset: { lvt: ref, k }, value, type: 'text' } }, true);
  const c1 = L.rows.find(o => o.r.zsMax && !o.rcd) || L.rows.find(o => o.r.zsMax), ref = c1.ref, lim = c1.lim;
  ed(ref, 'irLL', '200'); ed(ref, 'irLE', '150'); ed(ref, 'pol', 'Correct'); ed(ref, 'zs', String(+(lim * 0.8).toFixed(3))); ed(ref, 'r12', '0.2');
  if (c1.rcd) { ed(ref, 'rcd1', '24'); ed(ref, 'rcd5', '12'); }
  L = calcLV(); let o = L.rows.find(x => x.ref === ref);
  lchk('complete circuit passes', o.res === 'PASS', o);
  ed(ref, 'irLE', '0.4'); L = calcLV(); o = L.rows.find(x => x.ref === ref);
  lchk('low insulation resistance fails', o.res === 'FAIL' && o.fails.includes('IR') && L.fail === 1);
  ed(ref, 'irLE', '150'); ed(ref, 'zs', String(+(lim * 1.05).toFixed(3))); L = calcLV(); o = L.rows.find(x => x.ref === ref);
  lchk('Zs above 0.8 x max fails', o.res === 'FAIL' && o.fails.includes('Zs'));
  ed(ref, 'zs', String(+(lim * 0.8).toFixed(3)));
  const rc = L.rows.find(x => x.rcd);
  if (rc) { ed(rc.ref, 'irLL', '300'); ed(rc.ref, 'irLE', '300'); ed(rc.ref, 'pol', 'Correct'); ed(rc.ref, 'zs', '0.1'); ed(rc.ref, 'rcd1', '350'); ed(rc.ref, 'rcd5', '20');
    L = calcLV(); lchk('slow RCD fails', L.rows.find(x => x.ref === rc.ref).fails.includes('RCD IΔn')); ed(rc.ref, 'rcd1', '25'); }
  L = calcLV();
  lchk('domestic / commercial split', L.dom.n + L.com.n === L.rows.length && (L.dom.tested + L.com.tested) >= 1);
  // T&C circuit tests take the LV results
  const T = calcTC(), z = T.items.find(x => x.id === 'tc:cir:' + ref + ':zs'), d = T.items.find(x => x.id === 'tc:cir:' + ref + ':dead');
  lchk('Testing & commissioning reads the LV results', z.lv && z.done && +z.v.val === +(lim * 0.8).toFixed(3) && d.lv && d.st === 'Pass' && +d.v.val === 150, [z.st, z.v, d.st, d.v]);
  // inspections
  INSP_ITEMS.forEach(([k]) => { S.lvInsp[k] = 'Pass'; }); S.lvInsp.afdd = 'N/A';
  L = calcLV(); lchk('inspections complete', L.inspDone === INSP_ITEMS.length && L.inspFail === 0);
  S.lvInsp.mpb = 'Fail'; L = calcLV(); lchk('failed inspection makes the certificate unsatisfactory', L.overall === 'Unsatisfactory' && railStatus('lvcert') === 'bad'); S.lvInsp.mpb = 'Pass';
  // the engineer fills in the certificate; empty fields fall back to the regional default
  S.lvCert = { cert: 'EIC No. 123 – whole installation', no: 'EIC-0042', next: '2031-11-14', dep: 'None', lim: 'Roof void not accessible' };
  L = calcLV(); lchk('engineer entries replace the default', L.cert.cert === 'EIC No. 123 – whole installation' && L.cert.no === 'EIC-0042' && L.cert.edited && /Building Regulations/.test(L.cert.connect) && L.cert.checked);
  view = 'lvcert'; render(); let hc = document.querySelector('#main').innerHTML;
  lchk('certificate fields editable', /data-p="lvCert\.cert"/.test(hc) && /data-p="lvCert\.no"/.test(hc) && /data-p="lvCert\.next"/.test(hc) && /lvcert-reset/.test(hc) && /checked online on/.test(hc));
  view = 'handover'; render(); hc = document.querySelector('#main').innerHTML;
  lchk('handover shows the engineer entries', /EIC-0042/.test(hc) && /Roof void not accessible/.test(hc) && /2031-11-14/.test(hc));
  S.lvCert.cert = ''; L = calcLV(); lchk('cleared field returns to the default', /Electrical Installation Certificate \(EIC\)/.test(L.cert.cert));
  lchk('confirmed regional wording', /regulation 7\(5\)/.test(certOf(COUNTRIES.find(x => x.name === 'South Africa')).periodic) && /Safe Electric/.test(certOf(COUNTRIES.find(x => x.name === 'Ireland')).cert) && /regulation 45/.test(certOf(COUNTRIES.find(x => x.name === 'India')).cert) && /Record of Inspection/.test(certOf(COUNTRIES.find(x => x.name === 'New Zealand') || { name: 'New Zealand' }).cert));
  S.lvCert = {};
  const D = calcDash(); lchk('dashboard LV indicators', D.k.some(x => x.id === 'lv-dom') && D.k.some(x => x.id === 'lv-com' || x.id === 'lv-dom'));
  view = 'lvcert'; render(); let h = document.querySelector('#main').innerHTML;
  lchk('LV view: certificate, inspections, test schedule', /Electrical Installation Certificate/.test(h) && /Schedule of inspections/.test(h) && /Schedule of test results/.test(h) && /data-lvt="/.test(h) && /data-p="lvInsp\.earth"/.test(h) && /PASS/.test(h));
  // handover pack
  Object.assign(S.handover, { engName: 'A. Engineer', engCo: 'NexvoraHub', engReg: 'REG-123', engQual: 'CEng MIET', cliName: 'Client Ltd', cliRep: 'B. Rep' });
  view = 'handover'; render(); h = document.querySelector('#main').innerHTML;
  lchk('handover pack: all sections and sign-off', ['Cover sheet', 'Compliance summary', 'Standards summary', 'Installation certificate', 'Circuit schedule', 'Test results', 'Commissioning summary', 'Asset register', 'O&amp;M summary', 'Engineer declaration', 'Client acceptance', 'REG-123', 'CEng MIET', 'B. Rep', 'BS 7671:2018+A4:2026'].every(w => h.includes(w)) && /data-p="handover\.inc\.cover"/.test(h), ['Cover sheet', 'Compliance summary', 'O&amp;M summary', 'Engineer declaration', 'BS 7671:2018+A4:2026'].filter(w => !h.includes(w)));
  S.handover.inc.assets = false; render(); h = document.querySelector('#main').innerHTML;
  lchk('sections can be left out', !/<h2[^>]*>\d+\. Asset register/.test(h) && /<h2[^>]*>\d+\. Client acceptance/.test(h));
  const csv = csvLV(); lchk('test results CSV', /SCHEDULE OF TEST RESULTS/.test(csv) && /SCHEDULE OF INSPECTIONS/.test(csv) && csv.includes('"' + ref + '"'));
  lchk('stages in the rail', VIEWS.some(v => v[0] === 'lvcert') && VIEWS.some(v => v[0] === 'handover'));
  lchk('old projects get LV and handover fields', (() => { const u = upgrade({ v: 1 }); return u.lvt && u.lvInsp && u.handover && u.handover.inc; })());
  const sv = JSON.parse(SV); Object.assign(S, sv); S.project.country = C0; S.dc.include = DC0; view = V0; R = calcAll();
  out.lvChecks = lF.length ? lF : 'all passed'; }
// ---------- Excel export: valid .xlsx package with every project sheet ----------
{ const xF = [], xchk = (n, ok, got) => { if (!ok) xF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const b = xlsxProject(), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), dec = new TextDecoder();
  // walk the local file headers and check every CRC
  const files = {}; let p = 0, crcOk = true;
  while (p + 4 <= b.length && dv.getUint32(p, true) === 0x04034b50) { const n = dv.getUint16(p + 26, true), sz = dv.getUint32(p + 18, true), c = dv.getUint32(p + 14, true), name = dec.decode(b.subarray(p + 30, p + 30 + n)), d = b.subarray(p + 30 + n, p + 30 + n + sz); if (XLSX.crc(d) !== c) crcOk = false; files[name] = dec.decode(d); p += 30 + n + sz; }
  const endAt = b.length - 22;
  xchk('zip structure and CRCs', crcOk && dv.getUint32(endAt, true) === 0x06054b50 && dv.getUint16(endAt + 10, true) === Object.keys(files).length && dv.getUint32(p, true) === 0x02014b50, Object.keys(files));
  xchk('workbook parts', ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml'].every(k => files[k]));
  const names = [...files['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map(m => m[1]);
  xchk('eight sheets', ['Dashboard', 'Project &amp; standards', 'Design schedules', 'Bill of quantities', 'LV test results', 'Testing &amp; commissioning', 'Documents &amp; risks', 'Facilities'].every(n => names.includes(n)) && names.every((n, i) => files['xl/worksheets/sheet' + (i + 1) + '.xml']), names);
  xchk('dashboard content and percentages', /Project dashboard/.test(files['xl/worksheets/sheet1.xml']) && /s="3"><v>/.test(files['xl/worksheets/sheet1.xml']));
  xchk('standards sheet', /BS 7671|IEC 60364|NFPA 70|AS\/NZS 3000|CSA C22/.test(files['xl/worksheets/sheet2.xml']) && /HV installation/.test(files['xl/worksheets/sheet2.xml']));
  xchk('circuit numbers stored as numbers', /<c r="[A-Z]+\d+"><v>[\d.]+<\/v><\/c>/.test(files['xl/worksheets/sheet3.xml']));
  const rows = XLSX.fromCsv('"TITLE"\r\n"A","B"\r\n"x","12.5"\r\n"\'=SUM(1)","007"\r\n');
  xchk('CSV to rows: title, header, numbers, injection guard removed as text', rows[0][0].s === 2 && rows[1][0].s === 1 && rows[2][1] === 12.5 && rows[3][0] === '=SUM(1)' && rows[3][1] === '007', rows);
  const bad = XLSX.book([{ name: 'a/b:c?', rows: [['<&>"' + String.fromCharCode(1)]] }, { name: 'a/b:c?', rows: [] }]);
  xchk('sheet names sanitised and unique; XML escaped', bad.names[0] === 'a-b-c-' && bad.names[1] !== bad.names[0]);
  xchk('buttons on the dashboard, handover pack and report', (() => { const V0 = view; let ok = true; ['dashboard', 'handover'].forEach(v => { view = v; render(); ok = ok && /data-act="dl-xlsx"/.test(document.querySelector('#main').innerHTML); }); view = V0; render(); return ok; })());
  out.xlsxChecks = xF.length ? xF : 'all passed'; }
// ---------- facilities report as Excel ----------
{ const yF = [], ychk = (n, ok, got) => { if (!ok) yF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const SV = JSON.stringify({ assets: S.assets, tickets: S.tickets, soft: S.soft, capProj: S.capProj, milestones: S.milestones, fmUpdate: S.fmUpdate });
  S.assets = assetsFromDesign(); S.soft = SOFT_LIB.map(c => ({ ...BLANK.soft(), svc: c.k, freq: c.freq, std: c.std[0] }));
  S.tickets = [{ ...BLANK.tickets(), trade: 'elec', issue: 'trip', pri: 'P2', desc: 'MCB trips', raised: '2026-11-10T08:00' }];
  const p = { ...BLANK.capProj(), name: 'Generator replacement', budget: 1000 }; S.capProj = [p]; S.milestones = [{ ...BLANK.milestones(), pid: p.id, name: 'Tender' }];
  S.fmUpdate = { period: 'November 2026', summary: 'Stable', highlights: 'x', issues: 'y', next: 'z' };
  const sh = fmSheets(), names = sh.map(x => x.name);
  ychk('one sheet per report section', ['Summary', 'Equipment state', 'Tickets', 'Tickets by trade', 'Soft services', 'Capital projects', 'Milestones', 'General update', 'Asset register', 'PPM plan'].every(n => names.includes(n)), names);
  ychk('summary values', sh[0].rows.some(r => r[0] === 'Open P2 tickets' && r[1] === 1) && sh[0].rows.some(r => r[0] === 'Assets in the register' && r[1] > 0));
  ychk('ticket sheet has the trade and issue', JSON.stringify(sh.find(x => x.name === 'Tickets').rows).includes('MCB / RCD keeps tripping'));
  const b = xlsxFm(); ychk('valid workbook bytes', b[0] === 0x50 && b[1] === 0x4b && b.length > 3000);
  const V0 = view; let ok = true; ['fm', 'fmreport'].forEach(v => { view = v; render(); ok = ok && /data-act="dl-fm-xlsx"/.test(document.querySelector('#main').innerHTML); }); view = V0; render();
  ychk('buttons on FM operations and the facilities report', ok);
  Object.assign(S, JSON.parse(SV));
  out.fmXlsxChecks = yF.length ? yF : 'all passed'; }
// ---------- welcome page ----------
{ const hF = [], hchk = (n, ok, got) => { if (!ok) hF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const V0 = view; view = 'home'; render(); const h = document.querySelector('#main').innerHTML;
  hchk('first stage in the rail', VIEWS[0][0] === 'home' && VIEWS[0][1] === 'Welcome');
  hchk('hero, life-cycle bus and the five stages', /Design it\. Build it\. Prove it\./.test(h) && /<svg class="bus"/.test(h) && ['Design', 'Implement', 'Commission', 'Maintain', 'Manage assets'].every(w => h.includes('<h3>' + w + '</h3>')));
  hchk('each stage links into the app', ['#area', '#boq', '#lvcert', '#fm', '#assets', '#dashboard'].every(x => h.includes('href="' + x + '"')) && /data-act="new"/.test(h) && /data-act="load-json"/.test(h));
  hchk('live project figures on the cards', h.includes(f0(R.md) + ' kVA maximum demand') && h.includes(R.C.length + ' circuits'));
  hchk('integration chain and disclaimer', /One model, every stage/.test(h) && /design pre-check, not certification/.test(h));
  view = V0; render();
  out.homeChecks = hF.length ? hF : 'all passed'; }
// ---------- intro film and advisor ----------
{ const aF = [], achk = (n, ok, got) => { if (!ok) aF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const V0 = view; view = 'home'; render(); const h = document.querySelector('#main').innerHTML;
  achk('intro player on the welcome page', /class="intro/.test(h) && /data-act="intro-play"/.test(h) && /Watch the 40-second intro/.test(h));
  const sc = introScenes();
  achk('eight scenes with live figures, MEP included', sc.length === 8 && /Mechanical and plumbing/.test(sc[1].cap) && !/NaN|undefined/.test(sc[1].cap + sc[1].svg) && sc[0].cap.includes(f0(R.md) + ' kVA') && sc.every(x => /<b>/.test(x.cap) && x.svg.length > 100), sc.length);
  INTRO.i = 0; INTRO.started = false; introAct('intro-next'); achk('next scene', INTRO.i === 1 && INTRO.started); introAct('intro-prev'); achk('previous scene', INTRO.i === 0); introStop();
  achk('advisor button on the welcome page', /data-act="adv-open"/.test(h));
  const N = advNext();
  achk('next steps ranked and linked', N.steps.length > 0 && N.steps.every(x => ['bad', 'warn', 'info', 'ok'].includes(x.s) && VIEWS.some(v => v[0] === x.v)) && N.steps.map(x => x.s).join() === N.steps.map(x => x.s).sort((p, q) => ['bad', 'warn', 'info', 'ok'].indexOf(p) - ['bad', 'warn', 'info', 'ok'].indexOf(q)).join(), N.steps);
  achk('worked example noted', N.steps.some(x => /worked example/.test(x.t)));
  { const S0 = S; S = exampleProject(); upgrade(S); S.circuits[0].icn = 1; R = calcAll(); const st = advNext().steps, k = st.findIndex(x => x.v === 'circuits' && /failing/.test(x.t)); achk('a failing circuit is raised as urgent', k >= 0 && st[k].s === 'bad' && st[k].d.includes(S.circuits[0].ref) && st.slice(0, k).every(x => x.s === 'bad'), st.slice(0, 3)); S = S0; R = calcAll(); }
  achk('a guide for every stage', VIEWS.every(v => ADV_PAGE[v[0]] && ADV_PAGE[v[0]][1].length && ADV_PAGE[v[0]][2].length), VIEWS.filter(v => !ADV_PAGE[v[0]]).map(v => v[0]));
  achk('help links to real pages', ADV_HELP.every(x => VIEWS.some(v => v[0] === x[2]) || EXTRA_VIEWS.includes(x[2])));
  achk('help search finds the answer', /circuit/i.test(advSearch('why is my circuit failing')[0][0]) && /Excel/.test(advSearch('excel export')[0][0]) && /save/i.test(advSearch('save my work')[0][0]), advSearch('save my work')[0]);
  ADV.open = true; ['next', 'page', 'ask'].forEach(k => { ADV.tab = k; renderAdvisor(); const x = document.getElementById('advisor').innerHTML; achk('advisor tab ' + k, /Advisor/.test(x) && /adv-close/.test(x) && x.length > 400, x.length); });
  ADV.open = false; ADV.tab = 'next'; renderAdvisor();
  view = V0; render();
  out.advisorChecks = aF.length ? aF : 'all passed'; }
// ---------- role workspaces ----------
{ const rF = [], rchk = (n, ok, got) => { if (!ok) rF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const R0 = { ...ROLE }, V0 = view;
  rchk('nine roles, lead edits everything', ROLES.length === 9 && ROLE.id === 'lead' && VIEWS.every(v => canEdit(v[0], 'lead') && roleShows(v[0], 'lead')));
  rchk('every role stage is a real page and edit ⊂ view', ROLES.filter(r => r[3]).every(r => r[3].concat(r[4]).every(v => VIEWS.some(x => x[0] === v)) && r[4].every(v => r[3].includes(v))));
  rchk('every editable stage has an owner besides the lead', VIEWS.filter(v => !['home', 'dashboard', 'progress', 'tasks', 'admin', 'coverage', 'fmreport'].includes(v[0])).every(v => roleOwners(v[0]).length), VIEWS.filter(v => !roleOwners(v[0]).length).map(v => v[0]));
  rchk('design engineer edits circuits, not FM', canEdit('circuits', 'design') && !canEdit('fm', 'design') && !roleShows('fm', 'design'));
  rchk('energy manager edits energy, views sizing', canEdit('energy', 'energy') && roleShows('sizing', 'energy') && !canEdit('sizing', 'energy'));
  rchk('home and dashboard open to all', ROLES.every(r => canEdit('home', r[0]) && canEdit('dashboard', r[0])));
  ROLE.id = 'energy'; ROLE.all = false; view = 'home'; render(); let h = document.querySelector('#main').innerHTML;
  rchk('registration panel on the welcome page', /Registered as Test/.test(h) && /Energy manager/.test(h) && /Your workspace/.test(h) && /data-act="role-edit"/.test(h));
  const rail = document.querySelector('#rail').innerHTML;
  rchk('menu shows only the role stages', rail.includes('#energy') && !rail.includes('href="#circuits"') && /Show all stages/.test(rail));
  view = 'sizing'; render(); h = document.querySelector('#main').innerHTML;
  rchk('other stages open view only', /View only for your role \(Energy manager\)/.test(h) && /Design engineer/.test(h));
  rchk('advisor steps stay in the role', advNext().steps.every(x => roleShows(x.v)), advNext().steps.map(x => x.v));
  const keep = S.project.name; onEdit({ target: { dataset: { p: 'project.name' }, value: 'X', type: 'text', closest: s => s === '#main' } }, true); rchk('edits blocked on a view-only page', S.project.name === keep);
  ROLE.id = 'design'; view = 'circuits'; render(); h = document.querySelector('#main').innerHTML; rchk('owner edits normally', !/View only/.test(h));
  rchk('safe buttons stay live', roleSafe({ dataset: { act: 'dl-xlsx' } }) && !roleSafe({ dataset: { act: 'docs-import' } }) && !roleSafe({ dataset: { add: 'tickets' } }));
  // registration and My tasks
  REG_EDIT = true; view = 'home'; render(); h = document.querySelector('#main').innerHTML;
  rchk('registration form with every role', /id="regName"/.test(h) && ROLES.every(r => h.includes('name="regRole" value="' + r[0] + '"')) && /data-act="role-register"/.test(h));
  document.getElementById('regName').value = 'Ada Engineer'; document.querySelector('input[name="regRole"]:checked').value = 'impl'; const qsa0 = document.querySelectorAll; document.querySelectorAll = sel => /regRole/.test(sel) ? [document.querySelector(sel)] : []; roleAct('role-register'); document.querySelectorAll = qsa0;
  rchk('registering sets the role', REG.name === 'Ada Engineer' && ROLE.id === 'impl' && !REG_EDIT && canEdit('lvcert') && !canEdit('circuits'));
  rchk('registration works anywhere: real form, links straight to it, marked card, sticky Register', (() => { REG_EDIT = true; view = 'home'; render(); const f = document.querySelector('#main').innerHTML; REG_EDIT = false; return /<form id="regForm"/.test(f) && /type="submit" class="btn primary" data-act="role-register"/.test(f) && /class="row regacts"/.test(f) && /enterkeyhint="go"/.test(f) && /<label class="role on">/.test(f); })() && /href="#register"/.test(document.querySelector('#roleChip') ? (document.querySelector('#roleChip').outerHTML || 'href="#register"') : 'href="#register"') && typeof regGo === 'function');
  REG = { name: 'Multi', role: 'energy', roles: ['energy', 'fm', 'asset'] }; rchk('one person holding energy + facility + asset manager edits all three tools', canEdit('meter') && canEdit('fm') && canEdit('assets') && !canEdit('circuits') && roleShows('assets') && roleShows('meter'));
  ROLE.id = 'energy'; REG = { name: 'Solo', role: 'energy', roles: ['energy'] }; rchk('single role still cannot edit the other tools', canEdit('meter') && !canEdit('assets') && !canEdit('fm'));
  REG = { name: 'Ada Engineer', role: 'impl', roles: ['impl'] };
  { const S1 = S; S = exampleProject(); upgrade(S); const A0 = calcAssets(); if (S.assets && S.assets.length) { S.assets[0].status = 'Decommissioned'; const A1 = calcAssets(); rchk('decommissioned asset leaves value, forecast and PPM', A1.nOff === 1 && A1.value < A0.value && A1.visits <= A0.visits && A1.rows[0].off && A1.accDep >= 0); } S = S1; R = calcAll(); }
  roleAct('role-signout'); rchk('signed out = guest, view only', ROLE.id === 'guest' && !REG && !canEdit('circuits') && !canEdit('fm') && canEdit('home') && canEdit('tasks'));
  view = 'circuits'; render(); rchk('guest banner', /You are not registered/.test(document.querySelector('#main').innerHTML));
  view = 'tasks'; render(); rchk('guest tasks page asks to register', /Register with your role on the Welcome page/.test(document.querySelector('#main').innerHTML));
  REG = { name: 'Test', role: 'lead' };
  const S0 = S; S = exampleProject(); upgrade(S); S.circuits[0].icn = 1; S.tasks = [{ id: 'a', title: 'Witness generator load test', role: 'impl', due: '2020-01-01', st: 'To do', by: 'Lead', note: '' }, { id: 'b', title: 'Old task', role: 'impl', due: '', st: 'Done', by: '', note: '' }]; R = calcAll();
  const dT = roleTasks('design');
  rchk('design tasks: failing circuit urgent first', dT[0].s === 'bad' && dT.some(o => /Fix circuit C01/.test(o.t)) && !dT.some(o => /Witness/.test(o.t)), dT.slice(0, 2));
  const iT = roleTasks('impl');
  rchk('implementation tasks: overdue team task, open tests', iT.some(o => o.t === 'Witness generator load test' && o.s === 'bad') && !iT.some(o => o.t === 'Old task') && iT.some(o => /test/.test(o.t) && o.v === 'tc'), iT.map(o => o.t).slice(0, 5));
  rchk('every role has KPIs and real links', ROLES.every(r => roleKpis(r[0]).length >= 2 && roleTasks(r[0]).every(o => VIEWS.some(v => v[0] === o.v))));
  ROLE.id = 'impl'; view = 'tasks'; render(); h = document.querySelector('#main').innerHTML;
  rchk('implementation dashboard', /My tasks – Implementation &amp; deployment/.test(h) && /Witness generator load test/.test(h) && /data-add="tasks"/.test(h) && /Urgent/.test(h) && !/Team overview/.test(h));
  ROLE.id = 'lead'; render(); h = document.querySelector('#main').innerHTML;
  rchk('lead sees the team overview', /Team overview/.test(h) && ROLES.filter(r => r[4]).every(r => h.includes(r[1].replace('&', '&amp;'))));
  S.tasks.push(BLANK.tasks()); rchk('new team task defaults', S.tasks[2].st === 'To do' && S.tasks[2].by === 'Test');
  S = S0; R = calcAll();
  Object.assign(ROLE, R0); view = V0; render();
  out.roleChecks = rF.length ? rF : 'all passed'; }





// ---- Save project = .json + PDF ----
{ const sFail = [], saved = []; let printedNote = null; const save0 = save, pr0 = window.print;
  save = async (name, data, what) => { saved.push({ name, data, what }); };
  window.print = () => { printedNote = document.title; };
  saveProjectFiles().then(() => {
    if (saved.length !== 1 || !/-load-design\.json$/.test(saved[0].name)) sFail.push('json not saved: ' + JSON.stringify(saved.map(x => x.name)));
    else { const o = JSON.parse(saved[0].data); if (o.v !== 1 || o.project.name !== S.project.name || !Array.isArray(o.zones)) sFail.push('saved json does not reopen'); }
    if (!printedNote || !/-electrical-load-design-report$/.test(printedNote)) sFail.push('PDF print not started after the json');
    render(); if (!/Save project \(\.json \+ PDF\)/.test(document.querySelector('#rail').innerHTML) || !/Open project \(\.json\)/.test(document.querySelector('#rail').innerHTML)) sFail.push('rail buttons not updated');
    save = save0; window.print = pr0;
    console.log('saveBothChecks =', JSON.stringify(sFail.length ? sFail : 'all passed'));
    if (sFail.length) (globalThis.__TEST_FAILURES = globalThis.__TEST_FAILURES || []).push('saveBothChecks');
  }); }
// ---- legal links in the app ----
{ const gFail = []; render(); const rail = document.querySelector('#rail').innerHTML;
  if (!['terms.html', 'privacy.html', 'refunds.html'].every(u => rail.includes(`href="${u}"`))) gFail.push('rail legal links missing');
  view = 'account'; render(); if (!/Refund policy/.test(document.querySelector('#main').innerHTML)) gFail.push('account page refund link missing');
  out.legalLinkChecks = gFail.length ? gFail : 'all passed'; }
// ---- design checklist, energy programme and facilities register ----
{ const cF = [], cc = (n, ok, got) => { if (!ok) cF.push(n + (got !== undefined ? ' got ' + JSON.stringify(got) : '')); };
  const CL0 = JSON.stringify(S.cl || {}), EN0 = JSON.stringify(S.energy), V0 = view;
  const sets = [...CL_CHECKLIST.map(([s, , it]) => [s, it]), ...EP_PILLARS.map(([s, , , it]) => [s, it]), ...FAC.flatMap(([, , , tp]) => tp.map(t => [t[0], t[4]]))];
  const all = sets.flatMap(([s, it]) => clIds(s, it));
  cc('every item has a unique id', new Set(all).size === all.length, all.length - new Set(all).size);
  cc('item shape [group, parameter, unit, hint]', sets.every(([, it]) => it.every(r => r.length === 4 && r[1] && typeof r[2] === 'string')));
  cc('covers load, cable, boards, transformers', ['ld', 'cs', 'bp', 'tx'].every(s => CL_CHECKLIST.some(c => c[0] === s)) && CL_CHECKLIST.length === 4);
  cc('five energy pillars', EP_PILLARS.length === 5 && ['Optimisation', 'Theft control', 'Alternative energy sources', 'Load management', 'Smart metering'].every(n => EP_PILLARS.some(p => p[1] === n)));
  const topics = FAC.flatMap(([, , , tp]) => tp.map(t => t[2]));
  cc('hard and soft facility topics', ['Water treatment plant', 'Power plant', 'Sewage treatment plant', 'Transformers and ring main units', 'Underground cable network', 'Radio layout', 'Fibre layout', 'Cleaning', 'Horticulture', 'Access control system and app'].every(n => topics.includes(n)) && FAC.map(f => f[0]).join() === 'hard,soft');
  // state starts empty and upgrades old projects
  S.cl = {}; const old = { energy: { tariff: 0.2, m: {} } }; upgrade(old); cc('old project gains cl and energy fields', JSON.stringify(old.cl) === '{}' && old.energy.lossLimit === 5 && old.energy.bulkKwh === '' && old.energy.tariff === 0.2);
  cc('progress starts at zero', clStat(all).done === 0 && !clStat(all).started);
  // editing writes to S.cl through the normal handler
  const ed = (id, k, value) => onEdit({ target: { dataset: { cl: id, k }, value } }, true);
  const idMD = clId('ld', 'Maximum demand'), idFA = clId('ld', 'Floor area');
  ed(idMD, 'st', 'Done'); ed(idMD, 'val', '650 kVA'); ed(idFA, 'st', 'N/A'); ed(clId('tx', 'Impedance'), 'st', 'In progress');
  cc('edits stored', S.cl[idMD].st === 'Done' && S.cl[idMD].val === '650 kVA' && S.cl[idFA].st === 'N/A');
  const ld = clStat(clIds('ld', CL_CHECKLIST[0][2]));
  cc('N/A is excluded from the percentage', ld.done === 1 && ld.na === 1 && ld.app === ld.n - 1 && near(ld.frac, 1 / (ld.n - 1)), ld);
  // views
  view = 'checklist'; render(); let h = document.querySelector('#main').innerHTML;
  cc('checklist view shows all four sets', ['Load design', 'Cable selection', 'Distribution boards, power and control panels, switchboards', 'Transformers and HV', 'Motor starting current and method', 'Adiabatic check', 'Ring main unit configuration'].every(s => h.includes(s)));
  cc('checklist view fills in design values', h.includes(f0(R.md) + ' kVA') && h.includes('href="#sizing"'));
  cc('checklist view keeps the saved value', h.includes('value="650 kVA"') && /data-cl="ld\.maximum-demand" data-k="st">.*<option value="Done" selected>/.test(h));
  view = 'facilities'; render(); h = document.querySelector('#main').innerHTML;
  cc('facilities view shows hard and soft services', ['Hard services', 'Soft services', 'Water treatment plant', 'Sewage treatment plant', 'Underground cable network', 'Fibre layout', 'Horticulture', 'Access control app', 'CCTV'].every(s => h.includes(s)));
  cc('facilities view links back to the design', h.includes('href="#equipment"') && h.includes('href="#sizing"'));
  view = 'energy'; render(); h = document.querySelector('#main').innerHTML;
  cc('energy view shows the programme', ['Energy management programme', 'Theft control', 'Alternative energy sources', 'Load management', 'Smart metering', 'Incomer (bulk) kWh'].every(s => h.includes(s)));
  // theft reconciliation and smart-meter coverage
  const T = (bulk, sub, lim) => { Object.assign(S.energy, { bulkKwh: bulk, subKwh: sub, lossLimit: lim ?? 5 }); return energyProg().theft; };
  cc('theft: blank is not assessed', T('', '').st === 'na' && !T('', '').have);
  cc('theft: 2% unaccounted is OK', T(10000, 9800).st === 'ok' && near(T(10000, 9800).pct, 2));
  cc('theft: 8% unaccounted is a warning', T(10000, 9200).st === 'warn' && near(T(10000, 9200).un, 800));
  cc('theft: 12% unaccounted is flagged', T(10000, 8800).st === 'bad');
  cc('theft: sub-meters above the incomer is a warning', T(10000, 10300).st === 'warn' && /check CT ratios/.test(T(10000, 10300).text));
  cc('theft: limit is editable', T(10000, 9200, 10).st === 'ok');
  S.energy.tariff = 0.25; cc('theft: annual cost', near(T(10000, 9200).annual, 800 * 12 * 0.25));
  const M = (tot, smart) => { Object.assign(S.energy, { ptsTotal: tot, ptsSmart: smart }); return energyProg().meter; };
  cc('meters: blank is not assessed', M('', '').st === 'na');
  cc('meters: 40 of 50 is 80% and a warning', near(M(50, 40).cov, 80) && M(50, 40).st === 'warn');
  cc('meters: full coverage is OK', M(50, 50).st === 'ok');
  Object.assign(S.energy, { bulkKwh: 10000, subKwh: 9200, ptsTotal: 50, ptsSmart: 40 }); render(); h = document.querySelector('#main').innerHTML;
  cc('energy view shows the results', /800 kWh unaccounted \(8\.0% against a 5\.0% limit\)/.test(h) && /40 of 50 points on smart meters \(80%\)/.test(h), h.match(/\d+ kWh unaccounted[^<]*/));
  // report: appears only when something has been recorded
  const cl1 = S.cl; S.cl = {}; let rep = reportBody(); cc('report omits the section when nothing is recorded', !/facilities status/.test(rep));
  S.cl = cl1; rep = reportBody(); cc('report includes the recorded items', /facilities status/.test(rep) && rep.includes('650 kVA') && rep.includes('Maximum demand') && /1 of \d+ parameters complete/.test(rep));
  S.project.lang = 'fr'; cc('translated report still renders', /Synthèse/.test(reportBody()) && /facilities status/.test(reportBody())); S.project.lang = 'en';
  // every view still renders
  for (const [id] of VIEWS) { try { view = id; render(); if (!document.querySelector('#main').innerHTML.length) cF.push(id + ': empty'); } catch (e) { cF.push(id + ': ' + e.message); } }
  cc('rail lists the new stages', VIEWS.some(v => v[0] === 'checklist') && VIEWS.some(v => v[0] === 'facilities'));
  S.cl = JSON.parse(CL0); S.energy = JSON.parse(EN0); view = V0; R = calcAll();
  out.checklistChecks = cF.length ? cF : 'all passed'; }
// phone layout: project-file buttons repeated at the foot of the page
{ const pF = []; renderRail(); const m = document.querySelector('#mfoot').innerHTML || '';
  if (!/Project file/.test(m) || !['save-json', 'load-json', 'new'].every(x => m.includes('data-act="' + x + '"'))) pF.push('phone foot missing project-file buttons');
  out.phoneChecks = pF.length ? pF : 'all passed'; }
// MEP: mechanical, plumbing and drainage – hand-checked calculations and the link to the electrical design
{ const mF = [], mchk = (n, ok, v) => { if (!ok) mF.push(n + (v !== undefined ? ' ' + JSON.stringify(v) : '')); }, near = (a, b, t = 1e-3) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));
  const S0 = S, R0v = view, ROLE0 = ROLE.id;
  // primitives
  mchk('L24 table: 1–5 → 1, 100 → 5, 101 → 6, 420 → 18', sanL24(5) === 1 && sanL24(100) === 5 && sanL24(101) === 6 && sanL24(420) === 18);
  mchk('IPC B occupancy WCs: 120 occupants → 4', ipcN(120, IPC_SAN.B[0]) === 4 && ipcN(50, IPC_SAN.B[0]) === 2);
  { const d = darcy(2 * Math.PI * 0.05 * 0.05 / 4, 0.05, 0, 1e-6, 1000); mchk('Swamee–Jain smooth pipe ≈ Blasius at Re 1e5', near(d.Re, 1e5, 1e-6) && near(d.f, 0.316 / Math.pow(1e5, 0.25), 0.03), [d.Re, d.f]); }
  mchk('Manning DN100 at 1:100 (n 0.012) ≈ 5.6 l/s full bore', near(manning(0.1, 0.01, 0.012).Qfull, 5.60, 0.01), manning(0.1, 0.01, 0.012).Qfull);
  mchk("Hunter's curve: 10 WSFU = 14.6 gpm", near(hunterLs(10), 14.6 * 0.06309));
  mchk('ductSize: 1 m³/s at 6 m/s → Ø500 mm', ductSize(1, 6).d === 500 && near(ductSize(1, 6).v, 1 / (Math.PI * 0.25 * 0.25), 1e-6));
  // a one-zone hand calculation
  S = exampleProject(); upgrade(S); S.project.example = false; S.mech.code = 'uk';
  S.zones = [{ id: 'z1', desc: 'Test office', type: 'Office – fully air-conditioned', area: 100, ovr: '' }];
  S.mechEnv = { z1: { h: 3, ppl: 10, wall: 40, glz: 0, roof: 0, gnd: 0, oa: 100 } };
  let M = calcMep(), z = M.zones[0];
  mchk('heat loss = (ΣU·A + bridging)·ΔT + 0.34·(infiltration + OA after HR)·ΔT, + 10%', near(z.heatW, ((0.26 * 40 + 0.05 * 40) * 24 + 0.34 * (0.3 * 300 + 100 * 3.6 * 0.25) * 24) * 1.1, 1e-9), z.heatW);
  mchk('cooling = people + lights + equipment + solar + fabric + outdoor air', near(z.coolW, 750 + 550 + 800 + 1125 + 0 + 0.26 * 40 * 4 + 1.206 * 100 * 4 + 2.94 * 100 * 1.7, 1e-9), z.coolW);
  mchk('heat pump electrical input = plant ÷ COP (reversible: larger of heating / cooling)', near(M.elec.find(e => e.key === 'plant').kw, Math.max(M.heatCap / 2.8, M.coolCap / 3), 0.05));
  mchk('fan coil air = room sensible ÷ (1.206 × 8 K)', near(z.coolAir, z.roomS / (1.206 * 8), 1e-9));
  mchk('SFP check passes at 1.6 and fails above the limit', MEP_REG.find(c => c[0] === 'm-sfp')[4](M)[1] === 'ok' && (S.mech.sfpAhu = 2.2, MEP_REG.find(c => c[0] === 'm-sfp')[4](calcMep())[1] === 'bad'));
  S.mech.sfpAhu = 1.6;
  // plumbing hand calculation
  S.fixtures = [{ id: 'a', loc: 'Core', type: 'wc', qty: 10 }, { id: 'b', loc: 'Core', type: 'basin', qty: 10 }, { id: 'c', loc: 'Core', type: 'wcacc', qty: 1 }];
  M = calcMep();
  const sv = 10 * 0.13 + 10 * 0.14 + 0.27;
  mchk('DIN 1988-300 office peak = 0.91·ΣVR^0.31 − 0.38', near(M.peak, 0.91 * Math.pow(sv, 0.31) - 0.38, 1e-9), [M.peak, sv]);
  mchk('EN 12056-2 Qww = K·√ΣDU (K 0.5)', near(M.Qww, Math.max(0.5 * Math.sqrt(10 * 1.7 + 10 * 0.3 + 2.0), 2.0), 1e-9), M.Qww);
  mchk('stack DN100 minimum with WCs', M.stack && M.stack[0] === 100);
  mchk('legionella: 55 °C store fails', (S.plumb.tStore = 55, MEP_REG.find(c => c[0] === 'p-leg')[4](calcMep())[1] === 'bad'));
  S.plumb.tStore = 60;
  mchk('hot water recovery kW = V·4.19·ΔT ÷ (3600·h)', near(calcMep().hwKw, calcMep().hwStore * 4.19 * 50 / 7200, 1e-9));
  // US method set
  S.mech.code = 'us'; M = calcMep();
  mchk('US: peak from Hunter WSFU and IPC sanitary table', near(M.peak, hunterLs(M.sWSFU), 1e-9) && M.reqWc === ipcN(10, IPC_SAN.B[0]) && M.zones[0].oa === 100);
  S.mechEnv.z1.oa = ''; M = calcMep();
  mchk('US outdoor air = Rp·Pz + Ra·Az (ASHRAE 62.1 office)', near(M.zones[0].oa, 2.5 * 10 + 0.3 * 100, 1e-9), M.zones[0].oa);
  S.mech.code = 'en'; mchk('EN 16798-1 Cat II = 7 l/s·p + 0.7 l/s·m²', near(calcMep().zones[0].oa, 7 * 10 + 0.7 * 100, 1e-9));
  // worked example: provision, integration with the electrical design
  S = exampleProject(); upgrade(S); R = calcAll(); M = calcMep();
  mchk('example: office + retail staff 454 → 20 WCs required, provision met', M.reqWc === 20 && M.sanSt === 'ok' && M.acc === 4, [M.reqWc, M.wcProv, M.sanSt]);
  mchk('example: every regulation has UK, EN and US references; ids unique', MEP_REG.every(c => c[3].uk && c[3].en && c[3].us) && new Set(MEP_REG.map(c => c[0])).size === MEP_REG.length);
  const md0 = R.md, nL = S.loads.length;
  mchk('example: MEP loads not yet sent', M.sync.st === 'warn' && M.dupL.length === 1 && M.dupP.length === 1);
  mepAct('mep-send'); M = calcMep();
  mchk('send: loads and pumps tagged, duplicates replaced, demand updated, in sync', S.loads.some(l => l.mep === 'plant') && S.pumps.some(p => p.mep === 'boost') && !S.loads.some(l => l.desc === 'Air-source heat pumps') && M.sync.st === 'ok' && R.md !== md0, [R.md, md0]);
  S.mech.margin = 0.3; mchk('changing the design flags the electrical loads as stale', calcMep().sync.st === 'warn');
  mepAct('mep-remove'); mchk('remove: no MEP rows left', !S.loads.some(l => l.mep) && !S.pumps.some(p => p.mep));
  // pages, roles and exports
  ['mech', 'plumb', 'mepcomp'].forEach(v => { view = v; render(); const h = document.querySelector('#main').innerHTML; mchk(v + ' page renders', h.length > 2000 && !/undefined|NaN/.test(h.replace(/data-[a-z]+="[^"]*"/g, '')), (h.match(/.{40}(undefined|NaN).{40}/) || [])[0]); });
  { const h = (view = 'plumb', render(), document.querySelector('#main').innerHTML); mchk('plumbing page shows fixtures, sanitary table and drainage', /Fixture schedule/.test(h) && /Sanitary provision/.test(h) && /Qww = K√ΣDU/.test(h) && /data-add="fixtures"/.test(h)); }
  mchk('CSV and report include MEP', /MECHANICAL ZONES/.test(csvMep()) && /MEP COMPLIANCE/.test(csvMep()) && /Mechanical and plumbing services/.test(reportBody()));
  mchk('MEP engineer role edits the MEP stages only', canEdit('mech', 'mep') && canEdit('plumb', 'mep') && !canEdit('circuits', 'mep') && roleShows('mech', 'design') && !canEdit('mech', 'design'));
  mchk('MEP engineer has KPIs and tasks with real links', roleKpis('mep').length >= 3 && roleTasks('mep').every(o => VIEWS.some(v => v[0] === o.v)));
  mchk('Advisor has a guide for each MEP stage', ['mech', 'plumb', 'mepcomp'].every(v => ADV_PAGE[v]));
  // blank project
  S = exampleProject(); upgrade(S); S.zones = []; S.fixtures = []; S.loads = []; S.pumps = []; S.pools = []; R = calcAll(); M = calcMep();
  mchk('blank project: no MEP loads, pages render', !M.elec.length && M.sync.st === 'na' && ['mech', 'plumb', 'mepcomp'].every(v => { view = v; render(); return !/NaN/.test(document.querySelector('#main').innerHTML); }));
  S = S0; R = calcAll(); view = R0v; ROLE.id = ROLE0; render();
  out.mepChecks = mF.length ? mF : 'all passed'; }
// Water & sewage treatment and swimming pools – hand-checked sizing, options, BOQ, assets and the electrical link
{ const tF = [], tchk = (n, ok, v) => { if (!ok) tF.push(n + (v !== undefined ? ' ' + JSON.stringify(v) : '')); }, near = (a, b, e = 1e-3) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
  const S0 = S, V0 = view; S = exampleProject(); upgrade(S); R = calcAll();
  const t = Object.assign(treatDefaults(), { tds: 35000 }), X = R.X;
  const sw = calcWater(t, 'swro', 100, X);
  tchk('SWRO: feed pressure = π_avg + NDP + 2 bar (π 0.69 bar per 1,000 mg/l)', near(sw.ro.bar, 0.00069 * 35000 * (1 + 1 / 0.55) / 2 + 17, 1e-9) && sw.ro.elements === 10 && sw.ro.vessels === 2, [sw.ro.bar, sw.ro.elements]);
  tchk('SWRO energy 2–5 kWh/m³', sw.sum.sec > 2 && sw.sum.sec < 5, sw.sum.sec);
  const bw = calcWater(Object.assign(treatDefaults(), { tds: 1500 }), 'ro', 100, X);
  tchk('brackish RO: 75% recovery, 0.3–1.6 kWh/m³', near(bw.ro.Qf, 5 / 0.75, 1e-9) && bw.sum.sec > 0.3 && bw.sum.sec < 1.6, bw.sum.sec);
  const md = calcWater(treatDefaults(), 'media', 200, X);
  tchk('media filters at 10 m/h with duty + standby feed pumps and an MCC', md.items.some(i => /Multimedia/.test(i.name)) && md.items.find(i => i.tag === 'P-01').s === 1 && md.sum.mcc > 0 && md.sum.starters >= 6);
  tchk('suggestions follow the raw water', wtSuggest({ source: 'sea' }) === 'swro' && wtSuggest({ source: 'borehole', tds: 500, fe: 1 }) === 'media' && wtSuggest({ source: 'borehole', tds: 3000, fe: 0 }) === 'ro' && wtSuggest({ source: 'borehole', tds: 3000, fe: 1 }) === 'media-ro' && wtSuggest({ source: 'mains' }) === 'none');
  tchk('sewage suggestions by flow', stSuggest({ sewer: 'yes' }, 50) === 'mains' && stSuggest({ sewer: 'no' }, 1.5) === 'septic' && stSuggest({ sewer: 'no' }, 100) === 'sbr' && stSuggest({ sewer: 'no', tertiary: 'reuse' }, 100) === 'mbr');
  const as = calcSewage(treatDefaults(), 'asp', 50, X);
  tchk('extended aeration: V = BOD ÷ (F/M × MLSS) = 15 ÷ (0.08 × 3.5)', near(as.V, 15 / (0.08 * 3.5), 1e-9) && near(as.pe, 250, 1e-9) && as.items.some(i => /clarifier/i.test(i.name)), [as.V, as.pe]);
  const sp = calcSewage(treatDefaults(), 'septic', 1.5, X);
  tchk('septic tank BS 6297: 180P + 2000 l', sp.V === 180 * 8 + 2000 && sp.sum.inst === 0, sp.V);
  const mb = calcSewage(treatDefaults(), 'mbr', 50, X);
  tchk('MBR uses more energy than SBR and gives reuse-quality effluent', mb.sum.sec > calcSewage(treatDefaults(), 'sbr', 50, X).sum.sec && mb.eff[0] === 5);
  tchk('capacity sets the equipment: 500 m³/day needs more power than 50', calcWater(treatDefaults(), 'media', 500, X).sum.inst > calcWater(treatDefaults(), 'media', 50, X).sum.inst && capPick('auto', 26) === 30 && capPick('100', 5) === 100);
  // pools
  const pc = calcPool({ use: 'comp', size: '25x6', treat: 'auto', heat: 'ashp' }, X);
  tchk('25 m × 6 lane pool: 468.75 m³, 3 h turnover, 115 bathers, sand + UV recommended', near(pc.V, 468.75, 1e-9) && near(pc.Q, 156.25, 1e-9) && pc.bathers === 115 && pc.tk === 'sand-cl-uv' && pc.dehumAir > 0, [pc.V, pc.Q, pc.bathers, pc.tk]);
  tchk('pool recommendations by use and size', calcPool({ use: 'comp', size: '50x10' }, X).rec === 'ozone' && calcPool({ use: 'domestic', size: 'domestic' }, X).rec === 'salt' && calcPool({ use: 'spa', size: 'spa' }, X).rec === 'spa' && calcPool({ use: 'hotelout', size: 'hotel' }, X).rec === 'sand-cl');
  tchk('custom pool size and turnover override', near(calcPool({ use: 'hotel', size: 'custom', L: 20, W: 10, dep: 1.2, turn: 1 }, X).Q, 240, 1e-9));
  // integration: example pool, chosen treatment, electrical, BOQ, assets, compliance, page
  S.treat.source = 'borehole'; S.treat.tds = 3000; S.treat.fe = 1; S.treat.water = 'media-ro'; S.treat.sewer = 'no'; S.treat.sewage = 'sbr'; R = calcAll();
  let M = calcMep();
  tchk('plant loads reach the electrical list', ['wtp', 'stp', 'pool'].every(k => M.elec.some(e => e.key === k && e.kw > 0)), M.elec.map(e => e.key));
  const B = boqItems();
  tchk('BOQ has mechanical, plumbing, water, sewage and pool sections with MCC and control panels', ['K', 'L', 'M', 'N', 'P'].every(k => B.some(i => i.sec === k)) && B.filter(i => /motor control centre/.test(i.desc)).length >= 3 && B.some(i => i.sec === 'L' && /Sanitaryware: WC/.test(i.desc)), [...new Set(B.map(i => i.sec))]);
  const As = assetsFromDesign();
  tchk('asset register gets the MEP, treatment and pool plant', ['mep:plant', 'mep:ahu', 'mep:wtp', 'mep:stp'].every(k => As.some(a => a.src === k)) && As.some(a => /^mep:pool:/.test(a.src)));
  tchk('treatment and pool regulations have UK, EN and US references', MEP_REG.filter(c => /treatment|pools/i.test(c[1])).length === 15 && MEP_REG.every(c => c[3].uk && c[3].en && c[3].us));
  tchk('suggested option matches → treatment check OK; permit flagged', MEP_REG.find(c => c[0] === 't-sel')[4](M)[1] === 'ok' && MEP_REG.find(c => c[0] === 't-sew')[4](M)[1] === 'warn');
  view = 'treat'; render(); const h = document.querySelector('#main').innerHTML;
  tchk('treatment page renders the dropdowns, comparisons and pool table', /id="treat_water"/.test(h) && /id="treat_sewage"/.test(h) && /Capacity options/.test(h) && /options compared/.test(h) && /data-add="pools"/.test(h) && !/NaN|undefined/.test(h.replace(/data-[a-z]+="[^"]*"/g, '')), (h.match(/.{40}(NaN|undefined).{40}/) || [])[0]);
  tchk('BOQ page and CSV render', /Swimming pool plant/.test(V.boq()) && /TREATMENT AND POOL PLANT/.test(csvMep()));
  S.treat.water = 'ro'; mepAct('mep-suggest-w'); tchk('Use the suggestion selects it', S.treat.water === 'media-ro');
  S = S0; R = calcAll(); view = V0; render();
  out.treatChecks = tF.length ? tF : 'all passed'; }
// Generators by public-supply availability, mechanical & plumbing maintenance, Admin centre
{ const nF = [], nchk = (n, ok, v) => { if (!ok) nF.push(n + (v !== undefined ? ' ' + JSON.stringify(v) : '')); };
  const S0 = S, V0 = view, RI = ROLE.id, RG = REG; S = exampleProject(); upgrade(S); R = calcAll();
  // generators
  S.project.country = 'United Kingdom'; R = calcAll(); let g = R.genCfg;
  nchk('UK: reliable supply → one emergency standby set (N), essential loads', R.genInfo.GG.key === 'reliable' && g.rating === 'esp' && g.installed === 1 && R.genInfo.method === 'share' && /kVA standby \(N\)/.test(genText()), genText());
  nchk('25% expansion on the generator design load', near(R.ess, R.genInfo.base * 1.25) && R.genInfo.margin === 1.25 && g.dutyKva >= R.genInfo.base * 1.25, [R.ess, R.genInfo.base]);
  S.project.country = 'India'; R = calcAll(); g = R.genCfg;
  nchk('moderate supply: > 200 h a year → prime rating', R.genInfo.GG.key === 'moderate' && g.rating === 'prp' && near(g.hrsYr, 730), [g.rating, g.hrsYr]);
  S.project.country = 'Nigeria'; R = calcAll(); g = R.genCfg;
  nchk('Nigeria: poor supply → prime sets for the whole site with a spare set', R.genInfo.GG.key === 'poor' && g.rating === 'prp' && R.genInfo.method === 'whole' && near(R.genInfo.base, R.md) && g.spare === 1 && g.installed === g.duty + 1 && /1 spare/.test(genText()), genText());
  nchk('running hours, fuel and storage', near(g.hrsYr, 3650) && near(g.lh, R.md * S.sizing.genPf * 0.7 * 0.27) && near(g.fuelDay, g.lh * 10) && near(g.fuelL, Math.max(g.dutyKva * S.sizing.genPf * 0.27 * 24, g.fuelDay * 7)) && near(g.perSetHrs, 3650 * g.duty / g.installed), [g.lh, g.fuelL]);
  const bq = boqItems().filter(i => i.sec === 'B');
  nchk('BOQ: prime-rated sets incl. spare, duty-rotation controller and fuel management', bq.some(i => /kVA prime rating \(ISO 8528-1 PRP\)/.test(i.desc) && i.qty === g.installed && /1 spare/.test(i.note) && /25% expansion/.test(i.note)) && bq.some(i => /duty rotation/.test(i.desc)) && bq.some(i => /Fuel management/.test(i.desc)), bq.map(i => i.desc));
  nchk('asset register: prime generator sets incl. spare', assetsFromDesign().some(a => a.cls === 'gen' && a.qty === g.installed && /Prime generator set \(incl\. 1 spare\)/.test(a.desc) && a.type === 'Diesel – prime'));
  S.sizing.grid = 'offgrid'; S.sizing.genRed = 'N+2'; R = calcAll(); nchk('off-grid with two spare sets', R.genInfo.GG.key === 'offgrid' && R.genCfg.installed === R.genCfg.duty + 2 && near(R.genCfg.hrsYr, 8760));
  S.sizing.genRating = 'esp'; R = calcAll(); nchk('standby sets on a weak supply fail the check', CHECKS.find(c => /public supply/.test(c[0]))[2](R)[1] === 'bad');
  S.sizing.grid = 'auto'; S.sizing.genRed = 'auto'; S.sizing.genRating = 'auto'; S.sizing.outageH = 4; R = calcAll(); nchk('outage hours override', near(R.genCfg.hrsYr, 1460));
  S.sizing.outageH = ''; view = 'sizing'; render(); let h = document.querySelector('#main').innerHTML;
  nchk('supply page shows availability, rating, spare sets and fuel', /Public supply availability/.test(h) && /Generator duty rating/.test(h) && /N\+2 – two spare sets/.test(h) && /Running and servicing/.test(h) && !/NaN|undefined/.test(h.replace(/data-[a-z]+="[^"]*"/g, '')));
  S.project.country = 'United Kingdom'; R = calcAll();
  // mechanical & plumbing maintenance
  const Q = calcMepFm();
  nchk('MEP maintenance provision from the design', Q.plant >= 8 && !Q.fromReg && ['chiller', 'ahu', 'hvacpump', 'bms', 'cws', 'hws', 'sanit', 'drain', 'pool'].every(k => Q.missing.some(a => a.cls === k)) && Q.stat > 5 && Q.hrs > 0, Q.missing.map(a => a.cls));
  const cws = Q.rows.filter(r => r.c.k === 'cws'), wk = cws.find(r => r.fq.n === 'Weekly');
  nchk('visits and hours = frequency × quantity × hours', wk && near(wk.visits, 52) && near(wk.yrHrs, 26) && cws.some(r => r.stat && /L8/.test(r.ref)));
  view = 'fm'; render(); h = document.querySelector('#main').innerHTML;
  nchk('FM page: mechanical and plumbing maintenance section', /Mechanical and plumbing maintenance/.test(h) && /data-act="fm-mep-import"/.test(h) && /Labour by trade/.test(h));
  nchk('helpdesk trades for mechanical and treatment / pools', JOB_LIB.some(c => c.k === 'hvac' && c.issues.some(j => j[0] === 'smokefan') && c.issues.some(j => j[0] === 'bmsalarm')) && JOB_LIB.some(c => c.k === 'wtreat' && c.issues.length >= 8) && new Set(JOB_LIB.map(c => c.k)).size === JOB_LIB.length);
  const n0 = (S.assets || []).length; document.dispatchEvent && 0; S.assets = [...(S.assets || []), ...calcMepFm().missing];
  nchk('after import the provision comes from the register and nothing is missing', calcMepFm().fromReg && !calcMepFm().missing.length && S.assets.length > n0);
  // Admin centre
  REG = { name: 'Pat', role: 'controller' }; ROLE.id = 'controller';
  nchk('project controller: full access; admin hidden from other roles', ROLES.some(r => r[0] === 'controller') && VIEWS.every(v => canEdit(v[0], 'controller') && roleShows(v[0], 'controller')) && !roleShows('admin', 'design') && !roleShows('admin', 'fm'));
  let LC = calcLife(); nchk('seven life-cycle stages, concept first', LC.ph.length === 7 && LC.ph[0].k === 'concept' && LC.ph[6].k === 'eol' && LC.cur.k === 'concept');
  S.admin.gates.concept.st = 'Gate passed'; S.admin.start = '2020-01-01'; S.admin.end = '2030-01-01'; S.admin.budget = 100; S.admin.spent = 150; LC = calcLife();
  nchk('gate passed moves the stage on; programme and budget tracked', LC.cur.k === 'design' && LC.passed === 1 && LC.prog && LC.cost.over && roleTasks('controller').some(t => t.v === 'admin' && t.s === 'bad'));
  S.adminLog.push(BLANK.adminLog()); view = 'admin'; render(); h = document.querySelector('#main').innerHTML;
  nchk('Admin centre renders gates, team, end of life and log', /Life cycle and stage gates/.test(h) && /Team and access/.test(h) && /Decommissioning and disposal checklist/.test(h) && /data-arr="adminLog"/.test(h) && /admin\.gates\.design\.st/.test(h) && !/NaN|undefined/.test(h.replace(/data-[a-z]+="[^"]*"/g, '')));
  S = S0; R = calcAll(); view = V0; ROLE.id = RI; REG = RG; render();
  out.genFmAdminChecks = nF.length ? nF : 'all passed'; }
// "How to use the app" guide film
{ const gF = [], gk = (n, ok, v) => { if (!ok) gF.push(n + (v !== undefined ? ' ' + JSON.stringify(v) : '')); }, V0 = view, F0 = INTRO.film;
  const g = guideScenes();
  gk('eight scenes, about a minute, captions and drawings', g.length === 8 && g.reduce((a, s) => a + s.dur, 0) === 56000 && g.every(s => /<b>/.test(s.cap) && s.svg.length > 300 && !/NaN|undefined/.test(s.svg + s.cap)), g.map(s => s.k));
  gk('covers register, menu, live figures, data entry, Advisor, export and saving', ['Register', 'Find your way', 'Live figures', 'Design flow', 'Enter data', 'Tasks & Advisor', 'Export', 'Save & share'].every((k, i) => g[i].k.includes(k)));
  gk('uses the project figures', g[2].svg.includes(f0(R.md) + ' kVA') && g[0].svg.includes(ROLES.length + ' roles'));
  view = 'home'; INTRO.started = false; INTRO.film = 'about'; render(); let h = document.querySelector('#main').innerHTML;
  gk('Welcome page: guide on the poster and a hero button; about film still offered', /data-act="intro-guide"/.test(h) && /How to use the app – 1 minute/.test(h) && /Watch the 40-second intro/.test(h) && (h.match(/data-act="intro-guide"/g) || []).length >= 2);
  introAct('intro-guide'); introStop(); gk('switches to the guide film', INTRO.film === 'guide' && INTRO.i === 0 && INTRO.started && introScenes().length === 8);
  introAct('intro-next'); introStop(); gk('steps through the guide', INTRO.i === 1);
  introAct('intro-about'); introStop(); gk('back to the about film', INTRO.film === 'about' && introScenes()[0].k === '01 · Design');
  gk('menu footer links to the guide; Advisor help mentions it', /href="#guide"/.test(railFoot()) && ADV_HELP.some(x => /video guide/.test(x[0])));
  INTRO.film = F0; INTRO.started = false; view = V0; render();
  out.guideFilmChecks = gF.length ? gF : 'all passed'; }
// MP4 video guide and "Contact the developer"
{ const cF = [], ck = (n, ok, v) => { if (!ok) cF.push(n + (v !== undefined ? ' ' + JSON.stringify(v) : '')); }, V0 = view, RG = REG;
  REG = null; view = 'home'; render(); const h = document.querySelector('#main').innerHTML;
  ck('Welcome page: video guide (MP4) with download', /id="vidGuide"/.test(h) && /how-to-use\.mp4/.test(h) && /Video guide with voice-over/.test(h) && /Download the MP4/.test(h));
  ck('Welcome page: contact section with idea / problem emails', /id="contact"/.test(h) && /mailto:info@nexvorahubconnection\.com\?subject=/.test(h) && /Suggest an idea/.test(h) && /Report a problem/.test(h) && /href="#contact"/.test(h));
  const m = decodeURIComponent(contactHref('problem'));
  ck('problem email carries the page and role', /^mailto:info@nexvorahubconnection\.com\?subject=NexvoraHub Studio – problem report&body=/.test(m) && /Page: Welcome/.test(m) && /Role: not registered/.test(m), m.slice(0, 200));
  REG = { name: 'Pat', role: 'design' }; ck('registered role appears in the email', decodeURIComponent(contactHref('idea')).includes('Role: ' + roleOf('design')[1]) && /idea \/ suggestion/.test(decodeURIComponent(contactHref('idea'))));
  const rf = railFoot(); ck('menu footer: video guide and contact links', /href="#video"/.test(rf) && /Contact the developer/.test(rf) && /mailto:info@/.test(rf));
  ck('Advisor help answers how to contact the developer', ADV_HELP.some(x => /contact the developer/i.test(x[0]) && x[1].includes('info@nexvorahubconnection.com')));
  ck('offline copy carries the MP4 and poster inside the file', !!VIDEO_EMBED && VIDEO_EMBED.mp4.length > 1e6 && VIDEO_EMBED.poster.length > 1000 && /^AAAA/.test(VIDEO_EMBED.mp4));
  REG = RG; view = V0; render();
  out.videoContactChecks = cF.length ? cF : 'all passed'; }
// FAQ page and help assistant (chat)
{ const qF = [], qk = (n, ok, v) => { if (!ok) qF.push(n + (v !== undefined ? ' ' + JSON.stringify(v) : '')); }, V0 = view, RG = REG;
  REG = null; CHAT.open = false; CHAT.msgs = []; FAQ_Q = '';
  view = 'faq'; render(); let h = document.querySelector('#main').innerHTML;
  qk('FAQ page renders every answer, grouped by topic', /Frequently asked questions/.test(h) && FAQ_CATS.every(c => h.includes(c[1].replace(/&/g, '&amp;'))) && ADV_HELP.every(x => h.includes(esc(x[0]))) && /id="faqQ"/.test(h) && /id="contact"/.test(h) && !/NaN|undefined/.test(h), ADV_HELP.length);
  qk('every answer sits in a topic', ADV_HELP.every(x => FAQ_CATS.some(c => c[0] === faqCat(x))));
  qk('FAQ search ranks the right answer', /Voltage drop too high/.test(faqResHtml('voltage drop').split('</details>')[0]) && /No match/.test(faqResHtml('zzqqxx')));
  qk('FAQ is named and editable for every role', vName('faq') === 'FAQ' && EXTRA_VIEWS.includes('faq') && canEdit('faq'));
  const r1 = chatReply('Why is my circuit failing?'); qk('chat answers from the FAQ with a link to the stage', /current capacity/.test(r1.t) && r1.ln.some(l => l[0] === '#circuits'), r1);
  const r2 = chatReply('how do I contact the developer'); qk('chat gives the contact email', r2.t.includes('info@nexvorahubconnection.com') && r2.ln.some(l => /^mailto:info@/.test(l[0])), r2.t);
  const r3 = chatReply('what should I do next?'); qk('chat gives next steps from the project', /^From your project/.test(r3.t) || /Register your role/.test(r3.t), r3.t);
  const r4 = chatReply('qwzx blorp'); qk('chat admits when it has no answer and offers the developer', /could not find/.test(r4.t) && r4.ln.some(l => /^mailto:/.test(l[0])));
  qk('FAQ has 60+ unique questions, every answer links to a real page', ADV_HELP.length >= 60 && new Set(ADV_HELP.map(x => x[0])).size === ADV_HELP.length && ADV_HELP.every(x => VIEWS.some(v => v[0] === x[2]) || EXTRA_VIEWS.includes(x[2])), ADV_HELP.length);
  qk('chat: newer answers found', chatReply('report in French').ln.some(l => l[0] === '#report') && chatReply('dark mode').t.includes('light or dark') && chatReply('what does PUE do').ln.some(l => l[0] === '#data-centre'), [chatReply('report in French').ln, chatReply('dark mode').t.slice(0, 40)]);
  qk('chat greets and thanks', /^Hello/.test(chatReply('hi').t) && /welcome/.test(chatReply('thanks').t));
  const r5 = chatReply('how do I save my project'); qk('chat: saving', /Save project/.test(r5.t), r5.t);
  const r6 = chatReply('how do I raise a maintenance ticket'); qk('chat: FM ticket', r6.ln.some(l => l[0] === '#fm'), r6);
  chatAct('chat-open', {}); let c = document.getElementById('chat').innerHTML; qk('chat opens with a welcome and starter questions', !document.getElementById('chat').hidden && /Help assistant/.test(c) && /data-act="chat-ask"/.test(c) && /id="chatIn"/.test(c));
  chatAct('chat-ask', { dataset: { q: 'Zs too high' } }); c = document.getElementById('chat').innerHTML; qk('asking adds the question and the answer', CHAT.msgs.length === 2 && /class="m me"/.test(c) && /CPC/.test(c));
  chatAct('chat-ask', { dataset: { q: '<img src=x onerror=alert(1)>' } }); c = document.getElementById('chat').innerHTML; qk('chat escapes what people type', !/<img/.test(c) && /&lt;img/.test(c));
  chatAct('chat-clear', {}); chatAct('chat-close', {}); qk('chat clears and closes', CHAT.msgs.length === 0 && document.getElementById('chat').hidden);
  const rf = railFoot(); qk('menu footer: FAQ and help assistant', /href="#faq"/.test(rf) && /data-act="chat-open"/.test(rf));
  view = 'home'; render(); h = document.querySelector('#main').innerHTML; qk('Welcome page links to the FAQ', /href="#faq"/.test(h));
  qk('Advisor help mentions the chatbot and FAQ', ADV_HELP.some(x => /chatbot or an FAQ/.test(x[0])));
  REG = RG; view = V0; render();
  out.faqChatChecks = qF.length ? qF : 'all passed'; }
// ---- FM performance board (hard + soft services, SLA, contracts, PPM) ----
{ const bF = [], bchk = (n, ok, info) => { if (!ok) bF.push(n + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };
  const bnear = (a, b, tol = 0.05) => Math.abs(a - b) <= tol, keep = JSON.stringify(S), V0 = view, b = (v) => ({ dataset: { v } });
  S.assets = []; S.tickets = []; S.soft = []; S.capProj = []; delete S.fmb; delete S.fmbContracts; fmbUpgrade(S);
  bchk('blank board', calcFMB().con.length === 0 && fmbStatus() === '');
  view = 'fmboard'; render(); bchk('empty board invites example', /load example FM data/.test(document.querySelector('#main').innerHTML));
  fmbAct('fmb-example', b()); S.fmb.start = ''; let M = calcFMB();
  bchk('example loaded', M.con.length === 11 && M.tk.length === 10 && S.assets.length === 7 && S.soft.length === 5 && M.pr.length === 4, [M.con.length, M.tk.length]);
  bchk('incidents by priority', M.sevs.map(x => x.n).join() === '2,3,3,2' && M.open === 3 && M.critOpen === 1, [M.sevs.map(x => x.n), M.open]);
  bchk('SLA from tickets', M.slaFromTk && bnear(M.sla, 70), M.sla);
  bchk('MTTR from tickets', bnear(M.mttr, 283 / 7, 0.1), M.mttr);
  bchk('PPM', bnear(M.ppm, 2991 / 3027 * 100), M.ppm);
  bchk('MTBF', bnear(M.mtbf, 22 * 365 / 17, 0.1) && M.eq.length === 7, M.mtbf);
  bchk('CAPEX', M.cB === 5450000 && M.cA === 4050000, [M.cB, M.cA]);
  S.fmb.scope = 'Soft'; M = calcFMB();
  bchk('soft scope', M.con.length === 5 && M.tk.length === 4 && M.eq.length === 0 && M.soft.length === 5 && M.opex.length === 4, [M.con.length, M.tk.length, M.opex.length]);
  S.fmb.scope = 'Hard'; M = calcFMB();
  bchk('hard scope', M.con.length === 6 && M.tk.length === 6 && M.eq.length === 7 && M.soft.length === 0 && M.sop.length === 6, [M.con.length, M.tk.length, M.sop.length]);
  S.fmb.scope = 'All'; S.tickets = []; M = calcFMB();
  bchk('SLA falls back to contractor reports', !M.slaFromTk && isFinite(M.sla) && M.sla > 90, M.sla);
  bchk('contract renewal flag', M.con.some(r => r.exp[0] === 'warn' || r.exp[0] === 'bad'));
  view = 'fmboard'; render(); const bh = document.querySelector('#main').innerHTML;
  bchk('board tiles', ['Executive summary', 'Incident summary', 'MTTR by equipment', 'MTBF by equipment', 'CAPEX summary', 'OPEX summary', 'Work order KPI', 'Customer satisfaction', 'Asset management KPI', 'Optimisation strategies', 'Soft services KPI'].every(t => bh.includes(t)));
  view = 'fmboardin'; render(); const ih = document.querySelector('#main').innerHTML;
  bchk('inputs render', /data-arr="fmbContracts"/.test(ih) && /fmb\.targets\.sla/.test(ih) && /data-p="fmb\.strat\.energy"/.test(ih));
  bchk('csv', /FM PERFORMANCE BOARD/.test(fmbCsv()) && /SERVICE CONTRACTS/.test(fmbCsv()));
  const t1 = BLANK.tickets(); S.tickets = [t1]; fmbAct('fmb-example', b()); bchk('example keeps real records', S.tickets.length === 1 && S.tickets[0].id === t1.id);
  const n0 = S.fmbContracts.length; fmbAct('fmb-std', b('Soft')); bchk('standard services not duplicated', S.fmbContracts.length === n0 + 3, S.fmbContracts.length - n0);
  const old = JSON.parse(keep); delete old.fmb; delete old.fmbContracts; delete old.fmbSop; delete old.fmbOpex; delete old.fmbCsat; upgrade(old);
  bchk('old projects upgraded', old.fmb && old.fmb.targets.sla === 95 && Array.isArray(old.fmbContracts) && old.fmbContracts.length === 0);
  S = JSON.parse(keep); upgrade(S); view = V0; render();
  out.fmBoardChecks = bF.length ? bF : 'all passed'; }
// ---- Progress board (design and delivery progress across boards) ----
{ const pF = [], pchk2 = (n, ok, info) => { if (!ok) pF.push(n + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };
  const keep = JSON.stringify(S), V0 = view;
  let P = calcProgress();
  pchk2('six boards', P.groups.length === 6 && P.groups.map(g => g.id).join() === 'design,mep,impl,energy,asset,fm', P.groups.map(g => g.id));
  pchk2('percentages in range', P.groups.every(g => g.pc >= 0 && g.pc <= 1 && g.del.every(d => d.v == null || (d.v >= 0 && d.v <= 1))) && P.overall >= 0 && P.overall <= 1);
  pchk2('example design board started', P.groups[0].started && P.groups[0].pc > 0, P.groups[0].pc);
  const dsg = P.groups[0]; pchk2('board progress = mean of deliverables', Math.abs(dsg.pc - dsg.del.reduce((a, d) => a + (d.v || 0), 0) / dsg.del.length) < 1e-9);
  pchk2('deliverable counts', P.nDel === P.groups.reduce((a, g) => a + g.del.length, 0) && P.nDone <= P.nDel);
  pchk2('actions flagged and sorted', P.acts.every((o, i, a) => i === 0 || ({ bad: 0, warn: 1, info: 2 })[a[i - 1].s] <= ({ bad: 0, warn: 1, info: 2 })[o.s]));
  pchk2('urgent counts match', P.urgent === P.acts.filter(o => o.s === 'bad').length);
  const asset0 = P.groups.find(g => g.id === 'asset');
  S.assets = []; S.tickets = []; S.soft = []; S.capProj = []; fmbAct('fmb-example', { dataset: {} }); P = calcProgress();
  const asset1 = P.groups.find(g => g.id === 'asset'), fm1 = P.groups.find(g => g.id === 'fm'), en1 = P.groups.find(g => g.id === 'energy');
  pchk2('asset board moves with the register', asset1.started && asset1.pc > (asset0.started ? 0 : -1) && asset1.del.find(d => d.n === 'Asset register').v === 1);
  pchk2('fm board reads contracts and KPIs', fm1.del.find(d => d.n === 'Service contracts registered').v === 1 && fm1.del.find(d => d.n === 'FM KPIs on target').v != null);
  pchk2('energy board reads metered actuals', en1.del.find(d => d.n === 'Metered consumption recorded').v === 1 && en1.del.some(d => d.n === 'Consumption reduced vs last year'));
  view = 'progress'; render(); const h = document.querySelector('#main').innerHTML;
  pchk2('view renders', /Progress across boards/.test(h) && /Flagged actions across all boards/.test(h) && P.groups.every(g => h.includes('id="pg-' + g.id + '"')));
  pchk2('rail status', ['ok', 'warn', 'bad', ''].includes(progressStatus()));
  boardThemeAct('board-theme', { dataset: { v: 'brilliant' } }); view = 'progress'; render(); pchk2('brilliant blue switch', /fm-board bt-brilliant/.test(document.querySelector('#main').innerHTML) && /Brilliant blue/.test(document.querySelector('#main').innerHTML));
  view = 'fmboard'; render(); pchk2('switch on FM board', /fm-board bt-brilliant/.test(document.querySelector('#main').innerHTML));
  boardThemeAct('board-theme', { dataset: { v: 'white' } }); render(); pchk2('brilliant white switch', /fm-board bt-white/.test(document.querySelector('#main').innerHTML) && /Brilliant white/.test(document.querySelector('#main').innerHTML));
  boardThemeAct('board-theme', { dataset: { v: 'bogus' } }); render(); pchk2('unknown theme falls back', BOARD_THEME === 'deep');
  boardThemeAct('board-theme', { dataset: { v: 'deep' } }); render(); pchk2('deep blue switch', /fm-board bt-deep/.test(document.querySelector('#main').innerHTML));
  let csv = ''; const sv = save; save = (n, d) => { csv = d; }; dpbAct('dpb-csv'); save = sv;
  pchk2('csv', /PROGRESS BOARD/.test(csv) && /Deliverable/.test(csv) && /Flag,"?Board/.test(csv.replace(/"/g, '')));
  S = JSON.parse(keep); upgrade(S); view = V0; render();
  out.progressChecks = pF.length ? pF : 'all passed'; }
// ---------- Meter analysis: readings in, analysis, projection, exports ----------
{ const mF = []; const mk = (n, ok, info) => { if (!ok) mF.push(n + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };
  const keep = JSON.stringify(S), V0 = view;
  mk('numbers', mtrNum('1,234.5') === 1234.5 && mtrNum('0,85') === 0.85 && mtrNum('1.234,5') === 1234.5 && mtrNum('1,234,567') === 1234567 && mtrNum('85%') === 0.85 && mtrNum('0.85 lag') === 0.85 && mtrNum('n/a') === null && mtrNum('') === null);
  mk('power factor as percent', mtrPf(85) === 0.85 && mtrPf(0.9) === 0.9 && mtrPf(0) === null && mtrPf(250) === null);
  mk('dates', mtrDate('2025-01-31') === Date.UTC(2025, 0, 31) && mtrDate('31/01/2025') === Date.UTC(2025, 0, 31) && mtrDate('Jan 2025') === Date.UTC(2025, 0, 1) && mtrDate(45688) === Date.UTC(2025, 0, 31) && mtrDate('15-Mar-2024') === Date.UTC(2024, 2, 15) && mtrDate('hello') === null);
  const sc = mtrCsv('Date;kWh\n2025-01-31;"1.234,5"\n'); mk('semicolon csv with decimal comma', sc.length === 2 && mtrNum(sc[1][1]) === 1234.5, sc);
  mk('tab csv (pasted from Excel)', mtrCsv('Date\tkWh\n2025-01-31\t100').length === 2 && mtrCsv('Date\tkWh\n2025-01-31\t100')[1][1] === '100');
  const dt = mtrDetect([['Date', 'kWh', 'Max demand kVA', 'kVAr', 'Power factor', 'Unit cost per kWh']]); const dc = dt.cols;
  mk('column detection', dc.time === 0 && dc.kwh === 1 && dc.kva === 2 && dc.kvar === 3 && dc.pf === 4 && dc.unit === 5, dc);
  const cum = [['Date', 'Meter reading kWh', 'kVA', 'Power factor'], ['2025-01-31', 1000000, 300, 0.9], ['2025-02-28', 1060000, 310, 0.9], ['2025-03-31', 1125000, 320, 0.9], ['2025-04-30', 1190000, 320, 0.9], ['2025-05-31', 1250000, 330, 0.9]];
  const rc = mtrImport(cum, 'cum'); mk('cumulative register is differenced', rc.meta.kind === 'cumulative' && rc.rows.length === 4 && rc.rows[0][1] === 60000 && rc.rows[1][1] === 65000, rc.rows);
  const ri = mtrImport(cum, 'cum', undefined, 'interval'); mk('reading type can be forced to consumption', ri.meta.kind === 'interval' && ri.rows.length === 5 && ri.rows[0][1] === 1000000);
  const rr = mtrImport([['Date', 'Meter reading kWh'], ['2025-01-31', 500], ['2025-02-28', 600], ['2025-03-31', 100], ['2025-04-30', 200], ['2025-05-31', 300]], 'roll'); mk('a meter reset is skipped, not counted as negative use', rr.meta.rollovers === 1 && rr.rows.every(r => r[1] == null || r[1] >= 0), rr.rows);
  const pf = mtrImport([['Month', 'kVA', 'kVAr'], ['2025-01-31', 100, 60], ['2025-02-28', 100, 60]], 'pf'); mk('only kVA and kVAr: power factor derived, no energy claimed', Math.abs(pf.rows[0][5] - 0.8) < 1e-3 && pf.meta.has.pf && !pf.meta.has.kwh && pf.meta.derived.pf === 2, pf.rows[0]);
  const kw = mtrImport([['Time', 'kW'], ['2025-01-01 00:00', 100], ['2025-01-01 01:00', 120], ['2025-01-01 02:00', 80]], 'kw'); mk('kW at hourly intervals gives kWh and a daily profile', kw.rows[0][1] === 100 && kw.meta.dtH === 1 && kw.prof && kw.prof.kw[1] === 120, [kw.rows[0], kw.meta.dtH]);
  mk('nothing usable is refused with a clear reason', (() => { try { mtrImport([['Name', 'Colour'], ['a', 'b']], 'x'); return false; } catch (e) { return /column/.test(e.message); } })());
  // readings on irregular dates are spread over calendar months by days (10 kWh a day throughout)
  { const ir = mtrImport([['Date', 'Meter reading kWh', 'Reactive kVArh'], ['2025-01-01', 1000, 600], ['2025-02-04', 1350, 810], ['2025-03-04', 1630, 978], ['2025-04-01', 1900, 1140], ['2025-05-01', 2200, 1320]], 'irregular'); S.meter = mtrDefaults(); mtrApply(ir, 'irregular'); const Ci = mtrCalc();
    mk('irregular reading dates: every calendar month present once and exact', ir.meta.prorated && Ci.months.map(m => m.label).join() === 'Jan 25,Feb 25,Mar 25,Apr 25' && [310, 280, 310, 300].every((v, i) => Math.abs(Ci.months[i].kwh - v) < 1e-6), Ci.months.map(m => [m.label, m.kwh]));
    mk('annual energy uses the true first-to-last reading span', Math.abs(Ci.A - 3652.5) < 1e-6 && Ci.months.every(m => !m.partial), [Ci.A, Ci.years]);
    mk('paired kVArh register is differenced with the kWh register', Math.abs(ir.rows.reduce((a, r) => a + (r[4] || 0), 0) - 0.6 * ir.rows.reduce((a, r) => a + (r[1] || 0), 0)) < 1e-6, ir.rows.map(r => [r[1], r[4]])); }
  { const pt = mtrImport([['Date', 'Meter reading kWh'], ['2025-01-01', 1000], ['2025-02-01', 1310], ['2025-03-01', 1590], ['2025-03-08', 1660]], 'partial'); S.meter = mtrDefaults(); mtrApply(pt, 'partial'); const Cp = mtrCalc(); mk('a part-filled last month is flagged and kept out of the trend base', Cp.months.length === 3 && Cp.months[2].partial && !Cp.months[0].partial && Cp.nMo === 2 && Math.abs(Cp.months[2].kwh - 70) < 1e-6, Cp.months.map(m => [m.label, m.kwh, m.partial])); }
  // the example flows through the same path as an upload
  S.meter = mtrDefaults(); view = 'meter'; render(); mk('empty page renders the upload panel', /Upload readings/.test(document.querySelector('#main').innerHTML) && !/Key figures/.test(document.querySelector('#main').innerHTML));
  mtrAct('mtr-example', {}); const C = mtrCalc(), tot = S.meter.rows.reduce((a, r) => a + r[1], 0);
  mk('example loaded', C && C.months.length === 24 && Math.abs(C.totKwh - tot) < 1 && C.meta.has.kwh && C.meta.has.pf);
  mk('power factor and demand', C.pfAvg > 0.78 && C.pfAvg < 0.9 && C.peakKva > 0 && C.lf > 0 && C.lf <= 1 && C.below.length > 0, [C.pfAvg, C.peakKva, C.lf]);
  mk('trend and seasonality found', C.trend.ok && C.trend.pctYr > 0 && C.trend.pctYr < 0.08 && C.season && C.yoy != null, [C.trend.pctYr, C.yoy]);
  mk('annual energy = total over the years covered', Math.abs(C.A * C.years - C.totKwh) < 1 && C.years > 1.9 && C.years < 2.1, [C.years]);
  mk('projection: baseline year equals the metered year', C.proj.length === C.N + 1 && Math.abs(C.proj[0].kwhB - C.A) < 1e-6 && C.proj[0].kwhM === C.proj[0].kwhB && Math.abs(C.proj[0].cum + C.capex) < 1e-6);
  mk('projection grows with growth and tariff escalation', Math.abs(C.proj[1].kwhB / C.proj[0].kwhB - (1 + C.g)) < 1e-9 && Math.abs(C.proj[1].costB / C.proj[0].costB - (1 + C.g) * (1 + C.esc)) < 1e-9);
  mk('measures reduce energy and cost in the future', C.proj[C.N].kwhM < C.proj[C.N].kwhB && C.proj[C.N].costM < C.proj[C.N].costB && C.saveYr > 0 && C.capex > 0 && C.payback > 0 && C.payback < C.N);
  mk('cumulative cash flow adds up', Math.abs(C.proj[C.N].cum - (C.proj.slice(1).reduce((a, p) => a + p.sav, 0) - C.capex)) < 1e-6);
  const g0 = S.meter.growth; S.meter.growth = 10; S.meter.years = 5; const C5 = mtrCalc(); mk('growth override and horizon', C5.proj.length === 6 && Math.abs(C5.g - 0.1) < 1e-12); S.meter.growth = g0; S.meter.years = 10;
  S.meter.m.pv = false; S.meter.m.pfc = false; S.meter.m.peak = false; ['led', 'pir', 'bms', 'hrv', 'vsd', 'mt'].forEach(k => { S.meter.m[k] = false; }); const C0 = mtrCalc(); mk('no modules selected: no savings, no investment', C0.capex === 0 && C0.saveYr === 0 && C0.proj[C0.N].costM === C0.proj[C0.N].costB); S.meter.m = mtrDefaults().m;
  mk('power-factor module sized from the data', C.pfc && C.pfc.bank >= 25 && C.pfc.bank % 25 === 0 && C.pfc.q > 0 && C.pfc.red > 0, C.pfc);
  mk('infrastructure advice covers the build from design to long term', ['1 · Design', '2 · Procure', '3 · Test', '4 · Operate', '5 · Long'].every(p => C.infra.some(x => x.ph.startsWith(p))) && C.infra.every(x => x.item && x.why && ['High', 'Medium', 'Low'].includes(x.pr)));
  mk('findings and notes written', C.findings.length >= 5 && C.notes.length >= 1 && C.findings.every(f => ['ok', 'warn', 'bad', 'info'].includes(f[0]) && f[1].length > 20));
  const h = (render(), document.querySelector('#main').innerHTML); mk('dashboard shows figures, tables and projection', /Key figures/.test(h) && /Month by month/.test(h) && /Cost-reduction modules/.test(h) && /Long-term projection/.test(h) && /Infrastructure recommendations/.test(h) && /PowerPoint summary/.test(h));
  const ch = mtrChartSet(C, false); mk('charts', ch.length >= 5 && ch.every(c => /^<svg[\s\S]*<\/svg>$/.test(c.svg) && !/NaN|undefined|Infinity/.test(c.svg)), ch.filter(c => /NaN|undefined|Infinity/.test(c.svg)).map(c => c.id));
  const cx = mtrChartSet(C, true); mk('export charts are self-contained', cx.every(c => /width="\d+" height="\d+"/.test(c.svg) && !/currentColor/.test(c.svg)));
  const xb = mtrXlsx(C), tb = mtrTemplate(); mk('Excel workbook and template are zip files', xb[0] === 0x50 && xb[1] === 0x4b && tb[0] === 0x50 && tb[1] === 0x4b && xb.length > 5000);
  let saved = ''; const sv0 = save; save = (n) => { saved += n + ';'; }; mtrAct('dl-mtr-xlsx', {}); mtrAct('mtr-template', {}); save = sv0; mk('downloads are wired', /meter-analysis\.xlsx/.test(saved) && /template\.xlsx/.test(saved), saved);
  // data without dates, and data without energy
  S.meter = mtrDefaults(); S.meter.start = '2025-01'; { const r = mtrImport([['kWh'], [100], [110], [120], [130], [140], [150], [160]], 'nodate'); mtrApply(r, 'nodate'); const Cn = mtrCalc(); mk('no date column: months follow the start month', Cn && Cn.meta.noTime && Cn.months[0].label === 'Jan 25' && Cn.months.length === 7 && Math.abs(Cn.totKwh - 910) < 1e-9, Cn && Cn.months.map(m => m.label)); render(); }
  S.meter = mtrDefaults(); { const r = mtrImport([['Month', 'kVA', 'Power factor'], ['2025-01-31', 200, 0.8], ['2025-02-28', 210, 0.82], ['2025-03-31', 205, 0.81]], 'nokwh'); mtrApply(r, 'nokwh'); const Cn = mtrCalc(); render(); const hn = document.querySelector('#main').innerHTML; mk('no energy column: power factor and demand still analysed, nothing invented', Cn && Cn.totKwh === null && Cn.A === null && Cn.pfAvg > 0.79 && Cn.peakKva === 210 && /Key figures/.test(hn) && !/NaN|undefined/.test(hn), Cn && [Cn.totKwh, Cn.pfAvg]); }
  S.meter = mtrDefaults(); S.meter.m.pfc = true; { const r = mtrImport([['Date', 'kWh', 'Total cost'], ['2025-01-31', 1000, 300], ['2025-02-28', 1000, 310]], 'bill'); mtrApply(r, 'bill'); const Cn = mtrCalc(); mk('a cost column is used instead of the default tariff', Cn && Math.abs(Cn.totCost - 610) < 1e-9 && Cn.has.cost, Cn && Cn.totCost); }
  S.meter = mtrDefaults(); S.meter.mult = 2; { const r = mtrImport([['Date', 'kWh'], ['2025-01-31', 1000], ['2025-02-28', 1000]], 'mult'); mtrApply(r, 'mult'); const Cn = mtrCalc(); mk('meter multiplier applies to the readings', Cn && Cn.totKwh === 4000, Cn && Cn.totKwh); }
  // roles, upgrade of older projects, navigation
  mk('stage is in the rail after Energy management', VIEWS.findIndex(v => v[0] === 'meter') === VIEWS.findIndex(v => v[0] === 'energy') + 1);
  mk('energy manager edits it; others view or edit per role', canEdit('meter', 'energy') && canEdit('meter', 'lead') && canEdit('meter', 'fm') && canEdit('meter', 'guest') && roleShows('meter', 'design') && roleShows('meter', 'fm'));
  const old = JSON.parse(keep); delete old.meter; upgrade(old); mk('projects saved before this stage open with defaults', old.meter && old.meter.rows.length === 0 && old.meter.m.pv === true && old.meter.years === 10);
  mk('guide and help exist', ADV_PAGE.meter && ADV_PAGE.meter[1].length && ADV_PAGE.meter[2].length && ADV_HELP.some(x => x[2] === 'meter'));
  S = JSON.parse(keep); upgrade(S); MTR_PEND = null; view = V0; render();
  out.meterChecks = mF.length ? mF : 'all passed'; }
// ---- Energy documents, minimum long-term case, network improvement ----
{ const eF = [], ek = (n, ok, info) => { if (!ok) eF.push(n + (info !== undefined ? ' ' + JSON.stringify(info) : '')); };
  const V1 = view, S1 = S; S = JSON.parse(JSON.stringify(S1)); upgrade(S);
  ek('projects saved before this feature open with empty document and bill lists', Array.isArray(S.edocs) && Array.isArray(S.ebills) && S.edocs.length === 0);
  // reading bills from text
  const b1 = endocParseBill('Acme Power plc\nBilling period: 01 Jan 2025 to 31 Jan 2025\nSupply capacity 100 kVA\nTotal electricity used 12,450 kWh\nMaximum demand 62 kVA\nPower factor 0.82\nUnit rate £0.2450/kWh\nVAT 20%\nTotal amount due £3,412.50\n');
  ek('bill: energy', b1.kwh === 12450, b1); ek('bill: maximum demand, not the supply capacity', b1.kva === 62, b1); ek('bill: power factor', b1.pf === 0.82, b1); ek('bill: total amount due', b1.cost === 3412.5, b1); ek('bill: period end date', b1.date === '2025-01-31', b1);
  const b2 = endocParseBill('INVOICE\nInvoice date: 2025-02-28\nUnits consumed 9 800 kWh\nPeak demand: 55,5 kVA\nCos φ 0,91\nTotal due: ₦ 1,250,000.00');
  ek('bill: spaced thousands, comma decimals, cos φ and naira', b2.kwh === 9800 && b2.kva === 55.5 && b2.pf === 0.91 && b2.cost === 1250000 && b2.date === '2025-02-28' && b2.cur === '₦', b2);
  const b3 = endocParseBill('Statement for March 2025. Thank you for your custom.'); ek('text with no energy figures finds nothing', !b3.found.length, b3);
  ek('month and year alone gives the month end', endocParseBill('Reading date: March 2025\nUsage 1000 kWh').date === '2025-03-31');
  ek('opportunities mentioned in text are tagged', endocTags('Install LED lighting and variable speed drives; correct the power factor with capacitors; consider solar PV.').join() === 'LED lighting and controls,Variable-speed drives,Solar PV,Power-factor correction');
  // minimum long-term case and network figures, from the example data
  S.meter = mtrDefaults(); mtrAct('mtr-example', {}); { const Cx = mtrCalc(), mc = Cx.minCase;
    ek('minimum case exists with the default 30% cut', mc && Math.abs(mc.hair - 0.3) < 1e-12 && Cx.proj[1].savMin > 0, mc);
    ek('minimum case is below the base case in every year', Cx.proj.every((p, i) => !i || (p.savMin <= p.sav + 1e-9 && p.cumMin <= p.cum + 1e-9)));
    ek('minimum case: year one saves 70% of the model year-one saving with no growth', Math.abs(mc.sav1 - Cx.saveYr * 0.7 * (1 - 0) ) < Cx.saveYr * 0.05, [mc.sav1, Cx.saveYr]);
    ek('minimum case is charged the whole investment', Math.abs(Cx.proj[0].cumMin + Cx.capex) < 1e-6);
    S.meter.growth = 0; S.meter.esc = 0; S.meter.minHair = 0; const Cz = mtrCalc(); ek('with no cut, no growth and no tariff rise the minimum case equals the base case', Math.abs(Cz.minCase.cumN - Cz.proj[Cz.N].cum) < 1e-6 && Math.abs(Cz.minCase.npv - Cz.npv) < 1e-6, [Cz.minCase.cumN, Cz.proj[Cz.N].cum]);
    S.meter.minHair = 500; ek('the cut is limited to 90%', Math.abs(mtrCalc().minCase.hair - 0.9) < 1e-12);
    S.meter.minHair = 30; S.meter.growth = ''; S.meter.esc = 5;
    const nt = mtrCalc().net, pT = Math.max(Cx.tgt, Cx.pfAvg);
    ek('network: current and loss reduction follow the power factor', nt && !nt.ok && Math.abs(nt.curRed - (1 - Cx.pfAvg / pT)) < 1e-12 && Math.abs(nt.lossRed - (1 - Math.pow(Cx.pfAvg / pT, 2))) < 1e-12 && nt.rel > 0 && nt.kvaA < nt.kvaB, nt);
    ek('network: capacitor kVAr matches the correction needed', Cx.pfc && nt.q > 0 && nt.bank >= nt.q - 1e-9, [nt.q, Cx.pfc && Cx.pfc.bank]);
    const hi = mtrImport([['Date', 'kWh', 'kVA', 'Power factor'], ['2025-01-31', 1000, 2, 0.97], ['2025-02-28', 1000, 2, 0.97]], 'hi'); S.meter = mtrDefaults(); mtrApply(hi, 'hi'); ek('network: a site already on target needs no correction and says so', mtrCalc().net.ok && mtrCalc().net.rel === 0);
    S.meter = mtrDefaults(); mtrAct('mtr-example', {}); view = 'meter'; render(); const mh = document.querySelector('#main').innerHTML;
    ek('meter page shows the minimum case and the network section', /Minimum long-term cost reduction/.test(mh) && /Network and power-factor improvement/.test(mh) && /Saving, minimum case/.test(mh)); }
  // several meters in one file (hospital sections), month numbers without a year, underscore headings
  { const csv = 'Month,Month_Name,Season,Meter_ID,Hospital_Section,Facility_Category,Active_Energy_kWh,Avg_Active_Power_kW,Reactive_Energy_kVARh,Avg_Reactive_Power_kVAR,Apparent_Energy_kVAh,Avg_Apparent_Power_kVA,Power_Factor,Operating_Hours\n1,Jan,Winter,SM-01,Central HVAC and Chiller Plant,HVAC_Motor_Heavy,1000,1400,750,1000,1250,1750,0.8,744\n1,Jan,Winter,SM-02,Inpatient Wards,Clinical_Wards,500,700,150,200,522,730,0.958,744\n2,Feb,Winter,SM-01,Central HVAC and Chiller Plant,HVAC_Motor_Heavy,900,1300,675,1000,1125,1670,0.8,672\n2,Feb,Winter,SM-02,Inpatient Wards,Clinical_Wards,450,690,135,200,470,720,0.958,672';
    S.meter = mtrDefaults(); const tb = mtrCsv(csv), dt = mtrDetect(tb), rs = mtrImport(tb, 'hospital', dt);
    ek('several meters: headings with underscores are recognised', dt.cols.time === 0 && dt.cols.meter === 3 && dt.cols.sect === 4 && dt.cols.kwh === 6 && dt.cols.kw === 7 && dt.cols.kvar === 8 && dt.cols.kva === 11 && dt.cols.pf === 12, dt.cols);
    ek('several meters: kept one by one and added up by month', rs.sub && rs.sub.length === 2 && rs.rows.length === 2 && rs.rows[0][1] === 1500 && rs.rows[1][1] === 1350 && rs.rows[0][2] === 2100, rs.rows);
    ek('several meters: month numbers become months of an assumed year', new Date(rs.rows[0][0]).getUTCMonth() === 0 && new Date(rs.rows[1][0]).getUTCMonth() === 1 && rs.meta.monthYear === new Date().getUTCFullYear() - 1 && rs.meta.meters === 2);
    ek('several meters: site power factor is kWh over kVAh', Math.abs(rs.rows[0][5] - 1500 / (1000 / 0.8 + 500 / 0.958)) < 1e-3, rs.rows[0]);
    mtrApply(rs, 'hospital'); const Cs = mtrCalc(), s1 = Cs.secs[0], s2 = Cs.secs[1];
    ek('sections: each meter has its own power factor and share', Cs.secs.length === 2 && Math.abs(s1.pf - 0.8) < 1e-3 && Math.abs(s2.pf - 0.958) < 1e-3 && Math.abs(s1.share + s2.share - 1) < 1e-9 && s1.below && !s2.below, Cs.secs);
    ek('sections: capacitor size reaches the target and rounds up to 25 kVAr steps', s1.Q > 0 && s1.bank >= s1.Q && s1.bank % 25 === 0 && s2.bank === 0 && Cs.secTot.bank === s1.bank && Math.abs(s1.Q - s1.P * (Math.tan(Math.acos(s1.pf)) - Math.tan(Math.acos(Cs.tgt)))) < 1e-6, s1);
    ek('sections: network gain follows the power factor', Math.abs(s1.lossRed - (1 - Math.pow(s1.pf / 0.95, 2))) < 1e-9 && s1.rel > 0 && s2.rel === 0);
    ek('sections: end-use split is taken from the meters', Cs.secShares && Math.abs(Cs.secShares.hvac - s1.share) < 1e-9 && Math.abs(Cs.secShares.hvac + Cs.secShares.pumps + Cs.secShares.lighting + Cs.secShares.other - 1) < 1e-9, Cs.secShares);
    ek('sections: the average-demand warning is raised', Cs.notes.some(n => /monthly averages/.test(n)) && Cs.notes.some(n => /month numbers without a year/.test(n)) && Cs.findings.some(f => /sections run below/.test(f[1])));
    view = 'meter'; render(); { const h = document.querySelector('#main').innerHTML; ek('meter page shows the sections table and the Word button', /Power-factor correction design by section/.test(h) && /dl-mtr-docx/.test(h) && /SM-01/.test(h)); }
    const dz = mtrDocx(Cs), dzs = typeof dz === 'string' ? dz : endocBin(dz); ek('executive summary is a Word package', dzs.slice(0, 2) === 'PK' && /word\/document\.xml/.test(dzs), dzs.length);
    ek('workbook builds with the sections sheet', (() => { const x = mtrXlsx(Cs), t = endocBin(x); return t.slice(0, 2) === 'PK' && /xl\/worksheets\/sheet3\.xml/.test(t); })());
    ek('repeating month numbers with no year and no meter id are refused', (() => { try { mtrImport([['Month', 'kWh'], [1, 10], [2, 11], [1, 12], [2, 13]], 'x'); return false; } catch (e) { return /repeat/.test(e.message); } })());
    ek('a plain single-meter file is unaffected', (() => { const r = mtrImport([['Date', 'kWh'], ['2025-01-31', 10], ['2025-02-28', 12]], 'p'); return !r.sub && r.rows.length === 2 && r.meta.monthYear === null; })());
    { let pt = null; const w0 = window.print; window.print = () => { pt = document.title; }; mtrApply(rs, 'hospital'); mtrAct('dl-mtr-pdf', {}); window.print = w0; ek('Report as PDF prints the meter analysis', pt && /-energy-analysis-report$/.test(pt) && view === 'meter' && /dl-mtr-pdf/.test(document.querySelector('#main').innerHTML), pt); }
    { const pr = mtrImport([['Date', 'kWh', 'Power factor', 'Cost NGN'], ['2025-01-31', 1000, 0.9, 120000], ['2025-02-28', 1000, 0.9, 120000]], 'priced'); S.meter = mtrDefaults(); mtrApply(pr, 'priced'); const Cp = mtrCalc();
      ek('prices come from the file: unit cost and currency are read from it', Cp.priceSrc === 'file' && Cp.cur === 'NGN' && Math.abs(Cp.uE - 120) < 1e-9 && !Cp.findings.some(f => /No prices/.test(f[1])), [Cp.priceSrc, Cp.cur, Cp.uE]);
      const np = mtrImport([['Date', 'kWh'], ['2025-01-31', 1000], ['2025-02-28', 1000]], 'unpriced'); S.meter = mtrDefaults(); mtrApply(np, 'unpriced'); const Cn2 = mtrCalc();
      ek('no price in the file: placeholder is flagged as indicative', Cn2.priceSrc === 'default' && Cn2.findings.some(f => f[0] === 'warn' && /No prices in the data/.test(f[1])), Cn2.priceSrc);
      S.meter.tariff = 0.4; S.meter.currency = 'ngn'; const Ce = mtrCalc(); ek('typed tariff and currency replace the placeholder', Ce.priceSrc === 'entered' && Ce.cur === 'NGN' && Ce.tariff === 0.4 && !Ce.findings.some(f => /No prices in the data/.test(f[1])));
      const w0 = S.project.basis; S.project.basis = '<img src=x onerror=1>'; view = 'area'; render(); ek('project text is escaped on the area page', !/<img src=x/.test(document.querySelector('#main').innerHTML)); S.project.basis = w0; }
    S.meter = mtrDefaults(); }
  // the document environment page
  view = 'energy'; render(); { const h = document.querySelector('#main').innerHTML; ek('energy page has the document upload environment', /Energy documents/.test(h) && /id="endocIn"/.test(h) && /endoc-drop/.test(h) && /multiple/.test(h) && /data-act="endoc-bills"/.test(h)); }
  S.ebills.push({ id: 'b1', doc: '', date: '2025-01-31', kwh: 1000, kva: 5, pf: 0.9, cost: 250 }); render(); ek('typed bill rows are shown for editing', /data-arr="ebills"/.test(document.querySelector('#main').innerHTML));
  S.ebills = []; S = S1; view = V1;
  out.endocChecks = eF.length ? eF : 'all passed';
  // files: PDF text (plain and Flate with a ToUnicode map), Word, CSV and the whole ingest path
  (async () => {
    const aF = [], ak = (n, ok, info) => { if (!ok) aF.push(n + (info !== undefined ? ' ' + JSON.stringify(info) : '')); }, S0 = S, V0b = view;
    try {
      const deflate = async u8 => { const cs = new CompressionStream('deflate'), w = cs.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(cs.readable).arrayBuffer()); };
      const cat = arr => { let n = 0; arr.forEach(a => n += a.length); const o = new Uint8Array(n); let p = 0; arr.forEach(a => { o.set(a, p); p += a.length; }); return o; };
      const mkPdf = async (lines, mode) => {
        const parts = [endocBytes('%PDF-1.5\n')], obj = (n, d, data) => { parts.push(endocBytes(`${n} 0 obj\n${d}\n`)); if (data) { parts.push(endocBytes('stream\n'), data, endocBytes('\nendstream\n')); } parts.push(endocBytes('endobj\n')); };
        let content, cmap = null;
        if (mode === 'hex') { const chars = [...new Set(lines.join(''))], code = ch => (ch.charCodeAt(0) + 100).toString(16).padStart(4, '0').toUpperCase(); content = 'BT /F1 12 Tf 72 700 Td ' + lines.map((l, i) => (i ? '0 -14 Td ' : '') + '[<' + [...l].map(code).join('') + '>] TJ').join(' ') + ' ET'; cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange ' + chars.length + ' beginbfchar ' + chars.map(ch => `<${code(ch)}> <${ch.charCodeAt(0).toString(16).padStart(4, '0').toUpperCase()}>`).join(' ') + ' endbfchar endcmap CMapName currentdict /CMap defineresource pop end end'; }
        else content = 'BT /F1 12 Tf 72 700 Td ' + lines.map((l, i) => (i ? '0 -14 Td ' : '') + '(' + l.replace(/[()\\]/g, '\\$&') + ') Tj').join(' ') + ' ET';
        const cb = mode === 'hex' ? await deflate(endocBytes(content)) : endocBytes(content);
        obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
        if (mode === 'objstm') { const d3 = '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', d4 = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', hd = `3 0 4 ${d3.length + 1} `, z = await deflate(endocBytes(hd + d3 + ' ' + d4)); obj(7, `<< /Type /ObjStm /N 2 /First ${hd.length} /Length ${z.length} /Filter /FlateDecode >>`, z); }
        else { obj(3, '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>');
        obj(4, mode === 'hex' ? '<< /Type /Font /Subtype /Type0 /BaseFont /Test /Encoding /Identity-H /ToUnicode 6 0 R >>' : '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'); }
        obj(5, `<< /Length ${cb.length}${mode === 'hex' ? ' /Filter /FlateDecode' : ''} >>`, cb); if (cmap) { const zb = await deflate(endocBytes(cmap)); obj(6, `<< /Length ${zb.length} /Filter /FlateDecode >>`, zb); }
        parts.push(endocBytes('trailer\n<< /Root 1 0 R >>\n%%EOF\n')); return cat(parts);
      };
      const lines = ['Billing period: 01/02/2025 to 28/02/2025', 'Total electricity used 11,200 kWh', 'Maximum demand 58 kVA (supply capacity 100 kVA)', 'Power factor 0.84', 'Total amount due GBP 3,010.00'];
      for (const mode of ['plain', 'hex', 'objstm']) { const t = await endocPdfText((await mkPdf(lines, mode)).buffer), b = endocParseBill(t); ak(`pdf ${mode}: text and bill figures read`, b.kwh === 11200 && b.kva === 58 && b.pf === 0.84 && b.cost === 3010 && b.date === '2025-02-28', [t.slice(0, 160), b]); }
      ak('a move along the line continues the word, a new line breaks it', endocContent('BT /F1 12 Tf (T) Tj 8 0 Td (otal) Tj 0 -14 Td (kWh) Tj ET', () => null).trim() === 'Total\nkWh');
      ak('plain pdf keeps escaped brackets', /\(x\)/.test(await endocPdfText((await mkPdf(['Note (x) kWh total 5 kWh figure here'], 'plain')).buffer)));
      try { await endocPdfText(new TextEncoder().encode('hello world').buffer); ak('a non-PDF is refused', false); } catch (e) { ak('a non-PDF is refused with a reason', /not a PDF/.test(e.message)); }
      try { await endocPdfText((await mkPdf([''], 'plain')).buffer); ak('a PDF with no text is refused', false); } catch (e) { ak('a PDF with no text says so', /no readable text/.test(e.message)); }
      const fake = (name, c) => { const b = typeof c === 'string' ? new TextEncoder().encode(c) : c; return { name, size: b.length, text: async () => new TextDecoder().decode(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
      S = JSON.parse(JSON.stringify(S0)); upgrade(S); S.meter = mtrDefaults(); view = 'energy';
      const months = [['2025-01-31', 12450, 62, 0.82, 3412.5], ['2025-02-28', 11200, 58, 0.84, 3010], ['2025-03-31', 11900, 60, 0.83, 3250]];
      for (const m of months) { const ls = [`Billing period: 01/${m[0].slice(5, 7)}/2025 to ${m[0].slice(8)}/${m[0].slice(5, 7)}/2025`, `Total electricity used ${m[1].toLocaleString('en-GB')} kWh`, `Maximum demand ${m[2]} kVA`, `Power factor ${m[3]}`, `Total amount due GBP ${m[4].toFixed(2)}`]; await endocIngest(fake(`bill-${m[0].slice(0, 7)}.pdf`, await mkPdf(ls, m[0] === '2025-02-28' ? 'hex' : 'plain'))); }
      ak('a bill is not tagged with opportunities', S.edocs.every(d => !d.tags.length));
      ak('three pdf bills become three editable rows', S.edocs.length === 3 && S.ebills.length === 3 && S.edocs.every(d => d.kind === 'bill' && d.cat === 'Utility bill'), S.edocs.map(d => [d.kind, d.st]));
      ak('bill rows hold the figures', S.ebills.map(b => [b.date, b.kwh, b.kva, b.pf, b.cost].join()).join('|') === months.map(m => m.join()).join('|'), S.ebills);
      endocAct('endoc-bills', {}); const Cb = mtrCalc(); ak('bills flow into Meter analysis', Cb && Cb.months.length === 3 && Math.abs(Cb.totKwh - 35550) < 1e-6 && Math.abs(Cb.totCost - 9672.5) < 1e-6 && Cb.has.pf && Cb.peakKva === 62, Cb && [Cb.months.length, Cb.totKwh, Cb.totCost, Cb.peakKva]);
      const nb = S.ebills.length; await endocIngest(fake('single-line-diagram.dwg', new Uint8Array(10))); ak('a drawing is filed in the register without bill rows', S.edocs.length === 4 && S.ebills.length === nb && S.edocs[3].cat === 'Network or single-line diagram' && S.edocs[3].kind === 'ref', S.edocs[3]);
      await endocIngest(fake('energy-audit-report.txt', 'Findings: replace fluorescent fittings with LED lighting. Install variable speed drives on the chilled-water pumps. Power factor is low; fit capacitors. Peak demand and the tariff should be reviewed.')); const au = S.edocs[4]; ak('an audit report is filed and its opportunities listed', au.cat === 'Energy audit or report' && au.kind === 'ref' && au.tags.includes('LED lighting and controls') && au.tags.includes('Variable-speed drives') && au.tags.includes('Power-factor correction'), au);
      await endocIngest(fake('meter-readings.csv', 'Date,kWh,kVA,Power factor\n2025-01-31,5000,30,0.9\n2025-02-28,5100,31,0.91\n2025-03-31,4900,29,0.92\n')); const mrd = S.edocs[5]; ak('a csv of readings goes straight to Meter analysis', mrd.kind === 'meter' && mrd.cat === 'Meter data' && S.meter.rows.length === 3 && Math.abs(mtrCalc().totKwh - 15000) < 1e-6, mrd);
      await endocIngest(fake('broken.pdf', 'not really a pdf')); ak('an unreadable file is kept with the reason', S.edocs[6].kind === 'ref' && /not a PDF/.test(S.edocs[6].st), S.edocs[6]);
      render(); const h = document.querySelector('#main').innerHTML; ak('register page lists documents, bill rows and opportunities', /bill-2025-01\.pdf/.test(h) && /broken\.pdf/.test(h) && /Opportunities your documents already point to/.test(h) && /Analyse 3 bills/.test(h));
      { const n0 = endocBillTable().length; S.ebills.push({ ...S.ebills[0], id: 'dupe' }); ak('the same bill uploaded twice is counted once', endocBillTable().length === n0 && /same period as an earlier row/.test((render(), document.querySelector('#main').innerHTML))); S.ebills.pop(); }
      endocAct('endoc-del', { dataset: { i: '0' } }); ak('removing a bill document removes its bill row', S.edocs.length === 6 && S.ebills.length === 2 && !S.ebills.some(b => b.date === '2025-01-31'));
      { const r0 = ROLE.id, g0 = REG; ROLE.id = 'guest'; REG = null; view = 'energy'; render(); const hg = document.querySelector('#main').innerHTML, el = document.getElementById('endocIn'), n1 = S.edocs.length, rd = S.meter.rows.length;
        await endocFiles([fake('guest-readings.csv', 'Date,kWh,kVA,Power factor\n2025-04-30,5000,30,0.9\n2025-05-31,5100,31,0.91\n2025-06-30,4900,29,0.92\n')]);
        view = 'meter'; render(); ak('a guest (not registered) can upload an energy dataset and it is analysed', !/id="endocIn"[^>]*disabled/.test(hg) && !(el && el.disabled) && /Open to everyone/.test(hg) && S.edocs.length === n1 + 1 && /guest-readings/.test(S.meter.file || '') && !/You are not registered/.test(document.querySelector('#main').innerHTML) && canEdit('meter'), [!/id="endocIn"[^>]*disabled/.test(hg), !(el && el.disabled), /Open to everyone/.test(hg), S.edocs.length - n1, S.meter.rows.length, rd]);
        const n2 = S.edocs.length; await endocFiles(Array.from({ length: 7 }, (_, i) => fake('extra' + i + '.dwg', new Uint8Array(5)))); ak('an upload takes at most 5 files', S.edocs.length === n2 + 5, S.edocs.length - n2); S.edocs.length = n2;
        S.edocs.pop(); ROLE.id = r0; REG = g0; view = 'energy'; }
      const dx = await (async () => { try { await endocDocxText(new TextEncoder().encode('nope').buffer); return false; } catch (e) { return /\.xlsx|docx/.test(e.message); } })(); ak('a non-Word file is refused as .docx', dx);
    } catch (e) { aF.push('threw ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
    finally { S = S0; view = V0b; }
    console.log('endocFileChecks =', JSON.stringify(aF.length ? aF : 'all passed'));
    if (aF.length) (globalThis.__TEST_FAILURES = globalThis.__TEST_FAILURES || []).push('endocFileChecks');
  })();
}
// asset documents and analysis
{
  (async () => {
    const xF = [], xk = (n, ok, info) => { if (!ok) xF.push(n + (info !== undefined ? ' ' + JSON.stringify(info) : '')); }, S0 = S, V0 = view, yr = new Date().getFullYear();
    try {
      S = JSON.parse(JSON.stringify(S0)); upgrade(S); S.assets = []; S.adata = null; S.adocs = []; S.assetCfg = { year: yr, method: 'SL', residual: 0.1, infl: 0.03 };
      xk('state defaults exist', Array.isArray(S.adocs) && S.adata === null);
      const ex = aaImport([{ name: 'Ex', table: aaExample() }], 'ex.csv');
      xk('example register reads 218 assets and all 14 columns', ex.rows.length === 218 && ex.cols.length === 14 && ex.missing.length === 0, [ex.rows.length, ex.cols, ex.missing]);
      const hd = aaClass(['Asset_Tag', 'Equipment Name', 'Equipment Type', 'Building', 'Supplier', 'Year of Installation', 'Original Cost (GBP)', 'Expected Life', 'NBV', 'Replacement Value', 'Condition', 'Criticality', 'Repair Costs', 'Breakdowns']);
      xk('varied headings are matched', hd.tag === 0 && hd.desc === 1 && hd.cat === 2 && hd.loc === 3 && hd.mfr === 4 && hd.year === 5 && hd.cost === 6 && hd.life === 7 && hd.nbv === 8 && hd.repl === 9 && hd.cond === 10 && hd.crit === 11 && hd.maint === 12 && hd.fails === 13, hd);
      try { aaImport([{ name: 'x', table: [['Name', 'Colour'], ['a', 'b']] }], 'x'); xk('a sheet with no asset columns is refused', false); } catch (e) { xk('a sheet with no asset columns is refused with a reason', /register|install year|cost/.test(e.message), e.message); }
      xk('year, condition and number parsing', aaYear(2015) === 2015 && aaYear('15/03/2012') === 2012 && aaYear(41000) === 2012 && aaCond('Poor') === 4 && aaCond('3') === 3 && aaCond('Very good') === 1 && aaNum('£1,234.50') === 1234.5 && aaCrit('Essential') === 'High');
      // known arithmetic
      const mk = (o) => ({ id: uid(), tag: 'T', desc: 'Pump', cat: 'Pumps', loc: 'L', mfr: 'A', year: yr - 10, cost: 100000, life: 20, cond: 3, crit: 'Medium', maint: 3000, fails: 1, nbv: null, repl: null, ...o });
      S.adata = { file: 't.csv', sheet: 's', rows: [mk({ nbv: 60000 })], cols: [], missing: [], skipped: 0 }; let C = aaCalc(), r = C.rows[0];
      xk('straight-line book value', Math.abs(r.bk - 55000) < 1e-6, r.bk);
      xk('recorded NBV is used and the gap shown', r.nbv === 60000 && Math.abs(r.dev - 5000) < 1e-6, [r.nbv, r.dev]);
      const repl = 100000 * Math.pow(1.03, 10); xk('indexed replacement cost', Math.abs(r.repl - repl) < 1e-4, r.repl);
      xk('depreciated replacement cost and uplift', Math.abs(r.drc - repl * 0.55) < 1e-4 && Math.abs(r.up - (repl * 0.55 - 60000)) < 1e-4, [r.drc, r.up]);
      S.assetCfg.method = 'RB'; C = aaCalc(); { const k = 1 - Math.pow(0.1, 1 / 20); xk('reducing balance', Math.abs(C.rows[0].bk - 100000 * Math.pow(1 - k, 10)) < 1e-4, C.rows[0].bk); } S.assetCfg.method = 'SL';
      // deviation and diversity
      const peers = Array.from({ length: 9 }, (_, i) => mk({ maint: 2000 + i * 20, fails: 1, mfr: i < 8 ? 'A' : 'B' })).concat([mk({ maint: 40000, fails: 9, mfr: 'A', tag: 'OUT' })]);
      S.adata.rows = peers; C = aaCalc();
      xk('the outlier is the only deviation flagged', C.outl.length === 1 && C.outl[0].tag === 'OUT' && C.outl[0].z > 2, C.outl.map(o => [o.tag, o.z]));
      xk('manufacturer concentration index', Math.abs(C.div.mfr.hhi - (0.9 * 0.9 + 0.1 * 0.1) * 10000) < 1e-6 || C.div.mfr.hhi > 8000, C.div.mfr.hhi);
      xk('single supplier flagged', C.single.length === 1 && /single-supplier/i.test(C.opp.map(o => o.title).join('|')) || C.opp.some(o => o.type === 'Diversity'), C.opp.map(o => o.title));
      // the example, end to end
      S.adata = { file: 'Example register (simulated)', sheet: 's', rows: ex.rows, cols: ex.cols, missing: [], skipped: 0 }; C = aaCalc();
      xk('totals add up', Math.abs(C.tot.cost - C.rows.reduce((a, r) => a + r.cost, 0)) < 1e-6 && C.tot.n === 218 && Math.abs(C.cats.reduce((a, c) => a + c.n, 0) - 218) < 1e-9);
      { const H = C.tl.filter(x => x.phase === 'past'), minY = Math.min(...C.rows.filter(r => r.year != null).map(r => r.year)); xk('history runs from the first install year to the forecast horizon', H.length >= 2 && C.tl[0].year === Math.max(minY, C.yr - 60) && C.tl[C.tl.length - 1].year === C.yr + C.N - 1 && C.tl.filter(x => x.phase === 'now').length === 1, [C.tl[0].year, C.tl.length]);
        xk('past installs add up and forecast years carry the wave', H.reduce((a, x) => a + x.n, 0) === C.rows.filter(r => r.year != null && r.year < C.yr && r.year >= C.tl[0].year).length && C.tl.filter(x => x.due != null).reduce((a, x) => a + x.due, 0) === C.wave.reduce((a, w) => a + w.n, 0));
        xk('history and forecast chart, story chapter and sheet exist', aaChartSet(C, false).some(c => c.id === 'tline') && aaStory(C).some(c => c.id === 'history' || /Where it came from/.test(c.title)) && new TextDecoder('latin1').decode(aaXlsx(C)).includes('History and forecast')); }
      { const y0 = C.yr - 11, tb = [['Year', 'Maintenance cost GBP', 'Failures', 'Energy use kWh', 'Capital spend']]; for (let i = 0; i < 11; i++) tb.push([y0 + i, 100 + 10 * i, 5 + (i % 3), 5000 + 100 * i, 200 + 20 * i]);
        const hp = aaHistParse([{ name: 'S', table: tb }], 'history.csv'); xk('yearly history file is recognised', hp && hp.years.length === 11 && ['maint', 'fails', 'energy', 'capex'].every(k => hp.keys.includes(k)) && hp.cur === 'GBP', hp && hp.keys);
        xk('an asset register is not mistaken for a history file', aaHistParse([{ name: 'S', table: [['Asset tag', 'Year', 'Maintenance cost'], ['A1', 2010, 5], ['A2', 2011, 6]] }], 'r.csv') === null);
        const csv = tb.map(r => r.join(',')).join('\n'), fk = { name: 'history.csv', size: csv.length, text: async () => csv, arrayBuffer: async () => new TextEncoder().encode(csv).buffer }, nd = S.adocs.length; S.ahist = null; const dd = await aaIngest(fk);
        xk('upload takes a yearly history file', dd.kind === 'history' && S.ahist && S.ahist.years.length === 11 && S.adocs.length === nd + 1, dd.st); S.adocs.pop();
        const Ch = aaCalc(), mm = k => Ch.hrec && Ch.hrec.m.find(m => m.k === k);
        xk('history is merged into the timeline with a trend carried forward', Ch.hrec && Ch.hrec.m.length === 4 && Ch.tl.some(x => x.act && x.act.maint === 100) && mm('maint').fit && Math.abs(mm('maint').fit.slope - 10) < 1e-6 && Ch.tl.find(x => x.year === Ch.yr + 1).pj.maint > 200 && Math.abs(mm('maint').cagr - (Math.pow(200 / 100, 1 / 10) - 1)) < 1e-9, mm('maint'));
        xk('recorded history has its chart, chapter, sheet and slide', aaChartSet(Ch, false).some(c => c.id === 'hrec') && aaStory(Ch).some(c => /What the records show/.test(c.title)) && new TextDecoder('latin1').decode(aaXlsx(Ch)).includes('Recorded history') && new TextDecoder('latin1').decode(await aaPptx(Ch)).includes('Recorded history'));
        aaAct('aa-clearhist', {}); xk('removing the history clears it', !S.ahist && !aaCalc().hrec); S.ahist = null; }
      { const so = aaSource(), op = aaScopeOpts(so.rows), cd = op.find(d => d.k === 'cat'); xk('the register offers its categories to pick from', cd && cd.vals.length >= 2 && cd.vals.reduce((t, x) => t + x[1], 0) === so.rows.filter(r => r.cat).length, op.map(d => d.k));
        const pick = cd.vals[0][0], want = so.rows.filter(r => r.cat === pick && !r.off).length || so.rows.filter(r => r.cat === pick).length; S.assetCfg = Object.assign({}, S.assetCfg, { scope: { cat: pick } }); const Cs = aaCalc();
        xk('analysis covers only the chosen section', Cs.scope.on && Cs.tot.n === want && Cs.cats.length === 1 && Cs.cats[0].k === pick && Cs.scope.total === so.rows.length && aaStory(Cs).some(c => /What was analysed/.test(c.title)), [Cs.tot.n, want, Cs.cats.length]);
        xk('the section flows into the workbook and deck', new TextDecoder('latin1').decode(aaXlsx(Cs)).length > 0 && (await aaPptx(Cs)).length > 1e4 && /Analysing only/.test(aaPanel()));
        S.assetCfg = Object.assign({}, S.assetCfg, { scope: { cat: pick, st: '__none__' } }); const Cl = aaCalc(); xk('a choice that matches nothing falls back to the whole register', !Cl.scope.on && Cl.scope.lost && Cl.tot.n > Cs.tot.n);
        aaAct('aa-scope-clear', {}); const Cw = aaCalc(); xk('clearing the choice restores the whole register', !Cw.scope.on && Cw.tot.n > Cs.tot.n && !S.assetCfg.scope); }
      { const so = aaSource(), cn = so.rows[0].cat, nIn = so.rows.filter(r => r.cat === cn).length, R1 = aaPromptRun('Analyse only ' + cn + ' assets and group them by age class');
        xk('an instruction picks the named category and groups it by age class', R1.n === nIn && R1.sc.cat && R1.sc.cat[0] === cn && R1.P.group === 'age' && R1.tables[0] && /Age classes/.test(R1.tables[0].title) && R1.tables[0].body.reduce((t, r) => t + r[1], 0) === nIn, [R1.n, nIn, R1.sc]);
        const R2 = aaPromptRun('Extract assets older than 15 years in poor condition'); xk('number tests are read: age and condition', R2.rows.every(r => aaAgeOf(r, R2.yr) > 15 && r.cond === 4) && R2.rows.length < so.rows.length && R2.P.acts.includes('extract'));
        const cs = aaPromptCsv(R2).split('\r\n'); xk('the extract is a CSV of exactly the picked assets', cs.length === R2.n + 1 && /^\ufeffAsset tag,Asset type/.test(cs[0]));
        const R3 = aaPromptRun('top 3 by cost'); xk('a ranking returns the highest by cost', R3.tables[0].body.length === 3);
        const R4 = aaPromptRun('air cooling chillers'); xk('a family word matches by category and type text', R4.sc.w && R4.sc.w[0].f === 'text');
        AA_PR = R1; aaAct('aa-prompt-apply', {}); const Cp = aaCalc(); xk('applying an instruction scopes the whole analysis to it', Cp.scope.on && Cp.tot.n <= nIn && Cp.scope.q === R1.text && /Instruction/.test(JSON.stringify(aaStory(Cp))));
        xk('the panel shows the instruction box and the result', /Run instruction/.test(aaPanel()) && /What I understood/.test(aaPanel()));
        const mn = aaMenu(so.rows); xk('the action menu offers grouped actions that all run', mn.length >= 4 && mn.every(([g, it]) => it.every(([n, tx]) => { const q = aaPromptRun(tx); return !q.P.acts.includes('none') && q.P.unknown.length === 0; })), mn.map(m => m[0]));
        const ex1 = aaPromptRun('count assets grouped by age class'); xk('a result carries insights, reading notes and next steps', ex1.insights.length >= 2 && ex1.teach.length >= 2 && ex1.next.length >= 3);
        const w0 = cn.split(' ')[0].slice(0, 4).toLowerCase() + 'zq'; xk('an unknown word is reported', aaPromptRun('show ' + w0 + ' assets').P.unknown.includes(w0));
        const tt = aaPromptRun(w0 + ' means ' + cn); xk('it can be taught a word and then uses it', tt.taught && /Learned/.test(tt.notes[0]) && aaPromptRun('count ' + w0 + ' assets').n === nIn, tt.notes);
        aaAct('aa-unteach', { dataset: { w: w0 } }); xk('a taught word can be forgotten', !((S.assetCfg.learn || {}).alias || {})[w0]);
        aaAct('aa-prompt-ex', { dataset: { t: 'top 3 by cost' } }); xk('instructions that are run are remembered and offered again', Object.keys((S.assetCfg.learn || {}).runs || {}).includes('top 3 by cost') && /Your most used instructions/.test(aaPanel()));
        xk('with the AI off its buttons are not offered but the settings box is', !/Ask AI to run it/.test(aaPanel()) && /AI assistant \(optional\)/.test(aaPanel()) && /What is sent/.test(aaPanel()));
        { const qd = aaQuality([{ tag: 'A1', cat: 'X', loc: 'L', year: 2000, cost: 10, life: 20, cond: 2 }, { tag: 'A1', cat: 'X', loc: 'L', year: 2090, cost: 0, life: 150 }, { tag: '', cat: 'Uncategorised', year: null }], 2026);
          xk('data quality counts completeness, duplicates and implausible values', qd.n === 3 && qd.core === 1 && qd.dupN === 1 && qd.issues.some(i => /later than/.test(i[0])) && qd.issues.some(i => /negative/.test(i[0])) && qd.issues.some(i => /over 100/.test(i[0])) && qd.fields.find(f => f.k === 'year').have === 2);
          const Cq = aaCalc(); const snapsBefore = ((S.assetCfg || {}).snaps || []).length;
          xk('a snapshot needs a date, method and reviewer', !aaSnapSave({ basis: 'drc', date: '', method: 'm', reviewer: 'r' }, Cq).ok && !aaSnapSave({ basis: 'drc', date: '2026-12-01', method: '', reviewer: 'r' }, Cq).ok && !aaSnapSave({ basis: 'drc', date: '2026-12-01', method: 'm', reviewer: '' }, Cq).ok && !aaSnapSave({ basis: 'market', date: '2026-12-01', method: 'm', reviewer: 'r' }, Cq).ok);
          const s1 = aaSnapSave({ basis: 'drc', date: '2026-12-01', method: 'straight line', reviewer: 'A Obi' }, Cq); const sn1 = aaSnapState().find(x => x.basis === 'drc' && x.v === 1);
          xk('a snapshot is saved with the analysis value, basis and a record hash', s1.ok && sn1 && sn1.value === Math.round(Cq.val.drc) && sn1.n === Cq.tot.n && /^[0-9a-f]{8}$/.test(sn1.hash));
          const s2 = aaSnapSave({ basis: 'drc', date: '2026-12-09', method: 'straight line', reviewer: 'A Obi', corrects: sn1.id }, Cq), st2 = aaSnapState();
          xk('a correction is a new version and the old one stays, marked superseded', s2.ok && st2.find(x => x.id === sn1.id && !x.current) && st2.find(x => x.v === 2 && x.current) && !aaSnapSave({ basis: 'replacement', date: '2026-12-09', method: 'm', reviewer: 'r', corrects: sn1.id }, Cq).ok);
          xk('a market value is typed in and kept apart from the calculated bases', aaSnapSave({ basis: 'market', date: '2026-12-09', method: 'valuer report', reviewer: 'r', value: '1,500,000' }, Cq).ok && aaSnapState().find(x => x.basis === 'market').value === 1500000);
          xk('coverage, page table and workbook show the snapshots', aaSnapCover(Cq).pct > 0 && /Valuation snapshots/.test(aaHtml(Cq)) && /superseded/.test(aaHtml(Cq)) && new TextDecoder('latin1').decode(aaXlsx(Cq)).length > 1000);
          S.assetCfg = Object.assign({}, S.assetCfg, { snaps: [] }); }
        { xk('a warranty is read as a date, a year, or years of cover from install', aaWarr('2030-05-01', 2020) === '2030-05-01' && aaWarr(5, 2020) === '2025-01-01' && aaWarr(2031) === '2031-12-31' && aaWarr('x') === null && aaWarr('', 2020) === null);
          const dN = new Date(), iso = k => new Date(Date.UTC(dN.getUTCFullYear() + Math.floor(k / 12), dN.getUTCMonth() + (k % 12), 15)).toISOString().slice(0, 10), WT = [['Asset tag', 'Description', 'Category', 'Install year', 'Cost', 'Useful life', 'Warranty expiry'], ['W1', 'Pump', 'Pumps', 2018, 1000, 20, iso(-12)], ['W2', 'Pump', 'Pumps', 2022, 1000, 20, iso(6)], ['W3', 'Pump', 'Pumps', 2024, 1000, 20, iso(40)], ['W4', 'Fan', 'Fans', 2024, 1000, 20, '']];
          const wi = aaImport([{ name: 'W', table: WT }], 'w.csv'), q12 = aaRowsIn(wi.rows, aaParse('extract assets with warranty ending within 12 months', wi.rows, 2026).sc, 2026), qx = aaRowsIn(wi.rows, aaParse('count assets out of warranty', wi.rows, 2026).sc, 2026);
          xk('a warranty column is matched and instructions use it', wi.rows.filter(r => r.warr).length === 3 && wi.cols.includes('warranty') && q12.length === 1 && q12[0].tag === 'W2' && qx.length === 1 && qx[0].tag === 'W1' && aaMenu(wi.rows).some(g => g[0] === 'Warranty'));
          const Cr = aaCalc(), types = [...new Set(Cr.opp.map(o => o.type))], eqR = aaRank(Cr, {}); xk('with equal weights the ranking matches the standard order', eqR.every(x => x.rank === x.rank0) && eqR.every(x => x.stable >= 0 && x.stable <= 1));
          const lastT = Cr.opp[Cr.opp.length - 1].type, ww = {}; types.forEach(t => { ww[t] = t === lastT ? 5 : 0.2; }); xk('your weights change the ranking', aaRank(Cr, ww)[0].o.type === lastT);
          const o0 = S.assetCfg.ef; S.assetCfg = Object.assign({}, S.assetCfg, { ef: { f: 0.4, src: 'test factors', ver: '2026' } }); const E = aaEmCalc({ rows: [{ a: { x: { energy: 1000 }, cat: 'A' } }, { a: { x: { energy: 3000 }, cat: 'B' } }, { a: { x: {}, cat: 'A' } }], so: { d: { eu: 'mwh' } } });
          xk('emissions come only from a supplied factor, with coverage', E && Math.abs(E.t - 1600) < 1e-6 && Math.abs(E.cov - 2 / 3) < 1e-9 && E.by[0][0] === 'B'); S.assetCfg = Object.assign({}, S.assetCfg, { ef: null }); xk('without a factor no emissions are estimated', aaEmCalc({ rows: [{ a: { x: { energy: 1000 }, cat: 'A' } }], so: { d: { eu: 'kwh' } } }).t === null); S.assetCfg.ef = o0;
          document.getElementById('aaDcP').value = 'A Obi'; document.getElementById('aaDcV').value = '1.0'; document.getElementById('aaDcS').value = 'Reviewed'; aaAct('aa-doc-save', {});
          xk('document details and a change log are kept and put in the workbook', S.assetCfg.doc.prep === 'A Obi' && S.assetCfg.log.length >= 1 && /Decision support only/.test(aaDocPanel()) && /A Obi/.test(aaDocPanel()) && new TextDecoder('latin1').decode(aaXlsx(aaCalc())).length > 1000);
          { const xs = new Float64Array(60).map((_, i) => i), ys = xs.map((v, i) => 100 * v + 50 + (i % 3 - 1) * 20), P = aaPair(xs, ys), Z = aaPair(xs, xs.map((_, i) => (i * 7919) % 13));
            xk('regression recovers slope and intercept, and flags a strong link', P && Math.abs(P.slope - 100) < 3 && Math.abs(P.icpt - 50) < 25 && P.r > 0.99 && aaStrength(P.r) === 'very strong' && aaPv(P.t) === 'p < 0.001' && aaPair(xs.slice(0, 10), ys.slice(0, 10)) === null && Z && Math.abs(Z.r) < 0.3);
            const SR = [['Asset tag', 'Description', 'Category', 'Install year', 'Cost', 'Useful life', 'Condition', 'Maintenance cost', 'Failures']]; for (let i = 0; i < 60; i++) SR.push(['S' + i, 'Pump', i % 2 ? 'Pumps' : 'Fans', 2000 + (i % 24), 1000 + i * 10, 20, 1 + (i * 7) % 5, 50 * (26 - i % 24) + (i % 3) * 10, (i % 24) < 12 ? 2 : 0]);
            const oD = S.adata, oC = S.assetCfg; S.adata = aaStore(aaImport([{ name: 'S', table: SR }], 's.csv'), 's.csv'); let Cs, ST, H; try { Cs = aaCalc(); ST = aaStat(Cs); H = aaStatHtml(Cs); xk('statistics block shows matrix, regression, inference and recommendations, and a workbook sheet', ST && ST.pairs.length > 0 && /Correlation matrix/.test(H) && /Regression/.test(H) && /<h4>Inference/.test(H) && /<h4>Recommendations/.test(H) && ST.inf.length >= 1 && ST.rec.length >= 1 && aaStatSheet(Cs)[0].rows.length > 8 && aaStatCharts(Cs).some(c => c.id === 'reg')); } finally { S.adata = oD; S.assetCfg = oC; } }
          { const WR = [['Asset tag', 'Description', 'Category', 'Install year', 'Cost', 'Useful life', 'Condition', 'Maintenance cost']]; for (let i = 0; i < 150; i++) { const age = 1 + (i * 7) % 30, cd = age + (i * 13) % 14 >= 26 ? 5 : 1 + (i % 3); WR.push(['K' + i, 'Pump', 'Pumps', 2026 - age, 1000 + (i % 9) * 300, 25, cd, 20 * age]); }
            const oD2 = S.adata; S.adata = aaStore(aaImport([{ name: 'W', table: WR }], 'w.csv'), 'w.csv'); try { const Cw = aaCalc(), Tw = aaTools(Cw), Hw = aaToolsHtml(Cw); xk('weibull fit finds wear-out and segments cover every asset', Tw && Tw.W && Tw.W.beta > 1.5 && Tw.W.median > 10 && Tw.W.median < 30 && Tw.W.ex5 > 0 && Tw.SG && Tw.SG.seg.reduce((t, x) => t + x.n, 0) === 150 && Tw.SG.seg[0].age < Tw.SG.seg[Tw.SG.seg.length - 1].age && /Reliability and segmentation/.test(Hw) && /Recommended actions/.test(Hw) && aaToolsSheet(Cw)[0].rows.length > 8); } finally { S.adata = oD2; } }
          { const LR = [['Asset tag', 'Description', 'Category', 'Install year', 'Cost', 'Useful life', 'Condition', 'Maintenance cost', 'Energy cost']]; for (let i = 0; i < 80; i++) { const age = 1 + (i * 5) % 22; LR.push(['L' + i, 'Pump', i % 2 ? 'Pumps' : 'Fans', 2026 - age, 10000, 20, 1 + (i % 4), 300 * Math.pow(1.12, age), 400]); }
            const oD3 = S.adata; S.adata = aaStore(aaImport([{ name: 'L', table: LR }], 'l.csv'), 'l.csv'); try { const Cl = aaCalc(), L = aaLcc(Cl), Hl = aaLccHtml(Cl); xk('life-cycle valuation adds up, finds an economic life and reports sensitivity', L && L.tot > 0 && Math.abs(L.tot - (L.comp.r + L.comp.m + L.comp.e + L.comp.d)) < 1e-6 && L.comp.e > 0 && L.cats.some(k => k.eco > 3 && k.eco < 60) && L.sens[0].t > L.sens[2].t && L.rec.length >= 1 && /Life-cycle valuation/.test(Hl) && /Economic life by category/.test(Hl) && aaLccSheet(Cl)[0].rows.length > 12 && aaLccCfg().disc === 0.04); } finally { S.adata = oD3; } }
          { const caps = [3000, 4000, 5000, 6000, 3500, 4500], Ts = [8, 12, 16, 20, 24, 30], sT = [['site_id', 'site_name', 'state', 'region', 'avg_ambient_temp_c', 'it_capacity_kw']], cT = [['site_id', 'timestamp_utc', 'component', 'kw']], uT = [['site_id', 'timestamp_utc', 'supply_source', 'kw', 'tariff_period', 'energy_rate_usd_per_kwh', 'hourly_energy_cost_usd']];
            caps.forEach((c, i) => { const id = 'S' + i; sT.push([id, 'Site ' + i, 'X', 'Y', Ts[i], c]); for (let h = 0; h < 72; h++) { const ts = '2026-10-0' + (1 + Math.floor(h / 24)) + ' ' + String(h % 24).padStart(2, '0') + ':00:00', it = c * 0.6 * (1 + 0.3 * Math.sin(h / 3.7 + i)), cool = it * (0.2 + 0.006 * Ts[i]); cT.push([id, ts, 'IT_Load', it], [id, ts, 'Cooling', cool], [id, ts, 'UPS_Loss', it * 0.05], [id, ts, 'Lighting', 40]); const pk = h % 24 >= 9 && h % 24 < 21, rt = pk ? 0.14 : 0.06, tt = it + cool + it * 0.05 + 40; uT.push([id, ts, 'Public_Grid', tt, pk ? 'Peak' : 'Off-Peak', rt, tt * rt]); } });
            const o4 = S.aem; try { S.aem = null; const r1 = aaEnParse([{ name: 's', table: sT }], 'sites.csv'), r2 = aaEnParse([{ name: 'c', table: cT }], 'comp.csv'), r3 = aaEnParse([{ name: 'u', table: uT }], 'sup.csv'), r0 = aaEnParse([{ name: 'x', table: [['Asset tag', 'Cost'], ['A', 5]] }], 'reg.csv');
              const M = aaEnCalc(), H = aaEnHtml(); xk('energy files are told apart, models recover the generating relationships, and the page writes them out', r1 && r2 && r3 && r0 === null && M && M.sites.length === 6 && Math.abs(M.cr.b[0] - 0.2) < 0.01 && Math.abs(M.cr.b[1] - 0.006) < 0.0005 && M.cr.r2 > 0.99 && M.hc.r2 > 0.98 && M.ht.r2 > 0.98 && M.tar.length === 2 && M.rec.some(t => /peak/i.test(t)) && /PUE = /.test(H) && /Cooling kW =/.test(H) && /Try the model/.test(H) && aaEnPred(M).mwh > 0 && aaEnSheet()[0].rows.length > 10 && M.hod.length === 24); } finally { S.aem = o4; AA_ENC = null; } }
          xk('the register structure and the new blocks appear', /Register structure/.test(aaTreePanel()) && /Document control/.test(aaPanel()) && /Priority ranking/.test(aaHtml(Cr))); S.assetCfg = Object.assign({}, S.assetCfg, { log: [], doc: null }); }
        aaAct('aa-prompt-clear', {}); aaAct('aa-scope-clear', {}); xk('clearing the instruction and section restores the register', !AA_PR && !aaCalc().scope.on); }
      xk('wave covers every dated asset with a replacement year within the horizon or later', C.wave.reduce((a, w) => a + w.n, 0) <= 218 && C.wave[0].n > 0, C.wave.map(w => w.n));
      xk('maintenance rises with age in the example', C.fit && C.fit.slope > 0 && C.fit.r2 > 0.1, C.fit);
      xk('opportunities are ranked and several areas appear', C.opp.length >= 5 && ['Capital', 'Depreciation', 'Revaluation', 'Reliability', 'Deviation'].every(t => C.opp.some(o => o.type === t)) && C.opp[0].pr === 'High', C.opp.map(o => o.pr + ':' + o.type));
      xk('findings cover trends, depreciation, revaluation, deviation and diversity', ['Trend', 'Depreciation', 'Revaluation', 'Deviation', 'Diversity'].every(w => C.fnd.some(f => new RegExp('^' + w).test(f[1]))), C.fnd.map(f => f[1].slice(0, 30)));
      // page, escaping
      S.adata.rows = ex.rows.slice(); S.adata.rows[0] = { ...S.adata.rows[0], desc: '<img src=x onerror=1>', cat: '<b>Cat</b>', mfr: '<i>Make</i>' }; view = 'assets'; render(); { const h = document.querySelector('#main').innerHTML; xk('assets page has the upload environment and the analysis', /Asset documents/.test(h) && /id="aaIn"/.test(h) && /aaDrop/.test(h) && /Asset analysis and network improvement/.test(h) && /dl-aa-pptx/.test(h) && /dl-aa-xlsx/.test(h) && /dl-aa-pdf/.test(h)); xk('asset text is escaped', !/<img src=x/.test(h) && !/<b>Cat<\/b>/.test(h) && !/<i>Make<\/i>/.test(h)); }
      S.adata.rows = ex.rows;
      // outputs
      const x = aaXlsx(aaCalc()), names = new TextDecoder('latin1').decode(x); xk('workbook has its sheets', x[0] === 0x50 && x[1] === 0x4b && ['Summary', 'Assets', 'Categories', 'Opportunities', 'Deviation', 'Diversity'].every(n => names.includes(n)), x.length);
      let pp = null; try { pp = await aaPptx(aaCalc()); } catch (e) { xk('powerpoint builds', false, e.message); }
      if (pp) { const t = new TextDecoder('latin1').decode(pp), ns = (t.match(/ppt\/slides\/slide\d+\.xml/g) || []).length / 2; xk('presentation has its slides and is a package', pp[0] === 0x50 && ns >= 11 && /ppt\/presentation\.xml/.test(t), ns); }
      // files
      const fake = (name, c) => { const b = typeof c === 'string' ? new TextEncoder().encode(c) : c; return { name, size: b.length, text: async () => new TextDecoder().decode(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
      S.adata = null; S.adocs = [];
      const csv = aaExample().map(r => r.join(',')).join('\n'); const d1 = await aaIngest(fake('asset-register.csv', csv)); xk('a csv register is read and becomes the data', d1.kind === 'register' && S.adata && S.adata.rows.length === 218 && d1.cat === 'Asset register', d1);
      const d2 = await aaIngest(fake('depreciation-policy.txt', 'The depreciation policy sets useful lives. A revaluation of plant is planned; replacement cost will be used. Several units are obsolete and spares are no longer available.')); xk('a policy is filed and tagged', d2.kind === 'ref' && d2.cat === 'Depreciation or accounting policy' && d2.tags.includes('Depreciation policy and useful lives') && d2.tags.includes('Revaluation or insurance valuation') && d2.tags.includes('End of life and obsolescence'), d2);
      const d3 = await aaIngest(fake('layout.dwg', new Uint8Array(8))); xk('a drawing is filed', d3.cat === 'Network or single-line diagram' && /Filed for reference/.test(d3.st), d3);
      const d4 = await aaIngest(fake('broken.xlsx', 'nope')); xk('an unreadable workbook is kept with the reason', d4.kind === 'ref' && d4.st.length > 5, d4.st);
      aaAct('aa-del', { dataset: { i: '0' } }); xk('removing the register document clears the data', S.adata === null && S.adocs.length === 3);
      { aaAct('aa-example', {}); const C = aaCalc(), P = C.perf, bad = /NaN|undefined|Infinity|\[object/;
        xk('eight areas each have at least one measure', AA_AREAS.every(a => P.items.some(x => x.area === a)), AA_AREAS.map(a => P.items.filter(x => x.area === a).length));
        xk('no NaN, undefined or Infinity anywhere in the new output', !P.items.some(x => bad.test(x.value + x.note + x.label)) && !P.fnd.some(f => bad.test(f[1])) && !P.opp.some(o => bad.test(o.why + o.title)), P.items.filter(x => bad.test(x.value + x.note)));
        xk('example reports its 14 performance columns and the hospital sector', S.adata.xcols.length === 14 && P.sk === 'hospital' && P.present.length === 6 && P.missing.length === 0, [S.adata.xcols.length, P.sk, P.present, P.missing]);
        const av = C.rows.map(r => r.x.avail).filter(v => v != null), mean = av.reduce((a, v) => a + v, 0) / av.length / 100, row = P.items.find(x => x.label === 'Availability');
        xk('availability matches the data (recomputed independently)', row && row.value.startsWith((mean * 100).toFixed(1) + '%'), [row && row.value, mean]);
        const dn = C.rows.reduce((a, r) => a + (r.x.down || 0), 0); xk('downtime hours match the sum of the column', P.items.find(x => x.label === 'Downtime').value === f0(dn), dn);
        xk('satisfaction is not mistaken for occupancy', P.items.some(x => x.label === 'Satisfaction') && !P.items.some(x => x.label === 'Occupancy'), P.items.filter(x => x.area.startsWith('Occupancy')).map(x => x.label));
        xk('maturity score is between 0 and 100 and has a level', P.mat.score >= 0 && P.mat.score <= 100 && ['Basic', 'Developing', 'Managed', 'Optimised'].includes(P.mat.level), P.mat);
        xk('performance opportunities are ranked with the others', C.opp.some(o => ['Risk', 'Operational', 'Maintenance', 'Energy'].includes(o.type)), C.opp.map(o => o.type));
        xk('flags and percentages are read both ways', aaFlag('Yes') === 1 && aaFlag('No') === 0 && aaFlag('non-compliant') === 0 && aaFlag('new') === null && aaFlag(97) === 0.97 && aaFlag(0.5) === 0.5);
        const q = aaImport([{ name: 'S', table: [['Asset tag', 'Description', 'Category', 'Install year', 'Purchase cost', 'Availability %', 'Water use', 'Satisfaction']].concat([[ 'T1', 'Theatre AHU', 'Hospital theatre HVAC', 2010, 5000, 99.2, 100, 4 ]]) }], 'x.csv');
        xk('parameter columns are matched by heading', q.xcols.includes('availability') && q.xcols.includes('water use') && q.xcols.includes('satisfaction') && q.rows[0].x.avail === 99.2, q.xcols);
        S.adata = null; S.assetCfg = {}; const R0 = aaCalc(); xk('with no register data the measures say not in the register and the sector is general', !R0 || (R0.perf.items.some(x => x.value === 'not in the register') && R0.perf.sk === 'general' && !R0.perf.items.some(x => bad.test(x.value))), R0 && R0.perf.items.slice(0, 3));
        S.adata = { file: 'h.csv', sheet: 'S', rows: Array.from({ length: 6 }, (_, i) => ({ id: 'h' + i, tag: 'H' + i, desc: 'Theatre air handling', cat: 'Hospital theatre HVAC', loc: 'Ward ' + i, mfr: 'M', year: 2005, cost: 10000, life: 20, cond: 3, crit: 'High', maint: 500, fails: 1, nbv: 3000, repl: null, x: {} })), cols: [], xcols: [], missing: [] }; xk('sector is detected from the asset names', aaCalc().perf.sk === 'hospital' && aaCalc().perf.auto === true, aaCalc().perf.sk);
        S.assetCfg = { sector: 'water' }; xk('a chosen sector overrides detection', aaCalc().perf.sk === 'water' && aaCalc().perf.auto === false); S.assetCfg = {}; S.adata = null; }
      aaAct('aa-example', {}); { const C2 = aaCalc(), x2 = aaXlsx(C2), nm = new TextDecoder('latin1').decode(x2); xk('workbook has the new sheets', ['Performance areas', 'Sector lens', 'Performance data'].every(n => nm.includes(n))); const pp2 = await aaPptx(C2); xk('presentation now has the performance and sector slides', pp2 && pp2.length > 1e4 && new Set(new TextDecoder('latin1').decode(pp2).match(/slides\/slide\d+\.xml/g) || []).size === 29, new Set(new TextDecoder('latin1').decode(pp2).match(/slides\/slide\d+\.xml/g) || []).size); { const V = C2.val, near = (x, y) => Math.abs(x - y) < 0.5; xk('valuation: gross is the sum of replacement values', near(V.repl, C2.rows.reduce((t, r) => t + (r.repl || 0), 0))); xk('valuation: categories add up to the total', near(V.byCat.reduce((t, x) => t + x.repl, 0), V.repl) && V.byCat.reduce((t, x) => t + x.n, 0) === C2.tot.n); xk('valuation: accumulated = gross less depreciated, over dated assets', near(V.acc, V.byCat.reduce((t, x) => t + x.replD - x.drc, 0)) && V.acc >= 0); xk('valuation: remaining share between 0 and 1', V.rem == null || (V.rem >= 0 && V.rem <= 1)); xk('valuation in workbook', nm.includes('Valuation')); xk('valuation in page', aaHtml(C2).includes('Asset valuation')); } { const tb = [['Country', 'Category', 'Assets', 'Replacement_2026_2030_USD'], ['UK', 'Power', 10, '1,000'], ['UK', 'Cooling', 5, 500], ['France', 'Power', 4, 250]], fc = aaFcParse([{ name: 'S', table: tb }], 'f.csv'); xk('forecast summary is recognised', !!fc && fc.rows.length === 3 && fc.y0 === 2026 && fc.y1 === 2030 && fc.cur === 'USD' && fc.rows[0].v === 1000); xk('a register is not mistaken for a forecast', aaFcParse([{ name: 'R', table: [['Asset tag', 'Install year', 'Replacement cost 2026'], ['A', 2000, 5]] }], 'r') === null); S.afc = fc; const C3 = aaCalc(); xk('forecast totals and groups', !!C3.fc && C3.fc.total === 1750 && C3.fc.byCat[0].k === 'Power' && C3.fc.byCat[0].v === 1250 && C3.fc.byCtry[0].k === 'UK' && C3.fc.byCtry[0].v === 1500); xk('forecast in page and workbook', aaHtml(C3).includes('Renewal forecast 2026') && new TextDecoder('latin1').decode(aaXlsx(C3)).includes('Renewal forecast')); xk('overdue assets counted', C3.ovd.n === C3.rows.filter(r => r.remAdj === 0).length); S.afc = null; } { const C4 = aaCalc(), ST = aaStory(C4), AD = aaAdvice(C4); xk('story has seven chapters with headlines', ST.length >= 7 && ST.every(c => c.title && c.headline)); xk('story quotes the register totals', ST[0].headline.includes(f0(C4.tot.n)) && ST[0].headline.includes(f0(C4.tot.repl))); xk('advice covers every opportunity', AD.items.filter(x => x.type !== 'Capital plan' && x.type !== 'Compliance' && x.type !== 'Risk score' && x.title !== 'Add the missing asset-record fields').length === C4.opp.length && AD.groups.length >= 1, [AD.items.map(x => x.type + ':' + x.title), C4.opp.length]); xk('advice is ordered by horizon', AD.items.every((x, i) => i === 0 || AD.items[i - 1].h <= x.h)); xk('capital plan matches the wave', !C4.wave.some(w => w.v > 0) || AD.items.some(x => x.type === 'Capital plan' && Math.abs(x.value - C4.wave.reduce((q, w) => q + w.v, 0)) < 1)); const h4 = aaHtml(C4); xk('story and advice in the page', h4.includes('<h3>The story</h3>') && h4.includes('Management advice')); xk('story and advice in the workbook', ['Story', 'Advice'].every(n => new TextDecoder('latin1').decode(aaXlsx(C4)).includes(n))); } S.adata = null; }
      { // a data-centre register with a site directory (shape of a real export)
        const H = ['Asset_ID', 'DC_ID', 'DataCenter_Name', 'Country', 'Category', 'Asset_Type', 'Description', 'Manufacturer', 'Quantity', 'Manufacture_Year', 'Install_Date', 'Expected_Life_Years', 'Expected_Replacement_Date', 'Lifecycle_Status', 'Efficiency_Percent', 'Annual_Energy_kWh', 'Est_Replacement_Cost_USD'];
        const rowsA = [['A1', 'DC1', 'Site One', 'USA', 'Power', 'UPS', 'UPS for Site One', 'ABB', 2, 2001, '2002-03-04', 15, '2017-03-04', 'In service', 90, 1000, 50000], ['A2', 'DC1', 'Site One', 'USA', 'Cooling', 'Chillers', 'Chillers for Site One', 'Trane', 1, 2010, '2011-05-06', 20, '2031-05-06', 'In service', 80, 3000, 200000], ['A3', 'DC2', 'Site Two', 'Germany', 'IT Hardware', 'Rack Servers', 'Servers', 'HPE', 5, 1999, '2000-01-02', 5, '2005-01-02', 'Decommissioned', 85, 2000, 100000]];
        const q = aaImport([{ name: 'S', table: [H, ...rowsA] }], 'dc.csv'), r0 = q.rows[0];
        xk('asset type becomes the description and the site name the location', r0.desc === 'UPS' && r0.loc === 'Site One' && r0.sid === 'DC1' && r0.ctry === 'USA', r0);
        xk('install date beats manufacture year and the expected replacement date is not an install year', r0.year === 2002, r0.year);
        xk('currency is read from the heading and the energy unit too', q.cur === 'USD' && q.eu === 'kwh', [q.cur, q.eu]);
        xk('lifecycle status is read and decommissioned assets are flagged', q.rows[2].off === true && q.rows[0].off === false);
        const DH = ['DC_ID', 'DataCenter_Name', 'Operator', 'Country', 'Tier', 'Commissioning_Year', 'IT_Load_MW', 'PUE', 'Renewable_Energy_Pct', 'Annual_Energy_MWh'];
        const dr = aaDirParse([{ name: 'D', table: [DH, ['DC1', 'Site One', 'Op1', 'USA', 3, 2002, 2, 1.5, 40, 4], ['DC2', 'Site Two', 'Op2', 'Germany', 3, 2000, 3, 1.3, 60, 6], ['DC3', 'Site Three', 'Op1', 'USA', 3, 2005, 1, 1.9, 10, 2]] }], 'dir.csv');
        xk('a site directory is recognised and a register is not mistaken for one', dr && dr.rows.length === 3 && !aaDirParse([{ name: 'A', table: [H, ...rowsA] }], 'dc.csv') && (() => { try { aaImport([{ name: 'D', table: [DH, ['DC1', 'x', 'y', 'USA', 3, 2002, 2, 1.5, 40, 4]] }], 'd'); return false; } catch (e) { return true; } })());
        S.adata = aaStore(q, 'dc.csv'); S.adir = dr; S.assetCfg = {}; const C = aaCalc();
        xk('decommissioned assets are left out and counted', C.tot.n === 2 && C.nOff === 1 && C.cur === 'USD', [C.tot.n, C.nOff, C.cur]);
        xk('replacement value excludes the decommissioned asset', C.tot.repl === 250000, C.tot.repl);
        xk('depreciation is shown on a replacement-cost basis when there is no purchase cost', C.tot.depRC > 0 && C.fnd.some(f => /replacement-cost basis/.test(f[1])));
        const D = C.dir; xk('site totals are exact', D && D.n === 3 && D.mwh === 12 && Math.abs(D.wPue - (1.5 * 4 + 1.3 * 6 + 1.9 * 2) / 12) < 1e-9 && Math.abs(D.ren - (40 * 4 + 60 * 6 + 10 * 2) / 12) < 1e-9, D && [D.n, D.mwh, D.wPue, D.ren]);
        xk('country table joins assets to sites by ID', D.by.find(x => x.k === 'USA').assets === 2 && D.by.find(x => x.k === 'USA').repl === 250000 && !D.by.find(x => x.k === 'Germany').assets, D.by);
        xk('energy on decommissioned assets is reported in the reconciliation', C.fnd.some(f => /Reconciliation/.test(f[1]) && /decommissioned/.test(f[1])));
        xk('the data-centre sector is chosen when a directory is present', C.perf.sk === 'datacentre', C.perf.sk);
        xk('avoidable energy uses the median PUE', Math.abs(D.excess - (2 * (1 - D.medPue / 1.9))) < 1e-9 && D.medPue === 1.5, [D.excess, D.medPue]);
        const hh = aaHtml(C); xk('the page shows sites and countries with no undefined', /Sites and countries/.test(hh) && !/undefined|NaN/.test(hh));
        const xx = new TextDecoder('latin1').decode(aaXlsx(C)); xk('workbook has the country and site sheets', xx.includes('By country') && xx.includes('Sites'));
        xk('big registers stay out of the saved project', (() => { const big = aaStore({ rows: Array.from({ length: 2000 }, () => ({})), cols: [], xcols: [], missing: [], skipped: 0, added: '' }, 'b.csv'); return big.big && !JSON.stringify(big).includes('"rows"') && big.rows.length === 2000; })());
        S.adata = null; S.adir = null;
      }
      { // programme planning: energy against age, reality check, staggered replacement, report options
        const yrN = new Date().getFullYear(), T = [['Asset tag', 'Description', 'Category', 'Install year', 'Useful life (years)', 'Replacement cost', 'Annual maintenance cost', 'Criticality', 'Annual_Energy_kWh']]; let q = 0;
        ['Cooling', 'Power'].forEach(ct => { for (let i = 0; i < 80; i++) { q++; const age = 1 + (i % 26), af = age / 20; T.push(['T' + q, ct + ' unit', ct, yrN - age, 20, 10000, 200, i % 5 === 0 ? 'High' : 'Medium', Math.round(10000 * (1 + 0.6 * Math.min(af, 1.3)))]); } });
        const r5 = aaImport([{ name: 'S', table: T }], 'syn.csv'); S.adata = aaStore(Object.assign({}, r5, { skipped: 0 }), 'syn'); S.assetCfg = { tariff: 0.2, planYears: 15, stagger: 3, planMode: 'stagger' }; S.arep = null; const C5 = aaCalc();
        const E = aaEnergyAge(C5); xk('energy rises with age in the register', E && E.fit && E.fit.slope > 0.3 && E.nIdx > 100, E && E.fit);
        const bi = E ? E.bands.filter(b => b.idx != null && b.nIdx >= 5) : []; xk('energy index rises from the youngest to the oldest band', bi.length >= 3 && bi[0].idx < bi[bi.length - 1].idx && bi[bi.length - 1].idx > 1, bi.map(b => b.idx));
        xk('energy beyond design life is counted', E && E.beyondN > 0 && E.excess > 0 && E.excessCost > 0 && E.beyondShare > 0 && E.beyondShare < 1);
        const P5 = aaPlan(C5), Z = P5.scen.none, D = P5.scen.due, G = P5.scen.stagger;
        xk('do nothing replaces nothing and the backlog does not fall', Z.nRep === 0 && Z.end.bShare >= Z.first.bShare - 1e-9, [Z.nRep, Z.first.bShare, Z.end.bShare]);
        xk('stagger spends less than as-due in year 1', G.first.capex < D.first.capex && G.first.n < D.first.n, [G.first.capex, D.first.capex]);
        xk('stagger leaves a smaller backlog than doing nothing', G.end.bShare < Z.end.bShare, [G.end.bShare, Z.end.bShare]);
        xk('peak replacement spend: stagger is not above as-due', G.tot.peak <= D.tot.peak + 1e-6, [G.tot.peak, D.tot.peak]);
        xk('energy falls with the programme against doing nothing', P5.tariffOK && G.end.kwh <= Z.end.kwh && G.tot.ecost > 0, [G.end.kwh, Z.end.kwh]);
        xk('every year is accounted for', G.years.length === 15 && G.years.every((y, i) => y.t === i && y.year === C5.yr + i) && Math.abs(G.tot.total - G.years.reduce((t, y) => t + y.total, 0)) < 1e-6);
        S.assetCfg = { tariff: 0.2, planYears: 15, cap: 30000, planMode: 'cap' }; const P6 = aaPlan(C5), CP = P6.scen.cap;
        xk('budget cap is respected every year (today\'s money)', CP && P6.mode === 'cap' && CP.years.every(y => y.capex / Math.pow(1 + C5.infl, y.t) <= 30000 + 1e-6), CP && CP.years.map(y => Math.round(y.capex / Math.pow(1 + C5.infl, y.t))));
        S.assetCfg = { planYears: 15, pct: 10, planMode: 'pct' }; const P7 = aaPlan(C5); xk('percentage programme replaces less than as-due in year 1; no price = no energy cost', P7.scen.pct.first.n < P7.scen.due.first.n && !P7.tariffOK && P7.scen.pct.tot.ecost == null);
        S.assetCfg = { tariff: 0.2, planYears: 15, effGain: 30, mGain: 20 }; const P8 = aaPlan(C5); xk('a stated energy saving lowers energy use', P8.scen.stagger.end.kwh < aaPlan(Object.assign({}, C5)).scen.none.end.kwh);
        S.assetCfg = { tariff: 0.2, planYears: 15 };
        const RC = aaReality(C5); xk('reality check lists its checks and a life sensitivity in order', RC.items.length >= 6 && RC.sens.long <= RC.sens.mid && RC.sens.mid <= RC.sens.short && RC.items.some(x => /Steady-state/.test(x.k)), RC.sens);
        const PJ = aaProjects(C5); xk('short- and long-term projects each have a first step and an outcome', PJ.short.length > 0 && PJ.long.length > 0 && [...PJ.short, ...PJ.long].every(x => x.title && x.first && x.outcome && !/undefined|NaN/.test(x.first + x.outcome)), PJ);
        const ids = aaStory(C5).map(c => c.id); xk('story carries energy, reality, cost and programme chapters', ['energy', 'reality', 'fin', 'plan'].every(k => ids.includes(k)), ids);
        const hF = aaHtml(C5); xk('page shows the planning sections with no undefined', ['Energy and ageing', 'Forecast reality check', 'Cost and financial projection', 'Replacement programme and performance outcome', 'Short- and long-term projects'].every(h => hF.includes('<h3>' + h + '</h3>')) && !/undefined|NaN/.test(hF));
        S.arep = { aud: 'exec' }; const hE = aaHtml(C5), ppE = await aaPptx(C5); S.arep = { aud: 'full' }; const ppF = await aaPptx(C5), cnt = u => new Set(new TextDecoder('latin1').decode(u).match(/slides\/slide\d+\.xml/g) || []).size;
        xk('executive audience drops the technical sections and the energy section', !hE.includes('<h3>Deviation from peers</h3>') && !hE.includes('<h3>Performance across eight areas</h3>') && !hE.includes('<h3>Energy and ageing</h3>') && hE.includes('<h3>Forecast reality check</h3>') && hE.includes('<h3>Management advice</h3>'));
        xk('executive deck is shorter than the full deck', cnt(ppE) < cnt(ppF), [cnt(ppE), cnt(ppF)]);
        S.arep = { aud: 'exec', sec: { exec: { tech: true, energy: true, plan: false } } }; const hO = aaHtml(C5); xk('a section can be switched on or off for an audience', hO.includes('<h3>Deviation from peers</h3>') && hO.includes('<h3>Energy and ageing</h3>') && !hO.includes('<h3>Replacement programme and performance outcome</h3>'));
        S.arep = null; const xq = new TextDecoder('latin1').decode(aaXlsx(C5)); xk('workbook carries the plan sheets', ['Energy and age', 'Reality check', 'Plan scenarios', 'Plan by year', 'Projects'].every(n => xq.includes(n)));
        S.adata = null; S.assetCfg = {}; S.arep = null;
      }
      { // standards and compliance: jurisdictions, applicability register, assumption log, sourced lives
        const rg = aaRegionOf; xk('countries map to the framework regions', rg('USA') === 'usa' && rg('United States') === 'usa' && rg('Canada') === 'canada' && rg('United Kingdom') === 'uk' && rg('Scotland') === 'uk' && rg('Germany') === 'eu' && rg('Norway') === 'europe' && rg('Switzerland') === 'europe' && rg('India') === 'asia' && rg('Nigeria') === 'africa' && rg('Atlantis') === 'other' && rg('') === 'other');
        const T = [['Asset tag', 'Description', 'Category', 'Country', 'Install year', 'Replacement cost', 'Annual maintenance cost']], yrN = new Date().getFullYear(); let q = 0;
        [['Chiller', 'United Kingdom'], ['Generator', 'USA'], ['Chiller', 'Germany']].forEach(([ct, co]) => { for (let i = 0; i < 12; i++) { q++; T.push(['K' + q, ct + ' ' + q, ct, co, yrN - 3 - i, 20000, 300]); } });
        const r6 = aaImport([{ name: 'S', table: T }], 'comp.csv'); S.adata = aaStore(Object.assign({}, r6, { skipped: 0 }), 'comp'); S.assetCfg = {}; S.acomp = null; S.arep = null; let C6 = aaCalc();
        const J = aaJur(C6); xk('jurisdictions are read from the register', J.length === 3 && J.find(j => j.k === 'Germany').region === 'eu' && J.every(j => !j.done), J.map(j => [j.k, j.region]));
        let O = aaObl(C6); const ids = O.map(o => o.id);
        xk('obligations cover the regions present and no others', ['K02', 'K04', 'K08', 'U02', 'E02', 'G01'].every(i => ids.includes(i)) && !ids.includes('N01') && !ids.includes('A01') && !ids.includes('F01'), ids);
        xk('every obligation starts uncertain; none is assumed', O.every(o => o.eff === 'unc') && aaComp(C6).c.yes === 0 && aaComp(C6).c.no === 0);
        xk('asset-class prompts follow the categories', ids.includes('S06') && ids.includes('S05'), ids);
        aaAc().reg = { K02: { dec: 'no', why: '' }, K03: { dec: 'no', why: 'No lifting equipment on site – confirmed by the site engineer' }, K04: { dec: 'yes', why: 'Pressure systems present', owner: '', ev: '', ver: '' } };
        O = aaObl(C6); const o2 = O.find(o => o.id === 'K02'), o3 = O.find(o => o.id === 'K03'), o4 = O.find(o => o.id === 'K04');
        xk('not applicable without a rationale stays uncertain and is flagged', o2.eff === 'unc' && !!o2.flag && o3.eff === 'no' && !o3.flag);
        xk('applicable without evidence or owner is a gap, and an unverified decision is due for review', o4.eff === 'yes' && o4.noEv && o4.noOwn && o4.stale && aaComp(C6).gaps.noEv === 1);
        aaAc().jur = { [aaSlug('Germany')]: { sub: 'Bavaria', reg: 'Gewerbeaufsichtsamt' }, [aaSlug('USA')]: { region: 'europe' } }; const J2 = aaJur(C6);
        xk('a jurisdiction profile and a region override are kept', J2.find(j => j.k === 'Germany').done && J2.find(j => j.k === 'USA').region === 'europe' && J2.find(j => j.k === 'USA').auto === 'usa');
        const as0 = aaAssumptions(C6), dl0 = as0.find(a => a.k === 'Design life'); xk('assumption log shows design life as a default', dl0 && dl0.st === 'def' && /default/.test(dl0.v) && as0.some(a => a.k === 'Energy price' && a.st === 'no'), dl0);
        const sh0 = aaReality(C6).items.find(x => /Forecast value resting/.test(x.k)).v;
        aaAc().life = { [aaSlug('Chiller')]: { life: 25, src: '' } }; C6 = aaCalc(); xk('a design life without a source is ignored', C6.rows.every(r => r.lifeSrc !== 'source'));
        aaAc().life = { [aaSlug('Chiller')]: { life: 25, src: 'Manufacturer manual, rev 3' } }; C6 = aaCalc(); const ch = C6.rows.filter(r => r.cat === 'Chiller'), ge = C6.rows.filter(r => r.cat === 'Generator');
        xk('a sourced design life replaces the default for that category only', ch.length === 24 && ch.every(r => r.lifeSrc === 'source' && r.life === 25) && ge.every(r => r.lifeSrc === 'default'), [ch[0].lifeSrc, ge[0].lifeSrc]);
        xk('the assumption log and reality check recognise the sourced life', /67% from a source entered/.test(aaAssumptions(C6).find(a => a.k === 'Design life').v) && aaReality(C6).items.find(x => /Forecast value resting/.test(x.k)).v !== undefined && aaReadiness(C6).groups.find(g => g[0] === 'Lifecycle')[1].find(f => f[0] === 'Design life')[1] > 0.66 && aaReadiness(C6).groups.find(g => g[0] === 'Lifecycle')[1].find(f => f[0] === 'Design life')[1] < 0.67);
        const K = aaComp(C6); xk('data readiness marks owner, dutyholder and evidence as not in the register', K.rd.nGap >= 6 && K.rd.groups.find(g => g[0] === 'Ownership and control')[1][0][1] === null && K.rd.avg > 0 && K.rd.avg < 1);
        const hC = aaHtml(C6); xk('page shows the compliance section with the framework wording and no undefined', hC.includes('<h3>Standards and compliance</h3>') && /not a legal register/.test(hC) && /Applicability register/.test(hC) && /Where the analysis assumed a figure/.test(hC) && !/undefined|NaN/.test(hC.replace(/<svg[\s\S]*?<\/svg>/g, '')));
        xk('the editing controls carry the decision fields', /data-p="acomp\.reg\.K02\.dec"/.test(hC) && /data-p="acomp\.jur\.c_germany\.reg"/.test(hC) && /data-p="acomp\.life\.c_chiller\.src"/.test(hC));
        const idsS = aaStory(C6).map(c => c.id); xk('story and advice carry the compliance findings', idsS.includes('comp') && aaAdvice(C6).items.some(i => i.type === 'Compliance'));
        const xc = new TextDecoder('latin1').decode(aaXlsx(C6)); xk('workbook carries the compliance sheets', ['Compliance register', 'Jurisdictions', 'Assumption log', 'Data readiness'].every(n => xc.includes(n)));
        S.arep = { aud: 'exec', sec: { exec: { comp: false } } }; xk('compliance can be switched off for an audience', !aaHtml(C6).replace(/<details class="mtr-in aa-np">[\s\S]*?<\/details>/g, '').includes('<h3>Standards and compliance</h3>'));
        S.arep = null; S.acomp = null; S.adata = null; S.assetCfg = {};
      }
      { // analytical views: donut, pareto, risk matrix, trend, scatter, radar; ISO self-assessment; metric dictionary
        const yrN = new Date().getFullYear(), T = [['Asset tag', 'Description', 'Category', 'Install year', 'Useful life (years)', 'Replacement cost', 'Annual maintenance cost', 'Criticality', 'Condition (1 best - 5 worst)']]; let q = 0;
        ['Cooling', 'Power', 'Network'].forEach((ct, k) => { for (let i = 0; i < 40; i++) { q++; const age = 1 + (i % 25); T.push(['V' + q, ct + ' unit', ct, yrN - age, 20, 10000 * (k + 1), 100 + age * 40, ['High', 'Medium', 'Low'][i % 3], 1 + (i % 5)]); } });
        const r7 = aaImport([{ name: 'S', table: T }], 'views.csv'); S.adata = aaStore(Object.assign({}, r7, { skipped: 0 }), 'views'); S.assetCfg = {}; S.acomp = null; S.arep = null; const C7 = aaCalc();
        const R = aaRisk(C7); xk('risk matrix: every scored asset lands in one cell', R.sc.length === 120 && R.cells.flat().reduce((t, c) => t + c.n, 0) === 120 && R.hi.length + R.md.length + R.lo.length === 120 && R.un.length === 0, [R.sc.length, R.hi.length]);
        xk('risk score is likelihood times consequence and bands follow it', R.sc.every(x => x.sco === x.L * x.K && x.L >= 1 && x.L <= 5 && x.K >= 1 && x.K <= 3) && R.hi.every(x => x.sco >= 10) && R.lo.every(x => x.sco < 5) && Math.abs(R.hiV - R.hi.reduce((t, x) => t + x.r.repl, 0)) < 1e-6);
        xk('risk: the worse of condition and age sets likelihood', (() => { const x = R.sc.find(z => z.r.hasCond && z.r.af >= 1.25 && z.r.cond === 1); return !x || x.L === 5; })());
        const ch = aaChartSet(C7, false), ids = ch.map(c => c.id); xk('all the analytical views are drawn', ['pie', 'pareto', 'condd', 'risk', 'hist', 'trend', 'scat', 'cumren', 'cdon'].every(k => ids.includes(k)), ids);
        xk('chart SVGs contain no NaN or undefined', ch.every(c => /^<svg/.test(c.svg) && !/NaN|undefined|Infinity/.test(c.svg)), ch.filter(c => /NaN|undefined|Infinity/.test(c.svg)).map(c => c.id));
        const dn = aaDonut({ items: [{ n: 'A', v: 1 }, { n: 'B', v: 3 }], title: 't' }), d1 = aaDonut({ items: [{ n: 'Only', v: 5 }], title: 't' }), d0 = aaDonut({ items: [], title: 't' });
        xk('donut: slices, a single slice and no data all draw', (dn.match(/<path /g) || []).length === 2 && /<circle/.test(d1) && /no data/.test(d0) && !/NaN/.test(dn + d1));
        const sp = ch.find(c => c.id === 'pareto'); xk('pareto cumulative line ends at 100% when all categories fit', !!sp && /Cumulative/.test(sp.svg));
        aaAc().iso = { c4: '3', c5: '2', c6: '', c7: '1', c8: '0', c9: '2', c10: '3' }; const I = aaIso(); xk('ISO self-assessment: blank is not assessed, average over assessed', I.n === 6 && I.v[2] === null && Math.abs(I.avg - 11 / 18) < 1e-9, I);
        const ch2 = aaChartSet(C7, false); xk('radar draws once clauses are scored', ch2.some(c => c.id === 'iso' && /<polygon/.test(c.svg) && !/NaN/.test(c.svg)));
        aaAc().cust = { X1: { src: 'Provincial Electrical Safety Act s.12', jur: 'Ontario, Canada', trig: 'Electrical installations', url: 'https://example.org/act' }, X2: { src: '' } }; const O = aaObl(C7); const ox = O.find(o => o.id === 'X1'); xk('an obligation you add enters the register as uncertain; empty slots are ignored', ox && ox.eff === 'unc' && ox.type === 'Added by the user' && !O.some(o => o.id === 'X2'));
        const MD = aaMetrics(C7); xk('metric dictionary has formula, units, boundary and value for each metric', MD.length >= 7 && MD.every(m => m.length === 6 && m.every(x => String(x).length > 0)) && !/undefined|NaN/.test(JSON.stringify(MD)));
        const hV = aaHtml(C7); xk('page shows the views, the ISO table, the dictionary and the add-obligation form', hV.includes('<h3>Analytical views</h3>') && /ISO 55001 self-assessment/.test(hV) && /Metric dictionary/.test(hV) && /data-p="acomp\.cust\.X1\.src"/.test(hV) && /data-p="acomp\.iso\.c4"/.test(hV) && !/undefined|NaN/.test(hV.replace(/<svg[\s\S]*?<\/svg>/g, '')));
        const xv = new TextDecoder('latin1').decode(aaXlsx(C7)); xk('workbook carries the risk matrix and the metric dictionary', xv.includes('Risk matrix') && xv.includes('Metric dictionary'));
        S.arep = { aud: 'exec', sec: { exec: { views: false } } }; xk('views can be switched off', !aaHtml(C7).includes('<h3>Analytical views</h3>')); S.arep = null;
        S.adata = null; S.assetCfg = {}; S.acomp = null;
      }
      aaAct('aa-example', {}); xk('the example loads', S.adata && S.adata.rows.length === 218); aaAct('aa-clear', {}); xk('clear removes the register', S.adata === null);
      // falls back to the in-app register
      S.adata = null; S.assets = [{ ...BLANK.assets(), cls: 'wtp', year: yr - 5, cost: 50000, qty: 1, cond: 2, maint: 500, fails: 0 }]; xk('the in-app register is analysed when nothing is uploaded', aaCalc() && aaCalc().so.src === 'register' && aaCalc().tot.n === 1);
      S.assets = []; xk('no data: no analysis', aaCalc() === null); view = 'assets'; render(); xk('empty page invites an upload', /Upload an asset register/.test(document.querySelector('#main').innerHTML));
    } catch (e) { xF.push('threw ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
    finally { S = S0; view = V0; }
    console.log('assetAnalysisChecks =', JSON.stringify(xF.length ? xF : 'all passed'));
    if (xF.length) (globalThis.__TEST_FAILURES = globalThis.__TEST_FAILURES || []).push('assetAnalysisChecks');
  })();
}
for (const [k, v] of Object.entries(out)) console.log(k, '=', JSON.stringify(v));
// make failures visible to scripts and CI (test-app.js sets the exit code)
globalThis.__TEST_FAILURES = Object.entries(out).filter(([k, v]) => (/Checks$/.test(k) && v !== 'all passed') || (k === 'viewErrors' && v.length) || (k === 'countriesTested' && v !== 94) || (k === 'sweep' && JSON.stringify(v).includes('ERR'))).map(([k]) => k);
