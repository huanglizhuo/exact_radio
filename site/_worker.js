// Pages creates a pages.dev hostname for every deployment. Send page visits to the public origin.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname.endsWith('.pages.dev')) {
      url.hostname = 'radio.clothpath.com';
      return Response.redirect(url, 301);
    }
    if (url.pathname.startsWith('/ios-radio/')) {
      const headers = { 'Cache-Control': 'private, no-store' };
      const id = url.pathname.slice('/ios-radio/'.length);
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers });
      const allowed = request.cf?.country === 'GB';
      if (id === 'availability') return Response.json({ allowed }, { headers });
      const stream = id === 'ltbr-live' ? 'live' : id === 'ltbr-no-dj' ? 'live-nodj' : null;
      if (!stream) return new Response(null, { status: 404, headers });
      if (!allowed) return new Response(null, { status: 451, headers });
      return new Response(null, {
        status: 307,
        headers: { ...headers, Location: 'https://stream.ltbr.fm/' + stream },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
