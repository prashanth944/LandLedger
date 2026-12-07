const DB_KEY = 'lendledger_pro_v1';

const PIN_KEY = 'lendledger_pin_v1';

let records = JSON.parse(localStorage.getItem(DB_KEY) || '[]');

let savedPin = localStorage.getItem(PIN_KEY);

let pinBuffer = '';

let isSettingPin = !savedPin;

let currentFilter = 'all';

// 4-Digit PIN Lock Logic

function initPinScreen() {

  pinBuffer = '';

  updatePinDots();

  if (!savedPin) {

    isSettingPin = true;

    document.getElementById('pinTitle').innerText = 'Create 4-Digit PIN';

    document.getElementById('pinSub').innerText = 'Set a PIN to protect your ledger';

  } else {

    isSettingPin = false;

    document.getElementById('pinTitle').innerText = 'Enter 4-Digit PIN';

    document.getElementById('pinSub').innerText = 'Unlock LendLedger';

  }

  document.getElementById('pinScreen').style.display = 'flex';

}

function pressPin(num) {

  if (pinBuffer.length >= 4) return;

  pinBuffer += num;

  updatePinDots();

  if (pinBuffer.length === 4) {

    setTimeout(() => {

      if (isSettingPin) {

        localStorage.setItem(PIN_KEY, pinBuffer);

        savedPin = pinBuffer;

        isSettingPin = false;

        document.getElementById('pinScreen').style.display = 'none';

        alert('PIN saved! Tap 🔒 anytime to lock your screen.');

      } else if (pinBuffer === savedPin) {

        document.getElementById('pinScreen').style.display = 'none';

      } else {

        alert('Incorrect PIN');

        pinBuffer = '';

        updatePinDots();

      }

    }, 120);

  }

}

function clearPin() {

  pinBuffer = pinBuffer.slice(0, -1);

  updatePinDots();

}

function updatePinDots() {

  document.querySelectorAll('.pin-dot').forEach((d, i) => {

    d.classList.toggle('filled', i < pinBuffer.length);

  });

}

function lockApp() {

  initPinScreen();

}

function resetPinPrompt() {

  if (confirm('Reset your 4-digit PIN? (All borrower records remain safe)')) {

    localStorage.removeItem(PIN_KEY);

    savedPin = null;

    initPinScreen();

  }

}

// Save to Device Database

function saveDB() {

  localStorage.setItem(DB_KEY, JSON.stringify(records));

  render();

}

function setFilter(f, btn) {

  currentFilter = f;

  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));

  btn.classList.add('active');

  render();

}

function daysUntil(dateStr) {

  const today = new Date();

  today.setHours(0, 0, 0, 0);

  const target = new Date(dateStr + 'T00:00:00');

  return Math.round((target - today) / 86400000);

}

// In-App Notification Center

function updateInAppNotifications() {

  const alerts = records

    .filter(r => !r.settled && daysUntil(r.dueDate) <= 5)

    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

  const badge = document.getElementById('notifCount');

  if (alerts.length > 0) {

    badge.style.display = 'inline-block';

    badge.innerText = alerts.length;

  } else {

    badge.style.display = 'none';

  }

  const notifList = document.getElementById('notifList');

  if (!alerts.length) {

    notifList.innerHTML = '<p style="color:var(--muted);font-size:13px;">No overdue or upcoming dues within the next 5 days.</p>';

    return;

  }

  notifList.innerHTML = alerts.map(r => {

    const diff = daysUntil(r.dueDate);

    const monthlyInt = (Number(r.principal) * 0.02).toLocaleString('en-IN');

    const label = diff < 0

      ? `Overdue by ${Math.abs(diff)} day(s)`

      : (diff === 0 ? 'Due TODAY' : `Due in ${diff} day(s)`);

    return `
<div class="notif-item ${diff < 0 ? 'over' : ''}">
<strong>${r.name}</strong> — <span style="color:${diff < 0 ? '#fca5a5' : '#fcd34d'}">${label}</span><br/>
<small style="color:var(--muted)">${r.reminderType}: ₹${monthlyInt} (Principal: ₹${Number(r.principal).toLocaleString('en-IN')}) • ${r.dueDate}</small>
</div>`;

  }).join('');

}

function openNotifs() {

  updateInAppNotifications();

  document.getElementById('notifModal').style.display = 'block';

}

// Main UI Render

