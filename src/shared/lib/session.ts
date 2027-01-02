/** Sign-in happens at the backend with Google or Microsoft. These are the pages around it. */
export const LOGIN_PATH = "/login";
/** Normal links, never fetch: the backend answers with a redirect to Google or Microsoft. */
export const GOOGLE_LOGIN_URL = "/accounts/google/login/";
export const MICROSOFT_LOGIN_URL = "/accounts/microsoft/login/";
export const LOGOUT_URL = "/accounts/logout/";

const RETURN_KEY = "pravi-return-to";

/** Pages that anyone can open without an account. */
export const isPublicPath = (path: string) => ["/careers", "/welcome"].some((page) => path === page || path.startsWith(`${page}/`));

// storage throws when the browser blocks it
function attempt<T>(action: () => T): T | null {
  try {
    return action();
  } catch {
    return null;
  }
}

/** Remembers the page someone wanted, to open it after they sign in. */
export const rememberPage = (path: string) => attempt(() => sessionStorage.setItem(RETURN_KEY, path));
export function takeRememberedPage() {
  const path = attempt(() => sessionStorage.getItem(RETURN_KEY));
  attempt(() => sessionStorage.removeItem(RETURN_KEY));
  return path;
}
