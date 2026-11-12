// Project script "session-guard.js" (SCADA_SYSTEM). Run on LOAD of a widget of the master layout "Layout - Main",
// so it runs on every page except Login. The plant API (192.168.8.56) has no refresh token: when its session ends,
// every REST call answers HTTP 401. Every 30 s (and when the page opens) this checks the session with auth_me:
//  - no token in sandcore_token -> Login;
//  - auth_me answers HTTP 401 -> clears sandcore_token (shared by the whole project) and goes to Login;
//  - any other failure (network, server down) keeps the page: it is not a sign that the session ended.
const LOGIN_SCREEN = '62ff5a3d-6526-4654-81cb-d473af8cd675'; // Login
const TOKEN = 'sandcore_token';
const CHECK_MS = 30000;

const isUnauthorized = error => /\bHTTP 401\b/.test(String(error && error.message ? error.message : error));

export async function guardSession(ctx) {
  let stop = () => undefined;
  let leaving = false;

  async function toLogin(clearToken) {
    if (leaving) return;
    leaving = true;
    stop();
    if (clearToken) await ctx.setVar(TOKEN, null);
    ctx.navigate(LOGIN_SCREEN);
  }

  async function check() {
    if (leaving) return;
    if (!(await ctx.getVar(TOKEN))) {
      await toLogin(false);
      return;
    }
    try {
      await ctx.api('auth_me');
    } catch (error) {
      if (isUnauthorized(error)) await toLogin(true);
      else ctx.log('auth_me failed, page kept: ' + (error && error.message ? error.message : error));
    }
  }

  await check();
  if (!leaving) stop = ctx.every(CHECK_MS, check);
}
