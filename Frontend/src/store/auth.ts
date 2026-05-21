// Auth state tracked in memory only. The actual token lives in an httpOnly
// cookie managed by the browser — never accessible to JavaScript.
// State is initialised to false; ProtectedRoute validates via /me on mount.
let _authenticated = false

export const tokenStore = {
  isAuthenticated(): boolean {
    return _authenticated
  },
  setAuthenticated(value: boolean): void {
    _authenticated = value
  },
  clear(): void {
    _authenticated = false
  },
}
