# Why logging out doesn't kill your JWT

Evergreen auth/security explainer short (~56s). Voice: Kokoro `am_michael`. No music; voice + subtle non-musical SFX only.

**[0.2s] Hook**  
You click log out. But a stolen token still works. Here's why.

**[4.7s] What a JWT is**  
Many apps log you in with a JWT. It holds your user ID, an expiry time, and a signature.

**[12.1s] Stateless checks**  
On each request, the server just checks the signature and the expiry. No database lookup. That's why it's fast.

**[19.7s] The catch**  
But that's also the catch. Logging out often just deletes the token from your browser.

**[25.2s] Stolen token**  
If an attacker copied it, the server still sees a valid signature, and lets them in, until it expires.

**[32.1s] Fix 1: short-lived access tokens**  
So how do real systems fix it? Keep access tokens short. Minutes, not days.

**[37.8s] Fix 2: revocable refresh tokens**  
Pair them with a refresh token the server tracks, and revoke it on logout.

**[42.5s] Fix 3: denylist**  
Need an instant kill switch? Keep a denylist of revoked tokens, and check it on every request.

**[49.1s] Takeaway**  
The rule? A JWT is a signed promise. You can't take it back. So make it expire fast.

## Fact check (researched 2026-12-19)
- **RFC 7519** defines the JSON Web Token: claims such as `sub` (subject, e.g. a user ID) and `exp` (expiration
  time), protected by a signature (JWS) in the compact `header.payload.signature` form.
- A self-contained JWT is validated by checking its signature and claims such as `exp`. Nothing in the token
  itself lets the server "un-issue" it, so unless the server keeps some state, an already-issued token stays
  usable until it expires. Clearing it from the browser on logout does not invalidate copies.
- **OWASP JWT Cheat Sheet:** recommends a short expiration time to limit token reuse, and describes a
  **denylist** (storing a digest of each revoked token until it would have expired) to emulate logout.
- **Refresh tokens** (OAuth 2.0, RFC 6749) are issued alongside short-lived access tokens. **RFC 7009** defines
  a token revocation endpoint, so a server-tracked refresh token can be revoked on logout.
- "Minutes, not days" is a common guideline (often 5–15 minutes), not a fixed rule; the video does not claim a
  specific standard value. The panel's "≤ 15 min" is an example.

What is illustration, not data:
- `user_42`, "in 7 days", the truncated token string and `token #9f2c` are made-up examples.
- "Many apps" / "often": not every app uses stateless JWT sessions; many use server-side sessions, which can
  be revoked directly.

## Sources
- https://www.rfc-editor.org/rfc/rfc7519
- https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html
- https://www.rfc-editor.org/rfc/rfc6749
- https://www.rfc-editor.org/rfc/rfc7009
