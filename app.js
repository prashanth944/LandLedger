'use strict';
// LendLedger yearly interest: 24% or 18%. Keeps existing localStorage record keys.
const DB_KEY = 'lendledger_pro_v1',
    PIN_KEY = 'lendledger_pin_v1';
const $ = id => document.getElementById(id);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
} [c]));
const money = x => Number(x || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2
});
const localDate = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today = () => localDate(new Date());
const stamp = () => new Date().toLocaleDateString('en-IN');

function addYears(s, n = 1) {
    const [y, m, d] = s.split('-').map(Number), last = new Date(y + n, m, 0).getDate();
    return localDate(new Date(y + n, m - 1, Math.min(d, last)))
}

function daysUntil(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return Infinity;
    const [y, m, d] = s.split('-').map(Number), now = new Date();
    return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000)
}
let records = [];
try {
    const parsed = JSON.parse(localStorage.getItem(DB_KEY) || '[]');
    if (Array.isArray(parsed)) records = parsed
} catch (e) {
    console.error('Invalid local data', e)
}

function normalize(r) {
    return {
        ...r,
        id: String(r.id),
        name: String(r.name || ''),
        phone: String(r.phone || ''),
        principal: Number(r.principal) || 0,
        interestRate: Number(r.interestRate) === 18 ? 18 : 24,
        dueDate: String(r.dueDate || today()),
        settled: Boolean(r.settled),
        totalInterestCollected: Number(r.totalInterestCollected) || 0,
        logs: Array.isArray(r.logs) ? r.logs : []
    }
}
records = records.filter(r => r && r.id != null).map(normalize);
let savedPin = localStorage.getItem(PIN_KEY),
    pinBuffer = '',
    isSettingPin = !savedPin,
    currentFilter = 'all';
const find = id => records.find(r => r.id === String(id));
const yearlyInterest = r => Math.round(r.principal * r.interestRate) / 100;

function saveDB() {
    try {
        localStorage.setItem(DB_KEY, JSON.stringify(records));
        render();
        return true
    } catch (e) {
        console.error(e);
        alert('Could not save. Export a backup and check device storage.');
        return false
    }
}

function updatePinDots() {
    document.querySelectorAll('.pin-dot').forEach((d, i) => d.classList.toggle('filled', i < pinBuffer.length))
}

function initPinScreen() {
    pinBuffer = '';
    updatePinDots();
    isSettingPin = !savedPin;
    $('pinTitle').textContent = isSettingPin ? 'Create 4-Digit PIN' : 'Enter 4-Digit PIN';
    $('pinSub').textContent = isSettingPin ? 'Set a PIN for this device' : 'Unlock LendLedger';
    $('pinScreen').style.display = 'flex'
}

function pressPin(n) {
    if (pinBuffer.length >= 4 || !/^\d$/.test(n)) return;
    pinBuffer += n;
    updatePinDots();
    if (pinBuffer.length !== 4) return;
    const entered = pinBuffer;
    setTimeout(() => {
        if (isSettingPin) {
            try {
                localStorage.setItem(PIN_KEY, entered);
                savedPin = entered;
                $('pinScreen').style.display = 'none';
                alert('PIN saved.')
            } catch {
                alert('PIN could not be saved.')
            }
        } else if (entered === savedPin) {
            $('pinScreen').style.display = 'none'
        } else alert('Incorrect PIN');
        pinBuffer = '';
        updatePinDots()
    }, 120)
}

function clearPin() {
    pinBuffer = pinBuffer.slice(0, -1);
    updatePinDots()
}

function lockApp() {
    initPinScreen()
}

function resetPinPrompt() {
    if (savedPin && prompt('Enter existing PIN to reset:') !== savedPin) return alert('Incorrect PIN');
    if (!confirm('Reset PIN? Borrower records will remain.')) return;
    localStorage.removeItem(PIN_KEY);
    savedPin = null;
    initPinScreen()
}

function setFilter(f, btn) {
    currentFilter = f;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    render()
}

function updateInAppNotifications() {
    const due = records.filter(r => !r.settled && daysUntil(r.dueDate) <= 5).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    $('notifCount').style.display = due.length ? 'inline-block' : 'none';
    $('notifCount').textContent = due.length;
    $('notifList').innerHTML = due.length ? due.map(r => {
        const diff = daysUntil(r.dueDate);
        return `<div class="notif-item ${diff<0?'over':''}"><strong>${esc(r.name)}</strong> · ${diff<0?`Overdue ${-diff} days`:diff===0?'Due today':`Due in ${diff} days`}<br><small>Yearly interest: ₹${money(yearlyInterest(r))} (${r.interestRate}%) · ${esc(r.dueDate)}</small></div>`
    }).join('') : '<p>No dates due within the next five days.</p>'
}

