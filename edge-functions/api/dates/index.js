// /api/dates — GET
// Return list of available trading dates

export async function onRequest({ request, env }) {
  try {
    const raw = await env.STOCK_KV.get('available_dates');
    const dates = raw ? JSON.parse(raw) : [];
    return new Response(JSON.stringify({ dates }), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=60',
      },
    });
  } catch (err) {
    console.error('Failed to load dates:', err);
    return new Response(JSON.stringify({ dates: [] }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
}
