/** The browser talks to one origin only, so the session cookie can stay SameSite=Strict and no CORS is needed. */
export default {
  rewrites: async () => [{ source: '/api/:path*', destination: 'http://127.0.0.1:4000/:path*' }],
  devIndicators: false,
};