function render() {

  updateInAppNotifications();

  const list = document.getElementById('list');

  const query = document.getElementById('searchInput').value.trim().toLowerCase();

  list.innerHTML = '';

  let activeP = 0, activeI = 0;

  records.forEach(r => {

    if (!r.settled) {

      activeP += Number(r.principal);

      activeI += Number(r.principal) * 0.02;

    }

  });

  document.getElementById('totPrincipal').innerText = '₹' + activeP.toLocaleString('en-IN');

  document.getElementById('totInterest').innerText = '₹' + activeI.toLocaleString('en-IN');

  const filtered = records.filter(r => {

    if (query && !r.name.toLowerCase().includes(query) && !(r.phone || '').includes(query)) return false;

    const diff = daysUntil(r.dueDate);

    if (currentFilter === 'settled') return r.settled;

    if (r.settled) return false;

    if (currentFilter === 'due') return diff <= 5;

    if (currentFilter === 'promised') return r.reminderType !== 'Monthly Interest';

    return true;

  }).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

  if (!filtered.length) {

    list.innerHTML = '<p style="color:#94a3b8;text-align:center;margin-top:40px;">No records found. Tap + to add a borrower.</p>';

    return;

  }

  filtered.forEach(r => {

    const diff = daysUntil(r.dueDate);

    const monthlyInt = (Number(r.principal) * 0.02).toLocaleString('en-IN');

    let statusClass = '';

    let badge = `<span class="badge b-ok">In ${diff}d (${r.dueDate})</span>`;

    if (r.settled) {

      statusClass = 'settled';

      badge = `<span class="badge b-ok">Settled</span>`;

    } else if (diff < 0) {

      statusClass = 'overdue';

      badge = `<span class="badge b-over">Overdue ${Math.abs(diff)}d (${r.dueDate})</span>`;

    } else if (diff <= 5) {

      statusClass = 'soon';

      badge = `<span class="badge b-soon">${diff === 0 ? 'DUE TODAY' : 'Due in ' + diff + 'd'} (${r.dueDate})</span>`;

    }

    const logsHtml = (r.logs || []).slice().reverse().map(l => `<div>• ${l}</div>`).join('');

    const waMsg = encodeURIComponent(`Hi ${r.name}, reminder regarding your ${r.reminderType} of ₹${monthlyInt} (Principal: ₹${Number(r.principal).toLocaleString('en-IN')}) due on ${r.dueDate}.`);

    list.innerHTML += `
<div class="card ${statusClass}">
<div class="row">
<strong>${r.name}</strong>

          ${badge}
</div>
<div style="margin:6px 0;font-size:14px;">

          Principal: <b>₹${Number(r.principal).toLocaleString('en-IN')}</b> | 2% Int: <b>₹${monthlyInt}/mo</b>
</div>
<div style="font-size:12px;color:#94a3b8;">

          Type: ${r.reminderType} • Interest Collected: <b style="color:#6ee7b7">₹${(r.totalInterestCollected || 0).toLocaleString('en-IN')}</b>
</div>

        ${logsHtml ? `<div class="history">${logsHtml}</div>` : ''}
<div class="actions">

          ${!r.settled ? `<button class="btn btn-ok" onclick="collectMonthlyInterest('${r.id}')">💰 Mark Int. Paid</button>` : ''}

          ${!r.settled ? `<button class="btn btn-warn" onclick="openPartialModal('${r.id}')">💸 Partial Pay</button>` : ''}
<button class="btn btn-primary" onclick="openForm('${r.id}')">✏️ Update / Promise</button>

          ${r.phone ? `<a href="tel:${r.phone}"><button class="btn">📞</button></a>` : ''}

          ${r.phone ? `<a href="https://wa.me{r.phone}?text=${waMsg}" target="_blank"><button class="btn">💬</button></a>` : ''}
<button class="btn" onclick="toggleSettled('${r.id}')">${r.settled ? '↩️ Reopen' : '✅ Settle'}</button>
<button class="btn btn-danger" onclick="deleteRec('${r.id}')">🗑️</button>
</div>
</div>`;

  });

}

// Record Monthly Interest Paid & Advance Due Date by 1 Month

function collectMonthlyInterest(id) {

  const r = records.find(x => x.id === id);

  const intAmt = Number(r.principal) * 0.02;

  if (!confirm(`Record ₹${intAmt.toLocaleString('en-IN')} monthly interest paid by ${r.name} and advance due date by 1 month?`)) return;

  const d = new Date(r.dueDate + 'T00:00:00');

  d.setMonth(d.getMonth() + 1);

  const nextDue = d.toISOString().split('T')[0];

  r.totalInterestCollected = (r.totalInterestCollected || 0) + intAmt;

  r.dueDate = nextDue;

  r.reminderType = 'Monthly Interest';

  r.logs.push(`${new Date().toLocaleDateString('en-IN')}: Interest ₹${intAmt.toLocaleString('en-IN')} PAID. Next due: ${nextDue}`);

  saveDB();

}

// Partial Principal Repayment

function openPartialModal(id) {

  const r = records.find(x => x.id === id);

  document.getElementById('partialId').value = r.id;

  document.getElementById('partialInfo').innerText = `Current Principal for ${r.name}: ₹${Number(r.principal).toLocaleString('en-IN')} (Current 2% Int: ₹${(r.principal * 0.02).toLocaleString('en-IN')}/mo)`;

  document.getElementById('partialAmt').value = '';

  document.getElementById('partialNextDate').value = r.dueDate;

  document.getElementById('partialModal').style.display = 'block';

}

function applyPartialPayment() {

  const id = document.getElementById('partialId').value;

  const paid = Number(document.getElementById('partialAmt').value);

  const nextDate = document.getElementById('partialNextDate').value;

  const r = records.find(x => x.id === id);

  if (!paid || paid <= 0 || paid > r.principal) {

    return alert('Enter a valid amount up to the current principal.');

  }

  const newPrincipal = Number(r.principal) - paid;

  const newInt = newPrincipal * 0.02;

  const stamp = new Date().toLocaleDateString('en-IN');

  r.principal = newPrincipal;

  if (nextDate) r.dueDate = nextDate;

  if (newPrincipal === 0) {

    r.settled = true;

    r.logs.push(`${stamp}: Paid remaining ₹${paid.toLocaleString('en-IN')} principal. Loan SETTLED.`);

  } else {

    r.logs.push(`${stamp}: Partial principal paid ₹${paid.toLocaleString('en-IN')}. New Principal: ₹${newPrincipal.toLocaleString('en-IN')} (New 2% Int: ₹${newInt.toLocaleString('en-IN')}/mo)`);

  }

  document.getElementById('partialModal').style.display = 'none';

  saveDB();
 