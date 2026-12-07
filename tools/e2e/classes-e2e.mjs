// The Classes page (which team has which Pico) in a real browser against a local Worker. This
// script plays the Burrow: it posts snapshots with the bins and reads the team cards in the replies.
import { chromium } from 'playwright';
import fs from 'fs';
const W = 'http://127.0.0.1:8787', SHOTS = process.env.SHOTS || '.', TMP = process.env.TMPDIR_E2E || '/tmp';
let fails = 0;
const ok = (name, cond, info = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info ? '  (' + info + ')' : '')); if (!cond) fails++; };
const post = (path, body, headers = {}) => fetch(W + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const T = () => Math.floor(Date.now() / 1000);
const U = (n) => 'aa0000000000' + String(n).padStart(4, '0');
// a bin as a Burrow reports it; card = what the board's own bin.json says
const bin = (n, card = {}) => ({ ts: T(), clk: 'ntp', room: 1, edge: 'burrow1', name: 'Bin ' + n, team: card.team || 'Bin ' + n, period: card.period ?? null, bin: n,
  d: { in_temp_c: 21, in_hum_pct: 60, moist1_pct: 40, bin: { team: 'Bin ' + n, bin: n, ...card } } });
let cards = {};
const snapshot = async () => { const bins = {}; for (const n of [42, 43, 44, 45]) bins[U(n)] = bin(n, cards[n]); return (await post('/v1/edge/snapshot', { edge: 'burrow1', room: 1, ts: T(), clk: 'ntp', bins, status: {} }, { authorization: 'Bearer tok1' })).json(); };

let r = await post('/api/admin/bootstrap', { name: 'quincy', password: 'password123', bootstrap: 'bootstrap-me' });
ok('bootstrap admin', r.ok || r.status === 409, 'status ' + r.status);
let s = await snapshot();
ok('four Picos on the air, no cards yet', s.ok && s.ident === undefined);

const csv = TMP + '/classes-import.csv';
fs.writeFileSync(csv, 'teacher,period,group,teacher_bin,team,pico\nTeacher 1,1,1,40,Soil Keepers,\nTeacher 1,1,2,31,Los Worms,\nTeacher 1,2,1,44,"Worms, Wires",\nSliger,2,1,,Cucumber Bush,\nSliger,2,2,,Wigglers & Gigglers,\nSliger,6,1,,The Worm Warriors,\n');

const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } }); const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? (d.message().startsWith('The new name') ? 'Ms Hall' : '') : undefined));
await page.goto(W + '/login'); await page.waitForTimeout(800);
await page.click('#staff'); await page.fill('#sn', 'quincy'); await page.fill('#pp', 'password123'); await page.click('#lf button[type=submit]');
await page.waitForTimeout(1200);
await page.goto(W + '/admin/classes'); await page.waitForSelector('#clsfile', { state: 'attached', timeout: 15000 });
ok('the tab is there, empty', (await page.textContent('.tabs')).includes('Classes') && /No classes yet/.test(await page.textContent('#clsrows')));

// the import
await page.setInputFiles('#clsfile', csv);
await page.waitForSelector('#clsteacher', { timeout: 8000 });
ok('import: two teachers, the first one shown with its periods', (await page.$$eval('#clsteacher option', (o) => o.map((x) => x.textContent))).join() === 'Sliger,Teacher 1' && /6 groups imported/.test(await page.textContent('#clsmsg')));
await page.selectOption('#clsteacher', 'Teacher 1');
ok('pick a teacher: its periods', (await page.$$eval('#clsperiod option', (o) => o.map((x) => x.textContent))).join() === '1,2');
const rowsNow = () => page.$$eval('#clsf tbody tr', (trs) => trs.map((tr) => [tr.dataset.grp, tr.querySelector('.cls-tbin').value, tr.querySelector('.cls-team').value, tr.querySelector('.cls-bin').value, tr.querySelector('.cls-status').textContent]));
let rows = await rowsNow();
ok('period 1: the groups, the teacher\'s bin numbers and team names prefilled, no Pico yet', rows.length === 2 && rows[0].slice(0, 4).join('|') === '1|40|Soil Keepers|' && rows[1].slice(0, 4).join('|') === '2|31|Los Worms|' && /no Pico yet/.test(rows[0][4]), JSON.stringify(rows));
ok('the Picos on the air are offered', (await page.textContent('#clsfree')).replace(/\s+/g, ' ').includes('42 43 44 45'));
await page.selectOption('#clsperiod', '2');
ok('a quoted name with a comma came through', (await rowsNow())[0][2] === 'Worms, Wires');
await page.selectOption('#clsperiod', '1');

