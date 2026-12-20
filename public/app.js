const $ = s => document.querySelector(s);
const e = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rs = n => 'Rs. ' + Math.round(+n || 0).toLocaleString('en-US');
const today = () => new Date().toISOString().slice(0, 10), thisMonth = () => today().slice(0, 7);
const toast = m => { const t = $('#toast'); t.textContent = m; t.className = 'on'; clearTimeout(t.h); t.h = setTimeout(() => t.className = '', 3200); };
async function api(m, u, b, form) {
  const o = { method: m, credentials: 'same-origin', headers: { 'X-Requested-With': 'pnc' } };
  if (b && !form) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(b); } if (form) o.body = b;
  const r = await fetch('/api' + u, o), j = (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
  if (!r.ok) throw new Error(j?.error || r.statusText); return j;
}
const tag = (t, c = '') => `<span class="tag ${c}">${e(t)}</span>`;
const T = (cols, rows) => `<div class="tw"><table><thead><tr>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td>${c[1](r)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}" class="sub">Nothing here yet.</td></tr>`}</tbody></table></div>`;
const btn = (act, id, label, cls = 'g') => `<button class="btn s ${cls}" data-act="${act}" data-id="${e(id)}">${label}</button>`;
let ME, page, ST = { month: thisMonth(), date: today() };
const NAV = { principal: ['dash', 'punch', 'att', 'students', 'staff', 'fees', 'payroll', 'results', 'cast', 'cards', 'settings', 'users', 'audit'], accountant: ['dash', 'students', 'fees', 'cards'], faculty: ['dash', 'punch', 'att', 'results'], student: ['portal'] };
const LBL = { dash: 'Dashboard', punch: 'Biometric logs', att: 'Monthly attendance', students: 'Students', staff: 'Staff', fees: 'Fee challans', payroll: 'Payroll', results: 'Results & reports', cast: 'Broadcasts', cards: 'ID cards', settings: 'Rules & devices', users: 'User accounts', audit: 'Audit trail', portal: 'My portal' };
// ---- generic modal form ----
function ask(title, fields, vals, onSave, note) {
  const d = $('#dlg'); d.innerHTML = `<h3>${e(title)}</h3>${note ? `<p class="sub">${e(note)}</p>` : ''}<form method="dialog" id="mf">${fields.map(([n, l, t, o]) => `<label>${e(l)}${t === 'sel' ? `<select name="${n}">${o.map(x => `<option value="${e(x[0])}" ${String(x[0]) === String(vals[n]) ? 'selected' : ''}>${e(x[1])}</option>`).join('')}</select>` : t === 'file' ? `<input name="${n}" type="file" accept=".pdf,image/jpeg,image/png">` : `<input name="${n}" type="${t || 'text'}" ${t === 'number' ? 'step="any"' : ''} value="${e(vals[n] ?? '')}">`}</label>`).join('')}<div class="row"><button class="btn">Save</button><button type="button" class="btn g" data-act="close">Cancel</button></div></form>`;
  d.showModal(); $('#mf').onsubmit = async ev => { ev.preventDefault(); const fd = new FormData(ev.target); try { await onSave(fd); d.close(); } catch (x) { toast(x.message); } };
}
const obj = fd => Object.fromEntries([...fd].filter(([, v]) => typeof v === 'string'));
const num = (o, ks) => { ks.forEach(k => { if (o[k] !== undefined) o[k] = o[k] === '' ? null : +o[k]; }); return o; };
const show = (title, html) => { $('#dlg').innerHTML = `<h3>${e(title)}</h3>${html}<div class="row noprint"><button class="btn g" data-act="close">Close</button></div>`; $('#dlg').showModal(); };
const PROG = ['BSN (4 Years)', 'Post RN (2 Years)', 'ICU/CCU (1 Year)', 'LHV (2 Years)'].map(x => [x, x]), YN = [['false', 'No'], ['true', 'Yes']];
const bar = (h) => `<div class="row"><div class="sp">${h}</div></div>`;
const monthPick = () => `<input type="month" id="pm" value="${ST.month}" style="width:auto">`;
// ---- pages ----
const P = {
  async dash() { const d = await api('GET', '/dashboard'); return `<div class="grid"><div class="card stat"><b>${d.students}</b><span>Active students</span></div><div class="card stat"><b>${d.staff}</b><span>Active staff</span></div><div class="card stat"><b>${rs(d.fees.collected)}</b><span>Fees collected of ${rs(d.fees.billed)}</span></div><div class="card stat"><b>${rs(d.fees.fines)}</b><span>Shortage fines this month</span></div>${d.payroll ? `<div class="card stat"><b>${rs(d.payroll.net)}</b><span>Net payroll (deductions ${rs(d.payroll.deductions)})</span></div>` : ''}</div>`; },
  async punch() { const [l, p] = await Promise.all([api('GET', '/biometric/logs?date=' + ST.date), ME.role === 'principal' ? api('GET', '/biometric/punches?date=' + ST.date) : []]);
    return `<div class="row"><input type="date" id="pd" value="${ST.date}" style="width:auto">${ME.role === 'principal' ? '<button class="btn g" data-act="addPunch">Add manual punch</button>' : ''}</div><div class="card"><h3>Daily attendance</h3>${T([['Name', r => `<b>${e(r.name)}</b><br><span class="sub">${e(r.biometric_id)} • ${e(r.type)}</span>`], ['In', r => e(r.check_in)], ['Out', r => e(r.check_out || '—')], ['Status', r => tag(r.status, r.status === 'Present' ? 'ok' : 'w')]], l)}</div>
    ${ME.role === 'principal' ? `<div class="card"><h3>Raw punches</h3><p class="sub">Corrections need a written reason and are saved in the audit trail.</p>${T([['ID', r => e(r.biometric_id)], ['Time', r => e(new Date(r.punch_time).toLocaleString('en-GB'))], ['Source', r => e(r.device_id)], ['', r => btn('fixPunch', r.id, 'Correct')]], p)}</div>` : ''}`; },
  async att() { const a = await api('GET', '/attendance/monthly?month=' + ST.month); return `<div class="row">${monthPick()}</div><div class="card"><p class="sub">Counts Mon–Sat, excluding holidays and approved leaves, up to yesterday.</p>${T([['Name', r => `<b>${e(r.full_name)}</b><br><span class="sub">${e(r.biometric_id)} • ${e(r.type)}</span>`], ['Working days', r => r.working_days], ['Absences', r => r.absences], ['Attendance', r => r.pct + '%'], ['Fine / deduction', r => r.amount ? tag(rs(r.amount), 'b') : tag('None', 'ok')]], a)}</div>`; },
  async students() { const s = await api('GET', '/students'); return `<div class="row"><button class="btn" data-act="addStudent">Enroll student</button></div><div class="card">${T([['Student', r => `<b>${e(r.full_name)}</b><br><span class="sub">${e(r.roll_no)}</span>`], ['Program', r => e(r.program) + ' • ' + e(r.section)], ['Fees', r => rs(r.tuition_fee + r.lab_fee)], ['Hostel', r => r.hostel_resident ? tag('Yes') : '—'], ['', r => btn('editStudent', r.id, 'Edit') + ' ' + btn('resetStudent', r.id, 'Reset password') + (ME.role === 'principal' ? ' ' + btn('delStudent', r.id, 'Deactivate', 'r') : '')]], s)}</div>`; },
  async staff() { const s = await api('GET', '/staff'); return `<div class="row"><button class="btn" data-act="addStaff">Add staff</button></div><div class="card">${T([['Name', r => `<b>${e(r.full_name)}</b><br><span class="sub">${e(r.biometric_id)}</span>`], ['Role', r => e(r.role_title)], ['Basic', r => rs(r.basic_salary)], ['Leaves/mo', r => r.allowed_leaves ?? 'default'], ['', r => btn('editStaff', r.id, 'Edit') + ' ' + btn('delStaff', r.id, 'Deactivate', 'r')]], s)}</div>`; },
  async fees() { const f = await api('GET', '/fees?month=' + ST.month); return `<div class="row">${monthPick()}<button class="btn" data-act="genFees">Calculate challans</button></div><div class="card">${T([['Student', r => `<b>${e(r.full_name)}</b><br><span class="sub">${e(r.roll_no)}</span>`], ['Base', r => rs(r.base_fee)], ['Absences', r => r.absences], ['Fine', r => rs(r.shortage_fine)], ['Adjust', r => rs(r.adjustment)], ['Net', r => `<b>${rs(r.net_total)}</b>`], ['Status', r => tag(r.paid_status, r.paid_status === 'paid' ? 'ok' : 'w')], ['', r => btn('challan', r.id, 'Print') + (r.paid_status === 'unpaid' ? ' ' + btn('payFee', r.id, 'Mark paid') + (ME.role === 'principal' ? ' ' + btn('adjFee', r.id, 'Adjust') : '') : '')]], f)}</div>`; },
  async payroll() { const p = await api('GET', '/payroll?month=' + ST.month); return `<div class="row">${monthPick()}<button class="btn g" data-act="genPay">Calculate payroll</button><button class="btn" data-act="apprPay">Approve month</button></div><div class="card">${T([['Staff', r => `<b>${e(r.full_name)}</b><br><span class="sub">${e(r.role_title)}</span>`], ['Basic', r => rs(r.basic_salary)], ['Leaves', r => r.leaves_taken], ['Deduction', r => rs(r.deduction)], ['Adjust', r => rs(r.adjustment)], ['Net', r => `<b>${rs(r.net_pay)}</b>`], ['Status', r => tag(r.status, r.status === 'approved' ? 'ok' : 'w')], ['', r => r.status === 'draft' ? btn('adjPay', r.id, 'Adjust') : '']], p)}</div>`; },
  async results() { const r = await api('GET', '/results'); return `<div class="row"><button class="btn" data-act="addResult">Upload result report</button></div><div class="card">${T([['Student', x => `<b>${e(x.full_name)}</b><br><span class="sub">${e(x.roll_no)}</span>`], ['Report', x => e(x.title) + '<br><span class="sub">' + e(x.term) + '</span>'], ['Score', x => x.percentage + '% ' + tag(x.grade, x.grade === 'F' ? 'b' : 'ok')], ['File', x => x.file_name ? `<a href="/api/results/${e(x.id)}/file" target="_blank" rel="noopener">${e(x.file_name)}</a>` : '—'], ['', x => btn('editResult', x.id, 'Edit') + (ME.role === 'principal' ? ' ' + btn('delResult', x.id, 'Delete', 'r') : '')]], r)}</div>`; },
  async cast() { const b = await api('GET', '/broadcasts'); return `<div class="row"><button class="btn" data-act="addCast">New broadcast</button></div><div class="card">${T([['When', r => e(new Date(r.created_at).toLocaleString('en-GB'))], ['To', r => tag(r.audience)], ['Message', r => e(r.message)]], b)}</div>`; },
  async cards() { const s = await api('GET', '/students'); setTimeout(() => document.querySelectorAll('[data-q]').forEach(el => { try { new QRCode(el, { text: 'PNC|' + el.dataset.q, width: 70, height: 70 }); } catch { } }), 0); return `<div class="row"><button class="btn" data-act="print">Print cards</button></div><div class="grid printable" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${s.map(x => `<div class="idc"><div class="h">Prime College of Nursing<br><small>Student identity card</small></div><div class="bd"><div><b>${e(x.full_name)}</b><br>${e(x.program)}<br><span class="sub">ID: ${e(x.roll_no)} • ${e(x.blood_group || '')}<br>${x.hostel_resident ? 'Hostel resident' : 'Day scholar'}</span></div><div data-q="${e(x.roll_no)}"></div></div></div>`).join('')}</div>`; },
  async settings() { const [s, d, h, l] = await Promise.all([api('GET', '/settings'), api('GET', '/devices'), api('GET', '/holidays'), api('GET', '/leaves')]);
    return `<div class="card"><h3>Fee and attendance rules</h3><p class="sub">Used by every challan and payroll calculation. Changes are audited.</p><p>Fine per excess absence: <b>${rs(s.fine_per_day)}</b> • Allowed leaves: <b>${s.allowed_leaves}</b>/month • Staff deduction: <b>${rs(s.deduction_per_day)}</b> • Late grace: <b>${s.grace_minutes} min</b> • Shift: <b>${e(s.shift_start.slice(0, 5))}–${e(s.shift_end.slice(0, 5))}</b> • Section capacity: <b>${s.section_capacity}</b></p><button class="btn" data-act="editRules">Edit rules</button></div>
    <div class="card"><h3>Biometric machines</h3><p class="sub">Only machines listed here (by serial number) can send attendance.</p>${T([['Name', r => e(r.name)], ['Serial', r => e(r.serial)], ['Last seen', r => r.last_seen ? e(new Date(r.last_seen).toLocaleString('en-GB')) : 'never'], ['Status', r => r.active ? tag('active', 'ok') : tag('disabled', 'b')], ['', r => r.active ? btn('offDevice', r.serial, 'Disable', 'r') : '']], d)}<p><button class="btn" data-act="addDevice">Register machine</button></p></div>
    <div class="card"><h3>Holidays</h3>${T([['Day', r => e(String(r.day).slice(0, 10))], ['Note', r => e(r.note)]], h)}<p><button class="btn" data-act="addHoliday">Add holiday</button></p></div>
    <div class="card"><h3>Approved leaves</h3><p class="sub">An approved leave day does not count as an absence.</p>${T([['ID', r => e(r.biometric_id)], ['Day', r => e(String(r.day).slice(0, 10))], ['Reason', r => e(r.reason)]], l)}<p><button class="btn" data-act="addLeave">Approve a leave</button></p></div>`; },
  async users() { const u = await api('GET', '/users'); return `<div class="row"><button class="btn" data-act="addUser">New staff login</button></div><div class="card">${T([['Username', r => e(r.username)], ['Role', r => tag(r.role)], ['Status', r => r.active ? tag('active', 'ok') : tag('disabled', 'b')], ['', r => btn('resetUser', r.id, 'Reset password') + ' ' + btn('toggleUser', r.id + '|' + r.active, r.active ? 'Disable' : 'Enable', 'r')]], u)}</div>`; },
  async audit() { const a = await api('GET', '/audit'); return `<div class="card">${T([['When', r => e(new Date(r.created_at).toLocaleString('en-GB'))], ['Who', r => e(r.actor)], ['Action', r => e(r.action)], ['Target', r => e(r.target_table) + ' ' + e(r.target_id)], ['Reason', r => e(r.reason || '')]], a)}</div>`; },
  async portal() { const [m, r, b] = await Promise.all([api('GET', '/portal/me'), api('GET', '/results'), api('GET', '/broadcasts')]), s = m.student;
    return `<div class="grid"><div class="card stat"><b style="font-size:18px">${e(s.full_name)}</b><span>${e(s.program)} • ${e(s.roll_no)}</span></div><div class="card stat"><b>${m.attendance.pct}%</b><span>${m.attendance.absences} absences this month</span></div></div>
    <div class="card"><h3>My fee challans</h3>${T([['Month', x => e(String(x.month).slice(0, 7))], ['Fine', x => rs(x.shortage_fine)], ['Net', x => `<b>${rs(x.net_total)}</b>`], ['Status', x => tag(x.paid_status, x.paid_status === 'paid' ? 'ok' : 'w')]], m.fees)}</div>
    <div class="card"><h3>My result reports</h3>${T([['Report', x => e(x.title)], ['Term', x => e(x.term)], ['Score', x => x.percentage + '% ' + tag(x.grade, x.grade === 'F' ? 'b' : 'ok')], ['Remarks', x => e(x.remarks || '')], ['File', x => x.file_name ? `<a href="/api/results/${e(x.id)}/file" target="_blank" rel="noopener">Open</a>` : '—']], r)}</div>
    <div class="card"><h3>Notices</h3>${b.map(x => `<p>${e(x.message)}<br><span class="sub">${e(new Date(x.created_at).toLocaleDateString('en-GB'))}</span></p>`).join('') || '<p class="sub">No notices.</p>'}</div>`; }
};
// ---- actions ----
const done = (m) => { toast(m); render(); };
const pw = (who, p) => show('Password created', `<p>Give this one-time password to <b>${e(who)}</b>. It is shown only once and must be changed at first sign-in.</p><p style="font-size:22px"><b>${e(p)}</b></p>`);
const SFIELDS = [['full_name', 'Full name'], ['program', 'Program', 'sel', PROG], ['section', 'Section', 'sel', [['A', 'A'], ['B', 'B']]], ['tuition_fee', 'Tuition fee (Rs.)', 'number'], ['lab_fee', 'Lab fee (Rs.)', 'number'], ['hostel_resident', 'Hostel resident', 'sel', YN], ['blood_group', 'Blood group']];
const fixS = o => { num(o, ['tuition_fee', 'lab_fee']); o.hostel_resident = o.hostel_resident === 'true'; return o; };
const A = {
  close: () => $('#dlg').close(), print: () => window.print(), challan: async id => { const f = (await api('GET', '/fees?month=' + ST.month)).find(x => x.id === id);
    show('Fee challan: ' + ST.month, `<div class="printable"><p><b>${e(f.full_name)}</b> (${e(f.roll_no)})<br>${e(f.program)}</p>${T([['Item', r => e(r[0])], ['Amount', r => rs(r[1])]], [['Tuition and lab', f.base_fee], ['Shortage fine (' + f.absences + ' absences)', f.shortage_fine], ['Adjustment', f.adjustment]])}<p><b>Net payable: ${rs(f.net_total)}</b> ${tag(f.paid_status)}</p></div><button class="btn noprint" data-act="print">Print</button>`); },
  addStudent: () => ask('Enroll student', [['roll_no', 'Roll / biometric ID (e.g. STU-2046)'], ...SFIELDS], { tuition_fee: 45000, lab_fee: 5000, hostel_resident: 'false', section: 'A' }, async fd => { const r = await api('POST', '/students', fixS(obj(fd))); render(); pw(r.student.full_name, r.password); }),
  editStudent: async id => { const s = (await api('GET', '/students')).find(x => x.id === id); ask('Edit student', [...SFIELDS, ['reason', 'Reason for change']], { ...s, hostel_resident: String(s.hostel_resident) }, async fd => { await api('PATCH', '/students/' + id, fixS(obj(fd))); done('Student updated'); }); },
  resetStudent: async id => { const r = await api('POST', `/students/${id}/reset-password`); pw('the student', r.password); },
  delStudent: id => ask('Deactivate student?', [['ok', 'Type YES to confirm']], {}, async fd => { if (fd.get('ok') !== 'YES') throw new Error('Type YES to confirm'); await api('DELETE', '/students/' + id); done('Student deactivated (records kept)'); }, 'The student and portal login are switched off. Fee and attendance history stays.'),
  addStaff: () => ask('Add staff', [['biometric_id', 'Biometric ID (e.g. BIO-106)'], ['full_name', 'Full name'], ['role_title', 'Role'], ['basic_salary', 'Basic salary (Rs.)', 'number'], ['allowed_leaves', 'Leaves per month (blank = default)', 'number']], {}, async fd => { await api('POST', '/staff', num(obj(fd), ['basic_salary', 'allowed_leaves'])); done('Staff added'); }),
  editStaff: async id => { const s = (await api('GET', '/staff')).find(x => x.id === id); ask('Edit staff', [['full_name', 'Full name'], ['role_title', 'Role'], ['basic_salary', 'Basic salary (Rs.)', 'number'], ['allowed_leaves', 'Leaves per month (blank = default)', 'number'], ['reason', 'Reason for change']], s, async fd => { await api('PATCH', '/staff/' + id, num(obj(fd), ['basic_salary', 'allowed_leaves'])); done('Staff updated'); }); },
  delStaff: id => ask('Deactivate staff?', [['ok', 'Type YES to confirm']], {}, async fd => { if (fd.get('ok') !== 'YES') throw new Error('Type YES to confirm'); await api('DELETE', '/staff/' + id); done('Staff deactivated'); }),
  genFees: async () => { const r = await api('POST', '/fees/generate', { month: ST.month }); done(`Calculated ${r.students} challans. Paid ones are never changed.`); },
  payFee: async id => { await api('PATCH', `/fees/${id}/pay`); done('Payment recorded'); },
  adjFee: id => ask('Adjust challan', [['adjustment', 'Amount (negative waives a fine)', 'number'], ['reason', 'Reason (required)']], {}, async fd => { await api('PATCH', `/fees/${id}/adjust`, num(obj(fd), ['adjustment'])); done('Challan adjusted'); }),
  genPay: async () => { const r = await api('POST', '/payroll/generate', { month: ST.month }); done(`Calculated ${r.staff} pay records`); },
  adjPay: id => ask('Adjust pay', [['adjustment', 'Amount (negative = extra deduction, positive = bonus)', 'number'], ['reason', 'Reason (required)']], {}, async fd => { await api('PATCH', `/payroll/${id}/adjust`, num(obj(fd), ['adjustment'])); done('Pay adjusted'); }),
  apprPay: () => ask('Approve payroll?', [['ok', 'Type YES to lock ' + ST.month]], {}, async fd => { if (fd.get('ok') !== 'YES') throw new Error('Type YES to confirm'); const r = await api('POST', '/payroll/approve', { month: ST.month }); done(`Approved ${r.approved} records`); }, 'Approved payroll can no longer be changed.'),
  addResult: async () => { const s = await api('GET', '/students'); ask('Upload result report', [['student_id', 'Student', 'sel', s.map(x => [x.id, x.full_name + ' (' + x.roll_no + ')'])], ['title', 'Report title'], ['term', 'Term (e.g. Fall 2026)'], ['percentage', 'Percentage', 'number'], ['remarks', 'Remarks'], ['file', 'Report file (PDF, JPG or PNG, max 10 MB)', 'file']], {}, async fd => { await api('POST', '/results', fd, true); done('Result published to the student portal'); }); },
  editResult: async id => { const r = (await api('GET', '/results')).find(x => x.id === id); ask('Edit result', [['title', 'Title'], ['term', 'Term'], ['percentage', 'Percentage', 'number'], ['remarks', 'Remarks'], ['reason', 'Reason for change']], r, async fd => { await api('PATCH', '/results/' + id, num(obj(fd), ['percentage'])); done('Result updated'); }); },
  delResult: id => ask('Delete this result?', [['ok', 'Type YES to confirm']], {}, async fd => { if (fd.get('ok') !== 'YES') throw new Error('Type YES to confirm'); await api('DELETE', '/results/' + id); done('Result deleted'); }),
  addCast: () => ask('New broadcast', [['audience', 'Send to', 'sel', [['all', 'Everyone'], ['students', 'Students'], ['staff', 'Staff'], ['hostel', 'Hostel residents']]], ['message', 'Message (max 500 characters)']], {}, async fd => { await api('POST', '/broadcasts', obj(fd)); done('Broadcast sent'); }),
  editRules: async () => { const s = await api('GET', '/settings'); ask('Edit rules', [['fine_per_day', 'Fine per excess absence day (Rs.)', 'number'], ['allowed_leaves', 'Allowed leaves per month', 'number'], ['min_attendance', 'Minimum attendance %', 'number'], ['grace_minutes', 'Late grace (minutes)', 'number'], ['deduction_per_day', 'Staff deduction per excess leave (Rs.)', 'number'], ['shift_start', 'Shift start', 'time'], ['shift_end', 'Shift end', 'time'], ['section_capacity', 'Section capacity', 'number'], ['reason', 'Reason for change']], { ...s, shift_start: s.shift_start.slice(0, 5), shift_end: s.shift_end.slice(0, 5) }, async fd => { await api('PUT', '/settings', num(obj(fd), ['fine_per_day', 'allowed_leaves', 'min_attendance', 'grace_minutes', 'deduction_per_day', 'section_capacity'])); done('Rules saved. Recalculate challans and payroll to apply them.'); }); },
  addDevice: () => ask('Register biometric machine', [['name', 'Name (e.g. Main Gate)'], ['serial', 'Serial number (printed on the machine / in its menu)']], {}, async fd => { await api('POST', '/devices', obj(fd)); done('Machine registered'); }),
  offDevice: async sn => { await api('DELETE', '/devices/' + sn); done('Machine disabled'); },
  addHoliday: () => ask('Add holiday', [['day', 'Date', 'date'], ['note', 'Note']], {}, async fd => { await api('POST', '/holidays', obj(fd)); done('Holiday added'); }),
  addLeave: () => ask('Approve leave', [['biometric_id', 'Biometric ID'], ['day', 'Date', 'date'], ['reason', 'Reason']], {}, async fd => { await api('POST', '/leaves', obj(fd)); done('Leave approved'); }),
  addUser: () => ask('New staff login', [['username', 'Username'], ['role', 'Role', 'sel', [['accountant', 'Accountant'], ['faculty', 'Faculty / Coordinator'], ['principal', 'Principal / Super Admin']]]], {}, async fd => { const r = await api('POST', '/users', obj(fd)); render(); pw(r.username, r.password); }),
  resetUser: async id => { const r = await api('POST', `/users/${id}/reset-password`); pw('this user', r.password); },
  toggleUser: async v => { const [id, a] = v.split('|'); await api('PATCH', '/users/' + id, { active: a !== 'true' }); done('User updated'); },
  addPunch: () => ask('Add manual punch', [['biometric_id', 'Biometric ID'], ['punch_time', 'Date and time', 'datetime-local'], ['reason', 'Reason (required)']], {}, async fd => { const o = obj(fd); o.punch_time = new Date(o.punch_time).toISOString(); await api('POST', '/biometric/punches', o); done('Punch added'); }),
  fixPunch: id => ask('Correct punch', [['punch_time', 'New date and time', 'datetime-local'], ['reason', 'Reason (required)']], {}, async fd => { const o = obj(fd); o.punch_time = new Date(o.punch_time).toISOString(); await api('PATCH', '/biometric/punches/' + id, o); done('Punch corrected'); }),
  logout: async () => { await api('POST', '/auth/logout'); location.reload(); }
};
document.addEventListener('click', ev => { const b = ev.target.closest('[data-act]'); if (b) { ev.preventDefault(); Promise.resolve(A[b.dataset.act]?.(b.dataset.id)).catch(x => toast(x.message)); } const n = ev.target.closest('[data-nav]'); if (n) { page = n.dataset.nav; render(); } });
document.addEventListener('change', ev => { if (ev.target.id === 'pm') ST.month = ev.target.value; else if (ev.target.id === 'pd') ST.date = ev.target.value; else return; render(); });
async function render() {
  const body = await P[page]().catch(x => `<div class="card"><b>${e(x.message)}</b></div>`);
  $('#app').innerHTML = `<nav id="side"><h1>Prime Nursing ERP</h1>${NAV[ME.role].map(p => `<a tabindex="0" data-nav="${p}" class="${p === page ? 'on' : ''}">${LBL[p]}</a>`).join('')}</nav><header id="top"><h2>${LBL[page]}</h2><span class="sub">${e(ME.username)} • ${e(ME.role)}</span><button class="btn g" data-act="logout">Sign out</button></header><main>${body}</main>`;
 let sideOpen = true;
document.addEventListener('click', ev => {
  if (ev.target.closest('#sideToggle')) {
    sideOpen = !sideOpen;
    document.body.classList.toggle('side-closed', !sideOpen);
  }
});

async function render() {
  const body = await P[page]().catch(x => `<div class="card"><b>${e(x.message)}</b></div>`);
  document.body.classList.toggle('side-closed', !sideOpen);
  $('#app').innerHTML = `
    <nav id="side">
      <div class="brand-box">
        <img src="/logo.png" alt="Prime College of Nursing" class="pcn-logo">
        <h1>Prime Nursing ERP</h1>
        <button id="sideToggle" class="side-x" title="Close menu">&times;</button>
      </div>
      ${NAV[ME.role].map(p => `<a tabindex="0" data-nav="${p}" class="${p === page ? 'on' : ''}">${LBL[p]}</a>`).join('')}
    </nav>
    <header id="top">
      <button id="sideToggle" class="side-ham" title="Open menu">&#9776;</button>
      <h2>${LBL[page]}</h2>
      <span class="sub">${e(ME.username)} • ${e(ME.role)}</span>
      <button class="btn g" data-act="logout">Sign out</button>
    </header>
    <main>${body}</main>
  `;
}

function login(msg) {
  $('#app').innerHTML = `<form class="card login" id="lf"><img src="/logo.png" alt="Prime College of Nursing" class="pcn-logo login-logo"><h2>Prime College of Nursing</h2><p class="sub">${e(msg || 'Sign in with your college account. Students use their roll number.')}</p><label>Username<input name="username" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="btn">Sign in</button></form>`;
  $('#lf').onsubmit = async ev => { ev.preventDefault(); try { await api('POST', '/auth/login', Object.fromEntries(new FormData(ev.target))); start(); } catch (x) { toast(x.message); } };
}

async function start() {
  try { ME = await api('GET', '/auth/me'); } catch { return login(); }
  if (ME.must_change) { $('#app').innerHTML = `<form class="card login" id="cf"><h2>Choose a new password</h2><p class="sub">Use at least 10 characters. You must do this before continuing.</p><label>New password<input name="p" type="password" minlength="10" autocomplete="new-password" required></label><button class="btn">Save password</button></form>`; $('#cf').onsubmit = async ev => { ev.preventDefault(); try { await api('POST', '/auth/change-password', { password: new FormData(ev.target).get('p') }); start(); } catch (x) { toast(x.message); } }; return; }
  page = NAV[ME.role][0]; render();
}
start();
