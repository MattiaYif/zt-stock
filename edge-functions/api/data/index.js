// /api/data — GET ?date=YYYY-MM-DD
// Limit-up stock data with KV cache-first strategy

const API_URL = 'https://flash-api.xuangubao.cn/api/pool/detail';

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const date = url.searchParams.get('date');

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return jsonResponse({ error: 'Invalid date, use YYYY-MM-DD' }, 400);
  }

  const kvKey = `limit_up:${date}`;

  try {
    // Cache hit
    const cached = await env.STOCK_KV.get(kvKey);
    if (cached) {
      const data = JSON.parse(cached);
      return jsonResponse({
        date,
        total_count: data.total_count,
        max_consecutive_days: data.max_consecutive_days,
        fetched_at: data.fetched_at,
        from_cache: true,
        data: data.stocks,
      });
    }

    // Cache miss — fetch from upstream
    const apiRes = await fetch(`${API_URL}?pool_name=limit_up&date=${date}`);
    if (!apiRes.ok) {
      return jsonResponse({ error: 'Upstream API error' }, 502);
    }

    const apiData = await apiRes.json();
    if (apiData.code !== 20000 || !apiData.data || apiData.data.length === 0) {
      return jsonResponse({ date, total_count: 0, max_consecutive_days: 0, data: [] });
    }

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

    // Store async, don't block response
    env.STOCK_KV.put(kvKey, JSON.stringify(kvValue)).catch(console.error);
    updateAvailableDates(env, date).catch(console.error);

    return jsonResponse({
      date,
      total_count: stocks.length,
      max_consecutive_days: maxConsecutive,
      fetched_at: now,
      from_cache: false,
      data: stocks,
    });
  } catch (err) {
    console.error('API error:', err);
    return jsonResponse({ error: 'Internal server error' }, 500);
  }
}

async function updateAvailableDates(env, newDate) {
  const raw = await env.STOCK_KV.get('available_dates');
  let dates = raw ? JSON.parse(raw) : [];
  if (!dates.includes(newDate)) {
    dates.push(newDate);
    dates.sort().reverse();
    await env.STOCK_KV.put('available_dates', JSON.stringify(dates));
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
