'use strict';
// LendLedger: replace your existing app.js with this file. Compatible with supplied index.html.
const DB_KEY = 'lendledger_pro_v1';
const PIN_KEY = 'lendledger_pin_v1';
let records = [];
try {
  const stored = JSON.parse(localStorage.getItem(DB_KEY) || '[]');
  records = Array.isArray(stored) ? stored : [];
} catch (err) { console.error('Could not load ledger:', err); }
const DEFAULT_PIN = '9289';

let savedPin = localStorage.getItem(PIN_KEY);

if (!savedPin) {
    savedPin = DEFAULT_PIN;
    localStorage.setItem(PIN_KEY, DEFAULT_PIN);
}
let pinBuffer = '';
let isSettingPin = !savedPin;
let currentFilter = 'all';
const el = id => document.getElementById(id);
const inr = value => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const stamp = () => new Date().toLocaleDateString('en-IN');
const todayISO = () => localISO(new Date());
function localISO(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function addMonths(dateString, months = 1) {
  const [y, m, d] = dateString.split('-').map(Number);
  const target = new Date(y, m - 1 + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, lastDay));
  return localISO(target);
}
function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}
function getRecord(id) { return records.find(r => String(r.id) === String(id)); }
function normalizeRecord(r) {
  return {
    ...r,
    id: String(r.id),
    name: String(r.name || ''),
    phone: String(r.phone || ''),
    principal: Number(r.principal) || 0,
    dueDate: String(r.dueDate || todayISO()),
    reminderType: String(r.reminderType || 'Monthly Interest'),
    settled: Boolean(r.settled),
    totalInterestCollected: Number(r.totalInterestCollected) || 0,
    logs: Array.isArray(r.logs) ? r.logs : []
  };
}
records = records.filter(r => r && typeof r === 'object' && r.id != null).map(normalizeRecord);
function saveDB() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(records));
    render();
    return true;
  } catch (err) {
    console.error('Storage error:', err);
    alert('Could not save. Your browser storage may be full or unavailable. Export a backup.');
    return false;
  }
}
function initPinScreen() {
  pinBuffer = '';
  updatePinDots();
  isSettingPin = !savedPin;
  el('pinTitle').textContent = isSettingPin ? 'Create 4-Digit PIN' : 'Enter 4-Digit PIN';
  el('pinSub').textContent = 'Enter your 4-digit PIN';
  el('pinScreen').style.display = 'flex';
}
function pressPin(num) {
  if (!/^\d$/.test(String(num)) || pinBuffer.length >= 4) return;
  pinBuffer += String(num);
  updatePinDots();
  if (pinBuffer.length !== 4) return;
  const entered = pinBuffer;
  setTimeout(() => {
    if (isSettingPin) {
      try { localStorage.setItem(PIN_KEY, entered); }
      catch { alert('Unable to save PIN in this browser.'); pinBuffer = ''; updatePinDots(); return; }
      savedPin = entered;
      isSettingPin = false;
      el('pinScreen').style.display = 'none';
      alert('PIN saved. Tap 🔒 to lock your screen.');
    } else if (entered === savedPin) {
      el('pinScreen').style.display = 'none';
    } else {
      alert('Incorrect PIN');
    }
    pinBuffer = '';
    updatePinDots();
  }, 120);
}
function clearPin() { pinBuffer = pinBuffer.slice(0, -1); updatePinDots(); }
function updatePinDots() {
  document.querySelectorAll('.pin-dot').forEach((dot, i) => dot.classList.toggle('filled', i < pinBuffer.length));
}
function lockApp() { initPinScreen(); }
function resetPinPrompt() {
  // Resetting without authentication bypasses the lock. Require the existing PIN.
  if (savedPin && prompt('Enter your current PIN to reset it:') !== savedPin) {
    alert('Incorrect PIN. PIN was not reset.'); return;
  }
  if (!confirm('Reset your PIN? Borrower records will remain on this device.')) return;
  localStorage.removeItem(PIN_KEY);
  savedPin = null;
  initPinScreen();
}
function setFilter(filter, button) {
  currentFilter = filter;
  document.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));
  if (button) button.classList.add('active');
  render();
}
function daysUntil(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr))) return Infinity;
  const [y, m, d] = dateStr.split('-').map(Number);
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}
function monthlyInterest(r) { return Number(r.principal) * 0.02; }
function updateInAppNotifications() {
  const alerts = records.filter(r => !r.settled && daysUntil(r.dueDate) <= 5)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const badge = el('notifCount');
  badge.style.display = alerts.length ? 'inline-block' : 'none';
  badge.textContent = String(alerts.length);
  el('notifList').innerHTML = alerts.length ? alerts.map(r => {
    const diff = daysUntil(r.dueDate);
    const label = diff < 0 ? `Overdue by ${Math.abs(diff)} day(s)` : (diff === 0 ? 'Due TODAY' : `Due in ${diff} day(s)`);
    return `<div class="notif-item ${diff < 0 ? 'over' : ''}">
      <strong>${escapeHTML(r.name)}</strong> — <span style="color:${diff < 0 ? '#fca5a5' : '#fcd34d'}">${label}</span><br>
      <small style="color:var(--muted)">${escapeHTML(r.reminderType)}: Estimated monthly interest ₹${inr(monthlyInterest(r))} (Principal ₹${inr(r.principal)}) · ${escapeHTML(r.dueDate)}</small>
    </div>`;
  }).join('') : '<p style="color:var(--muted);font-size:13px">No overdue or upcoming dues within the next 5 days.</p>';
}
function openNotifs() { updateInAppNotifications(); el('notifModal').style.display = 'block'; }
function render() {
  updateInAppNotifications();
  const list = el('list');
  const query = el('searchInput').value.trim().toLowerCase();
  const active = records.filter(r => !r.settled);
  el('totPrincipal').textContent = '₹' + inr(active.reduce((sum, r) => sum + r.principal, 0));
  el('totInterest').textContent = '₹' + inr(active.reduce((sum, r) => sum + monthlyInterest(r), 0));
  const filtered = records.filter(r => {
    if (query && !r.name.toLowerCase().includes(query) && !r.phone.includes(query)) return false;
    const diff = daysUntil(r.dueDate);
    if (currentFilter === 'settled') return r.settled;
    if (r.settled) return false;
    if (currentFilter === 'due') return diff <= 5;
    if (currentFilter === 'promised') return r.reminderType !== 'Monthly Interest';
    return true;
  }).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (!filtered.length) {
    list.innerHTML = '<p style="color:#94a3b8;text-align:center;margin-top:40px">No records found. Tap + to add a borrower.</p>';
    return;
  }
  list.innerHTML = filtered.map(r => {
    const diff = daysUntil(r.dueDate);
    let statusClass = '';
    let badge = `<span class="badge b-ok">In ${diff}d (${escapeHTML(r.dueDate)})</span>`;
    if (r.settled) {
      statusClass = 'settled'; badge = '<span class="badge b-ok">Settled</span>';
    } else if (diff < 0) {
      statusClass = 'overdue'; badge = `<span class="badge b-over">Overdue ${Math.abs(diff)}d (${escapeHTML(r.dueDate)})</span>`;
    } else if (diff <= 5) {
      statusClass = 'soon'; badge = `<span class="badge b-soon">${diff === 0 ? 'DUE TODAY' : `Due in ${diff}d`} (${escapeHTML(r.dueDate)})</span>`;
    }
    const logsHtml = r.logs.slice().reverse().map(log => `<div>• ${escapeHTML(log)}</div>`).join('');
    const safeId = escapeHTML(r.id);
    const phone = r.phone.replace(/\D/g, '');
    const waMessage = encodeURIComponent(`Hi ${r.name}, reminder regarding your ${r.reminderType} of estimated ₹${inr(monthlyInterest(r))} monthly interest (Principal: ₹${inr(r.principal)}) due on ${r.dueDate}.`);
    return `<div class="card ${statusClass}">
      <div class="row"><strong>${escapeHTML(r.name)}</strong>${badge}</div>
      <div style="margin:6px 0;font-size:14px">Principal: <b>₹${inr(r.principal)}</b> | 2% Int: <b>₹${inr(monthlyInterest(r))}/mo</b></div>
      <div style="font-size:12px;color:#94a3b8">Type: ${escapeHTML(r.reminderType)} · Interest Collected: <b style="color:#6ee7b7">₹${inr(r.totalInterestCollected)}</b></div>
      ${logsHtml ? `<div class="history">${logsHtml}</div>` : ''}
      <div class="actions">
        ${!r.settled ? `<button class="btn btn-ok" data-action="interest" data-id="${safeId}">💰 Mark Int. Paid</button>` : ''}
        ${!r.settled ? `<button class="btn btn-warn" data-action="partial" data-id="${safeId}">💸 Partial Pay</button>` : ''}
        <button class="btn btn-primary" data-action="edit" data-id="${safeId}">✏️ Update / Promise</button>
        ${phone ? `<a href="tel:${phone}"><button class="btn" type="button">📞</button></a>` : ''}
        ${phone ? `<a href="https://wa.me/${phone}?text=${waMessage}" target="_blank" rel="noopener noreferrer"><button class="btn" type="button">💬</button></a>` : ''}
        <button class="btn" data-action="settle" data-id="${safeId}">${r.settled ? '↩️ Reopen' : '✅ Settle'}</button>
        <button class="btn btn-danger" data-action="delete" data-id="${safeId}">🗑️</button>
      </div>
    </div>`;
  }).join('');
}
// Delegated actions avoid embedding user-controlled values in JavaScript strings.
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const id = button.dataset.id;
  switch (button.dataset.action) {
    case 'interest': collectMonthlyInterest(id); break;
    case 'partial': openPartialModal(id); break;
    case 'edit': openForm(id); break;
    case 'settle': toggleSettled(id); break;
    case 'delete': deleteRec(id); break;
  }
});
function collectMonthlyInterest(id) {
  const r = getRecord(id);
  if (!r || r.settled) return;
  const amount = monthlyInterest(r);
  if (!confirm(`Record ₹${inr(amount)} monthly interest paid by ${r.name} and advance the due date by one month?`)) return;
  const nextDue = addMonths(r.dueDate);
  r.totalInterestCollected += amount;
  r.dueDate = nextDue;
  r.reminderType = 'Monthly Interest';
  r.logs.push(`${stamp()}: Interest ₹${inr(amount)} PAID. Next due: ${nextDue}`);
  saveDB();
}
function openPartialModal(id) {
  const r = getRecord(id);
  if (!r || r.settled) return;
  el('partialId').value = r.id;
  el('partialInfo').textContent = `Current Principal for ${r.name}: ₹${inr(r.principal)} (2% Int: ₹${inr(monthlyInterest(r))}/mo)`;
  el('partialAmt').value = '';
  el('partialNextDate').value = r.dueDate;
  el('partialModal').style.display = 'block';
}
function applyPartialPayment() {
  const r = getRecord(el('partialId').value);
  const paid = Number(el('partialAmt').value);
  const nextDate = el('partialNextDate').value;
  if (!r || !Number.isFinite(paid) || paid <= 0 || paid > r.principal) return alert('Enter a valid amount up to the current principal.');
  r.principal = Math.round((r.principal - paid) * 100) / 100;
  if (nextDate) r.dueDate = nextDate;
  if (r.principal === 0) {
    r.settled = true;
    r.logs.push(`${stamp()}: Remaining principal ₹${inr(paid)} repaid. Loan SETTLED.`);
  } else {
    r.logs.push(`${stamp()}: Partial principal paid ₹${inr(paid)}. New principal ₹${inr(r.principal)} (2% Int: ₹${inr(monthlyInterest(r))}/mo)`);
  }
  el('partialModal').style.display = 'none';
  saveDB();
}
function openForm(id = '') {
  const r = id ? getRecord(id) : null;
  if (id && !r) return alert('Borrower not found.');
  el('modalTitle').textContent = r ? 'Update / Reschedule Promise' : 'Add Borrower';
  el('editId').value = r?.id || '';
  el('name').value = r?.name || '';
  el('phone').value = r?.phone || '';
  el('principal').value = r ? r.principal : '';
  el('dueDate').value = r?.dueDate || addMonths(todayISO());
  el('reminderType').value = r?.reminderType || 'Monthly Interest';
  el('notes').value = '';
  el('formModal').style.display = 'block';
}
function closeForm() { el('formModal').style.display = 'none'; }
function saveBorrower() {
  const id = el('editId').value;
  const name = el('name').value.trim();
  const phone = el('phone').value.trim();
  const rawPrincipal = el('principal').value.trim();
  const principal = Number(rawPrincipal);
  const dueDate = el('dueDate').value;
  const reminderType = el('reminderType').value;
  const note = el('notes').value.trim();
  if (!name || !rawPrincipal || !Number.isFinite(principal) || principal <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return alert('Enter a valid name, positive principal amount, and due date.');
  }
  if (id) {
    const r = getRecord(id);
    if (!r) return alert('Borrower not found.');
    r.logs.push(`${stamp()}: ${reminderType} set for ${dueDate} (Principal ₹${inr(principal)})${note ? ' - ' + note : ''}`);
    Object.assign(r, { name, phone, principal, dueDate, reminderType });
  } else {
    records.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name, phone, principal, dueDate, reminderType, settled: false,
      totalInterestCollected: 0,
      logs: [`${stamp()}: Lent ₹${inr(principal)} at 24%/yr, due ${dueDate}${note ? ' - ' + note : ''}`]
    });
  }
  closeForm();
  saveDB();
}
function toggleSettled(id) {
  const r = getRecord(id);
  if (!r) return;
  if (!confirm(r.settled ? `Reopen ${r.name}'s loan?` : `Mark ${r.name}'s loan as settled? This does not record a principal repayment.`)) return;
  r.settled = !r.settled;
  r.logs.push(`${stamp()}: Marked ${r.settled ? 'Settled' : 'Active'}`);
  saveDB();
}
function deleteRec(id) {
  if (!getRecord(id) || !confirm('Permanently delete this borrower record and its history?')) return;
  records = records.filter(r => r.id !== String(id));
  saveDB();
}
function exportBackup() {
  const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `LendLedger_Backup_${todayISO()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importBackup(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!Array.isArray(parsed) || !parsed.every(r => r && typeof r === 'object' && r.id != null && typeof r.name === 'string' && Number.isFinite(Number(r.principal)) && Number(r.principal) >= 0)) {
        throw new Error('Backup is not a valid borrower list');
      }
      if (!confirm('Replace ALL existing borrower records with this backup?')) return;
      const previous = records;
      records = parsed.map(normalizeRecord);
      if (!saveDB()) { records = previous; return; }
      alert('Backup restored successfully!');
    } catch (error) {
      alert(`Invalid backup file: ${error.message}`);
    } finally { event.target.value = ''; }
  };
  reader.onerror = () => alert('Could not read backup file.');
  reader.readAsText(file);
}
// Script is loaded at the end of <body> in index.html.
initPinScreen();
render();
