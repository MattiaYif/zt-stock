// ===== State =====
let allStocks = [];
let availableDates = [];
let currentDate = '';
let sortField = '';
let sortDir = 'desc';

// ===== Init =====
document.addEventListener('DOMContentLoaded', async () => {
  await loadDates();
  bindEvents();
});

// ===== Date Management =====
async function loadDates() {
  try {
    const res = await fetch('/api/dates');
    const data = await res.json();
    if (data.dates && data.dates.length > 0) {
      availableDates = data.dates;
      currentDate = availableDates[0];
      renderDateSelect();
      await loadData(currentDate);
    } else {
      // No dates yet, try loading today
      const today = formatDate(new Date());
      currentDate = today;
      await loadData(today);
      // Reload dates after fetching
      const res2 = await fetch('/api/dates');
      const data2 = await res2.json();
      if (data2.dates) {
        availableDates = data2.dates;
        renderDateSelect();
      }
    }
  } catch (err) {
    console.error('Failed to load dates:', err);
    // Fallback: try today
    const today = formatDate(new Date());
    currentDate = today;
    await loadData(today);
  }
}

function renderDateSelect() {
  const select = document.getElementById('date-select');
  select.innerHTML = '';
  availableDates.forEach(d => {
    const opt = document.createElement('option');
    opt.value = d;
    opt.textContent = formatDisplayDate(d);
    if (d === currentDate) opt.selected = true;
    select.appendChild(opt);
  });
}

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDisplayDate(dateStr) {
  const [y, m, d] = dateStr.split('-');
  const date = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  return `${y}-${m}-${d} 周${weekdays[date.getDay()]}`;
}

// ===== Data Loading =====
async function loadData(date) {
  showLoading(true);
  try {
    const res = await fetch(`/api/data?date=${date}`);
    if (!res.ok) throw new Error('API error');
    const json = await res.json();
    allStocks = json.data || [];
    updateSummary(json);
    updatePlateFilter();
    renderTable();
  } catch (err) {
    console.error('Failed to load data:', err);
    allStocks = [];
    renderTable();
  } finally {
    showLoading(false);
  }
}

// ===== Summary =====
function updateSummary(json) {
  document.getElementById('total-count').textContent = json.total_count || 0;
  document.getElementById('consecutive-count').textContent = json.max_consecutive_days || 0;

  const breakCount = allStocks.filter(s => s.break_limit_up_times > 0).length;
  const total = allStocks.length;
  const breakRate = total > 0 ? ((breakCount / total) * 100).toFixed(1) + '%' : '-';
  document.getElementById('break-rate').textContent = breakRate;

  const firstBoardCount = allStocks.filter(s => s.limit_up_days === 1).length;
  document.getElementById('first-board-count').textContent = firstBoardCount;

  if (json.fetched_at) {
    const t = new Date(json.fetched_at * 1000);
    document.getElementById('update-time').textContent =
      `数据更新: ${t.getHours().toString().padStart(2,'0')}:${t.getMinutes().toString().padStart(2,'0')}`;
  }
}

// ===== Plate Filter =====
function updatePlateFilter() {
  const plates = new Set();
  allStocks.forEach(s => {
    if (s.surge_reason && s.surge_reason.related_plates) {
      s.surge_reason.related_plates.forEach(p => plates.add(p.plate_name));
    }
  });
  const select = document.getElementById('plate-filter');
  const current = select.value;
  select.innerHTML = '<option value="">全部板块</option>';
  Array.from(plates).sort().forEach(p => {
    const opt = document.createElement('option');
    opt.value = p;
    opt.textContent = p;
    select.appendChild(opt);
  });
  select.value = current;
}