// hand out two Picos and save
await page.fill('tr[data-grp="1"] .cls-bin', '42'); await page.fill('tr[data-grp="2"] .cls-bin', '43');
await page.click('#clsf button[type=submit]');
await page.waitForFunction(() => /Saved Teacher 1, period 1/.test(document.querySelector('#clsmsg').textContent), null, { timeout: 8000 });
rows = await rowsNow();
ok('saved: the page says each Pico still has its old name', /still says .Bin 42./.test(rows[0][4]) && /still says .Bin 43./.test(rows[1][4]), rows[0][4]);
ok('the count and the free list follow', /2 of 6 groups have a Pico/.test(await page.textContent('#clsbar')) && !(await page.textContent('#clsfree')).includes('42'));
s = await snapshot();
ok('the Burrow gets each Pico\'s card', JSON.stringify(s.ident) === JSON.stringify({ [U(42)]: { team: 'Soil Keepers', period: 1, teacher: 'Teacher 1', group: 1, tbin: 40 }, [U(43)]: { team: 'Los Worms', period: 1, teacher: 'Teacher 1', group: 2, tbin: 31 } }), JSON.stringify(s.ident));

// the same Pico twice is refused, in words
await page.selectOption('#clsperiod', '2'); await page.fill('tr[data-grp="1"] .cls-bin', '42'); await page.click('#clsf button[type=submit]');
await page.waitForFunction(() => /Pico 42 is in two rows/.test(document.querySelector('#clsmsg').textContent), null, { timeout: 8000 });
ok('a Pico already in a class is refused, and the message says where it is', /Teacher 1 period 1 group 1/.test(await page.textContent('#clsmsg')));
await page.fill('tr[data-grp="1"] .cls-bin', '99');
await page.click('#clsf button[type=submit]');
await page.waitForFunction(() => /Saved Teacher 1, period 2/.test(document.querySelector('#clsmsg').textContent), null, { timeout: 8000 });
ok('a number no Pico answers to is saved but flagged', /Pico 99 has not been heard/.test((await rowsNow())[0][4]));

// the first board takes its card; the page notices by itself
cards[42] = { team: 'Soil Keepers', period: 1, teacher: 'Teacher 1', group: 1, tbin: 40 };
s = await snapshot();
ok('once a board reports its card the website stops sending it', Object.keys(s.ident).join() === U(43));
await page.selectOption('#clsperiod', '1');
await page.waitForFunction(() => /on the Pico/.test(document.querySelector('tr[data-grp="1"] .cls-status').textContent), null, { timeout: 15000 });
ok('the row says the name is on the Pico', /still says/.test((await rowsNow())[1][4]));
await page.screenshot({ path: SHOTS + '/classes-1.png', fullPage: true });

// typing is not lost to the 10 s refresh
await page.fill('tr[data-grp="2"] .cls-team', 'Los Worms 2'); await page.waitForTimeout(11000);
ok('the refresh leaves a box being typed in alone', (await page.inputValue('tr[data-grp="2"] .cls-team')) === 'Los Worms 2');
await page.click('#clsf button[type=submit]');
await page.waitForFunction(() => /Saved/.test(document.querySelector('#clsmsg').textContent), null, { timeout: 8000 });
s = await snapshot();
ok('a team renamed on the page goes to its Pico', s.ident[U(43)].team === 'Los Worms 2');

// add a group, remove it, rename the teacher
await page.click('#clsgrp'); await page.waitForSelector('tr[data-grp="3"]', { timeout: 8000 });
await page.click('tr[data-grp="3"] .cls-del'); await page.waitForFunction(() => !document.querySelector('tr[data-grp="3"]'), null, { timeout: 8000 });
ok('add a group, remove it', (await rowsNow()).length === 2);
await page.click('#clsrename'); await page.waitForFunction(() => document.querySelector('#clsteacher').value === 'Ms Hall', null, { timeout: 8000 });
ok('rename the teacher: the rows follow', (await rowsNow())[0][2] === 'Soil Keepers');

// the wall: grouped by class and period, named from the lists at once
await page.goto(W + '/?skin='); await page.waitForSelector('.tile', { timeout: 15000 });
// /api/now is cached 10 s and polled every 15 s: the wall follows a save within half a minute
await page.waitForFunction(() => /Ms Hall/.test(document.querySelector('.wall').textContent), null, { timeout: 40000 });
const wall = await page.$$eval('.group', (gs) => gs.filter((g) => !g.hidden).map((g) => [g.querySelector('h2').textContent, [...g.querySelectorAll('.tile')].map((t) => t.querySelector('.team').textContent + ' / ' + t.querySelector('.who span').textContent)]));
ok('wall: a group per class, the team names from the lists (also for the Pico that has not caught up)', wall[0][0] === 'Ms Hall · Period 1' && wall[0][1].join(';') === 'Soil Keepers / P1 · bin 40 · Pico 42;Los Worms 2 / P1 · bin 31 · Pico 43', JSON.stringify(wall));
ok('wall: Picos in no class are apart', /No class yet/.test(wall[wall.length - 1][0]) && wall[wall.length - 1][1].length === 2, JSON.stringify(wall[wall.length - 1]));
await page.screenshot({ path: SHOTS + '/classes-2-wall.png', fullPage: true });
const anon = await (await fetch(W + '/api/now?anon=1')).json();
ok('signed out: a class letter, never the teacher\'s name', anon.classes[42].cls === 'Class A' && !/Hall|Sliger/.test(JSON.stringify(anon.classes)), JSON.stringify(anon.classes[42]));
ok('no page errors', errs.length === 0, errs.join(' | '));
await browser.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
