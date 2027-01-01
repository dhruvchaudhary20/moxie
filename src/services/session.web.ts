const key = "moxie.session.v1";
export async function getSession() {
  return typeof window === "undefined"
    ? null
    : window.sessionStorage.getItem(key);
}
export async function saveSession(token: string) {
  window.sessionStorage.setItem(key, token);
}
export async function clearSession() {
  window.sessionStorage.removeItem(key);
}