// ===== Filter & Sort =====
function getFilteredStocks() {
  let stocks = [...allStocks];

  // Plate filter
  const plate = document.getElementById('plate-filter').value;
  if (plate) {
    stocks = stocks.filter(s =>
      s.surge_reason && s.surge_reason.related_plates &&
      s.surge_reason.related_plates.some(p => p.plate_name === plate)
    );
  }

  // Board filter
  const boardFilter = document.getElementById('board-filter').value;
  if (boardFilter) {
    const minDays = parseInt(boardFilter);
    if (minDays === 3) {
      stocks = stocks.filter(s => s.limit_up_days >= 3);
    } else {
      stocks = stocks.filter(s => s.limit_up_days === minDays);
    }
  }

  // Search
  const query = document.getElementById('search-input').value.trim().toLowerCase();
  if (query) {
    stocks = stocks.filter(s =>
      s.stock_chi_name.toLowerCase().includes(query) ||
      s.symbol.toLowerCase().includes(query)
    );
  }

  // Sort
  if (sortField) {
    stocks.sort((a, b) => {
      let va = a[sortField];
      let vb = b[sortField];
      if (typeof va === 'string') {
        va = va.localeCompare ? va : String(va);
        vb = vb.localeCompare ? vb : String(vb);
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      va = Number(va) || 0;
      vb = Number(vb) || 0;
      return sortDir === 'asc' ? va - vb : vb - va;
    });
  } else {
    // Default: limit_up_days desc, then first_limit_up asc
    stocks.sort((a, b) => {
      if (b.limit_up_days !== a.limit_up_days) return b.limit_up_days - a.limit_up_days;
      return a.first_limit_up - b.first_limit_up;
    });
  }

  return stocks;
}

// ===== Render Table =====
function renderTable() {
  const tbody = document.getElementById('stock-tbody');
  const stocks = getFilteredStocks();

  if (stocks.length === 0) {
    tbody.innerHTML = '';
    document.getElementById('empty').style.display = 'flex';
    document.querySelector('.table-container').style.display = 'none';
    return;
  }

  document.getElementById('empty').style.display = 'none';
  document.querySelector('.table-container').style.display = 'block';

  tbody.innerHTML = stocks.map((s, i) => `
    <tr>
      <td class="col-rank">${i + 1}</td>
      <td class="col-name"><span class="stock-name">${escHtml(s.stock_chi_name)}</span></td>
      <td class="col-code">${escHtml(s.symbol)}</td>
      <td class="col-price">${s.price.toFixed(2)}</td>
      <td class="col-change"><span class="change-positive">${(s.change_percent * 100).toFixed(2)}%</span></td>
      <td class="col-days"><span class="board-badge board-${s.limit_up_days >= 3 ? '3plus' : s.limit_up_days}">${s.limit_up_days}板</span></td>
      <td class="col-time">${formatTime(s.first_limit_up)}</td>
      <td class="col-break">${s.break_limit_up_times > 0 ? `<span class="break-count">${s.break_limit_up_times}</span>` : '0'}</td>
      <td class="col-turnover">${(s.turnover_ratio * 100).toFixed(2)}%</td>
      <td class="col-volratio">${s.volume_bias_ratio.toFixed(2)}</td>
      <td class="col-reason">${renderReason(s)}</td>
    </tr>
  `).join('');
}

function renderReason(stock) {
  if (!stock.surge_reason) return '-';
  let html = '';
  if (stock.surge_reason.stock_reason) {
    html += `<div class="reason-text">${escHtml(stock.surge_reason.stock_reason)}</div>`;
  }
  if (stock.surge_reason.related_plates && stock.surge_reason.related_plates.length > 0) {
    html += '<div>' + stock.surge_reason.related_plates.map(p =>
      `<span class="plate-tag">${escHtml(p.plate_name)}</span>`
    ).join('') + '</div>';
  }
  return html || '-';
}

function formatTime(timestamp) {
  if (!timestamp) return '-';
  const d = new Date(timestamp * 1000);
  return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}:${d.getSeconds().toString().padStart(2,'0')}`;
}

function escHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

// ===== Loading =====
function showLoading(show) {
  document.getElementById('loading').style.display = show ? 'flex' : 'none';
  if (show) {
    document.querySelector('.table-container').style.display = 'none';
    document.getElementById('empty').style.display = 'none';
  }
}

// ===== Events =====
function bindEvents() {
  document.getElementById('date-select').addEventListener('change', (e) => {
    currentDate = e.target.value;
    loadData(currentDate);
  });

  document.getElementById('prev-day').addEventListener('click', () => {
    const idx = availableDates.indexOf(currentDate);
    if (idx < availableDates.length - 1) {
      currentDate = availableDates[idx + 1];
      document.getElementById('date-select').value = currentDate;
      loadData(currentDate);
    }
  });

  document.getElementById('next-day').addEventListener('click', () => {
    const idx = availableDates.indexOf(currentDate);
    if (idx > 0) {
      currentDate = availableDates[idx - 1];
      document.getElementById('date-select').value = currentDate;
      loadData(currentDate);
    }
  });

  document.getElementById('plate-filter').addEventListener('change', renderTable);
  document.getElementById('board-filter').addEventListener('change', renderTable);
  document.getElementById('search-input').addEventListener('input', renderTable);

  // Sort
  document.querySelectorAll('th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const field = th.dataset.sort;
      if (sortField === field) {
        sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        sortField = field;
        sortDir = 'desc';
      }
      document.querySelectorAll('th.sortable').forEach(t => {
        t.classList.remove('sort-asc', 'sort-desc');
      });
      th.classList.add(sortDir === 'asc' ? 'sort-asc' : 'sort-desc');
      renderTable();
    });
  });

  // Keyboard
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.key === 'ArrowLeft') {
      document.getElementById('prev-day').click();
    } else if (e.key === 'ArrowRight') {
      document.getElementById('next-day').click();
    }
  });
}