function openNotifs() {
    updateInAppNotifications();
    $('notifModal').style.display = 'block'
}

function render() {
    updateInAppNotifications();
    const active = records.filter(r => !r.settled);
    $('totPrincipal').textContent = '₹' + money(active.reduce((s, r) => s + r.principal, 0));
    $('totInterest').textContent = '₹' + money(active.reduce((s, r) => s + yearlyInterest(r), 0));
    const q = $('searchInput').value.trim().toLowerCase();
    const visible = records.filter(r => {
        if (q && !r.name.toLowerCase().includes(q) && !r.phone.includes(q)) return false;
        if (currentFilter === 'settled') return r.settled;
        if (r.settled) return false;
        if (currentFilter === 'due') return daysUntil(r.dueDate) <= 5;
        return true
    }).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    $('list').innerHTML = visible.length ? visible.map(r => {
        const diff = daysUntil(r.dueDate),
            badge = r.settled ? '<span class="badge b-ok">Settled</span>' : diff < 0 ? `<span class="badge b-over">Overdue ${-diff}d</span>` : diff <= 5 ? `<span class="badge b-soon">${diff===0?'Due today':`Due in ${diff}d`}</span>` : `<span class="badge b-ok">Due ${esc(r.dueDate)}</span>`;
        const status = r.settled ? 'settled' : diff < 0 ? 'overdue' : diff <= 5 ? 'soon' : '';
        const phone = r.phone.replace(/\D/g, '');
        const msg = encodeURIComponent(`Hi ${r.name}, reminder about yearly interest of ₹${money(yearlyInterest(r))} (${r.interestRate}% p.a.) on principal ₹${money(r.principal)}, due ${r.dueDate}.`);
        return `<div class="card ${status}"><div class="row"><strong>${esc(r.name)}</strong>${badge}</div><div style="margin:8px 0;font-size:14px">Principal: <b>₹${money(r.principal)}</b> · Yearly interest: <b>₹${money(yearlyInterest(r))}</b> (${r.interestRate}%)</div><div style="font-size:12px;color:var(--muted)">Next date: ${esc(r.dueDate)} · Interest collected: ₹${money(r.totalInterestCollected)}</div>${r.logs.length?`<div class="history">${r.logs.slice().reverse().map(x=>`<div>• ${esc(x)}</div>`).join('')}</div>`:''}<div class="actions">${!r.settled?`<button class="btn btn-ok" data-action="interest" data-id="${esc(r.id)}">💰 Mark Yearly Int. Paid</button><button class="btn btn-warn" data-action="partial" data-id="${esc(r.id)}">💸 Partial Pay</button>`:''}<button class="btn btn-primary" data-action="edit" data-id="${esc(r.id)}">✏️ Update / Date</button>${phone?`<a href="tel:${phone}"><button class="btn">📞</button></a><a href="https://wa.me/${phone}?text=${msg}" target="_blank" rel="noopener noreferrer"><button class="btn">💬</button></a>`:''}<button class="btn" data-action="settle" data-id="${esc(r.id)}">${r.settled?'↩️ Reopen':'✅ Settle'}</button><button class="btn btn-danger" data-action="delete" data-id="${esc(r.id)}">🗑️</button></div></div>`
    }).join('') : '<p style="text-align:center;color:var(--muted);padding:35px 0">No records found. Tap + to add a borrower.</p>'
}
document.addEventListener('click', e => {
    const b = e.target.closest('button[data-action]');
    if (!b) return;
    const id = b.dataset.id;
    switch (b.dataset.action) {
        case 'interest':
            collectYearlyInterest(id);
            break;
        case 'partial':
            openPartialModal(id);
            break;
        case 'edit':
            openForm(id);
            break;
        case 'settle':
            toggleSettled(id);
            break;
        case 'delete':
            deleteRec(id);
            break
    }
});

function collectYearlyInterest(id) {
    const r = find(id);
    if (!r || r.settled) return;
    const amount = yearlyInterest(r);
    if (!confirm(`Record ₹${money(amount)} as FULL YEAR interest for ${r.name} at ${r.interestRate}% and advance due date by one year?`)) return;
    r.totalInterestCollected += amount;
    r.dueDate = addYears(r.dueDate);
    r.logs.push(`${stamp()}: Full-year interest ₹${money(amount)} received at ${r.interestRate}%. Next due: ${r.dueDate}`);
    saveDB()
}

