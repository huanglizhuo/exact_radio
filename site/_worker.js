// Pages creates a pages.dev hostname for every deployment. Send page visits to the public origin.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname.endsWith('.pages.dev')) {
      url.hostname = 'radio.clothpath.com';
      return Response.redirect(url, 301);
    }
    return env.ASSETS.fetch(request);
  },
};
