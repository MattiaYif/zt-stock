// /api/data?date=2025-04-30
// Fetch limit-up stock data: cache-first, fetch on miss

const API_URL = 'https://flash-api.xuangubao.cn/api/pool/detail';

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const date = url.searchParams.get('date');

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return jsonResponse({ error: 'Invalid date format, use YYYY-MM-DD' }, 400);
  }

  const kvKey = `limit_up:${date}`;

  try {
    // Check KV cache first
    const cached = await env.STOCK_KV.get(kvKey);
    if (cached) {
      const data = JSON.parse(cached);
      return jsonResponse({
        date,
        total_count: data.total_count,
        max_consecutive_days: data.max_consecutive_days,
        fetched_at: data.fetched_at,
        data: data.stocks,
      });
    }

    // Cache miss - fetch from API
    const apiRes = await fetch(`${API_URL}?pool_name=limit_up&date=${date}`);
    if (!apiRes.ok) {
      return jsonResponse({ error: 'Upstream API error', date }, 502);
    }

    const apiData = await apiRes.json();

    if (apiData.code !== 20000 || !apiData.data || apiData.data.length === 0) {
      // No data for this date (non-trading day or future date)
      return jsonResponse({ date, total_count: 0, max_consecutive_days: 0, data: [] });
    }

    // Simplify and store
    const stocks = apiData.data.map(s => ({
      stock_chi_name: s.stock_chi_name || '',
      symbol: s.symbol || '',
      price: s.price || 0,
      prev_close_price: s.prev_close_price || 0,
      change_percent: s.change_percent || 0,
      first_limit_up: s.first_limit_up || 0,
      last_limit_up: s.last_limit_up || 0,
      limit_up_days: s.limit_up_days || 0,
      break_limit_up_times: s.break_limit_up_times || 0,
      turnover_ratio: s.turnover_ratio || 0,
      volume_bias_ratio: s.volume_bias_ratio || 0,
      surge_reason: s.surge_reason || null,
    }));

    const now = Math.floor(Date.now() / 1000);
    const maxConsecutive = Math.max(...stocks.map(s => s.limit_up_days), 0);

    const kvValue = {
      total_count: stocks.length,
      max_consecutive_days: maxConsecutive,
      fetched_at: now,
      stocks,
    };

    // Store in KV (async, don't await to speed up response)
    const storePromise = env.STOCK_KV.put(kvKey, JSON.stringify(kvValue));

    // Also update available dates list
    const updateDatesPromise = updateAvailableDates(env, date);

    // Wait for KV writes
    await Promise.all([storePromise, updateDatesPromise]);

    return jsonResponse({
      date,
      total_count: stocks.length,
      max_consecutive_days: maxConsecutive,
      fetched_at: now,
      data: stocks,
    });
  } catch (err) {
    console.error('API error:', err);
    return jsonResponse({ error: 'Internal server error' }, 500);
  }
}

async function updateAvailableDates(env, newDate) {
  try {
    const raw = await env.STOCK_KV.get('available_dates');
    let dates = raw ? JSON.parse(raw) : [];

    if (!dates.includes(newDate)) {
      dates.push(newDate);
      dates.sort().reverse(); // newest first
      await env.STOCK_KV.put('available_dates', JSON.stringify(dates));
    }
  } catch (e) {
    console.error('Failed to update available dates:', e);
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=UTF-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