function openPartialModal(id) {
    const r = find(id);
    if (!r || r.settled) return;
    $('partialId').value = r.id;
    $('partialInfo').textContent = `${r.name}: Outstanding ₹${money(r.principal)} · Yearly interest ₹${money(yearlyInterest(r))} (${r.interestRate}%)`;
    $('partialAmt').value = '';
    $('partialNextDate').value = r.dueDate;
    $('partialModal').style.display = 'block'
}

function applyPartialPayment() {
    const r = find($('partialId').value),
        paid = Number($('partialAmt').value),
        next = $('partialNextDate').value;
    if (!r || !Number.isFinite(paid) || paid <= 0 || paid > r.principal) return alert('Enter a valid principal repayment.');
    r.principal = Math.round((r.principal - paid) * 100) / 100;
    if (next) r.dueDate = next;
    if (r.principal === 0) r.settled = true;
    r.logs.push(`${stamp()}: Principal repaid ₹${money(paid)}. Outstanding ₹${money(r.principal)}. Estimated full-year interest ₹${money(yearlyInterest(r))}${r.settled?' · Settled':''}`);
    $('partialModal').style.display = 'none';
    saveDB()
}

function openForm(id = '') {
    const r = id ? find(id) : null;
    if (id && !r) return alert('Record not found');
    $('modalTitle').textContent = r ? 'Update Borrower / Date' : 'Add Borrower';
    $('editId').value = r?.id || '';
    $('name').value = r?.name || '';
    $('phone').value = r?.phone || '';
    $('principal').value = r ? r.principal : '';
    $('interestRate').value = String(r?.interestRate || 24);
    $('dueDate').value = r?.dueDate || addYears(today());
    $('notes').value = '';
    $('formModal').style.display = 'block'
}

function closeForm() {
    $('formModal').style.display = 'none'
}

function saveBorrower() {
    const id = $('editId').value,
        name = $('name').value.trim(),
        phone = $('phone').value.trim(),
        raw = $('principal').value.trim(),
        principal = Number(raw),
        rate = Number($('interestRate').value),
        dueDate = $('dueDate').value,
        note = $('notes').value.trim();
    if (!name || !raw || !Number.isFinite(principal) || principal <= 0 || ![18, 24].includes(rate) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return alert('Enter valid name, principal, yearly interest rate and date.');
    if (id) {
        const r = find(id);
        if (!r) return alert('Record not found');
        r.logs.push(`${stamp()}: Updated principal ₹${money(principal)}, yearly rate ${rate}%, next date ${dueDate}${note?' · '+note:''}`);
        Object.assign(r, {
            name,
            phone,
            principal,
            interestRate: rate,
            dueDate
        })
    } else records.push({
        id: crypto.randomUUID?.() || String(Date.now()),
        name,
        phone,
        principal,
        interestRate: rate,
        dueDate,
        settled: false,
        totalInterestCollected: 0,
        logs: [`${stamp()}: Lent ₹${money(principal)} at ${rate}% yearly, due ${dueDate}${note?' · '+note:''}`]
    });
    closeForm();
    saveDB()
}

function toggleSettled(id) {
    const r = find(id);
    if (!r) return;
    if (!confirm(r.settled ? 'Reopen loan?' : 'Mark settled? This does NOT record repayment.')) return;
    r.settled = !r.settled;
    r.logs.push(`${stamp()}: Marked ${r.settled?'settled':'active'}`);
    saveDB()
}

function deleteRec(id) {
    if (!find(id) || !confirm('Permanently delete borrower and history?')) return;
    records = records.filter(r => r.id !== String(id));
    saveDB()
}

function exportBackup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(records, null, 2)], {
            type: 'application/json'
        })),
        a = document.createElement('a');
    a.href = url;
    a.download = `LendLedger_Backup_${today()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function importBackup(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const data = JSON.parse(reader.result);
            if (!Array.isArray(data) || !data.every(r => r && r.id != null && typeof r.name === 'string' && Number.isFinite(Number(r.principal)) && Number(r.principal) >= 0)) throw Error('Invalid borrower data');
            if (!confirm('Replace ALL current records with backup?')) return;
            const old = records;
            records = data.map(normalize);
            if (!saveDB()) {
                records = old;
                return
            }
            alert('Backup restored. Older records default to 24% yearly.')
        } catch (err) {
            alert('Invalid backup: ' + err.message)
        } finally {
            e.target.value = ''
        }
    };
    reader.readAsText(file)
}
initPinScreen();
render();
