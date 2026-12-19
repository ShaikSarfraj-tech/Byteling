# Why you don't get charged twice (idempotency keys)

Evergreen API-design explainer short (~52s). Voice: Kokoro `am_michael`. No music; voice + subtle non-musical SFX only.

**[0.2s] Hook**  
You tap Pay. The app freezes. You tap again. Did you just pay twice?

**[4.5s] The problem**  
Here's the problem. Your first request did reach the server. The card was charged. Only the response got lost.

**[12.3s] The naive retry**  
So the app retries, and the server sees a brand new request. Charge number two.

**[17.6s] The fix**  
The fix is an idempotency key. The app makes one random ID per payment, and sends it with every retry.

**[25.0s] First request**  
The server checks: have I seen this key? No? Run the charge, and save the response.

**[30.6s] The retry**  
Yes? Don't charge again. Just return the saved response.

**[34.6s] Real world: Stripe**  
Stripe works exactly like this. It keeps keys for at least 24 hours, and even replays saved errors.

**[42.0s] Standardisation**  
And an IETF draft is turning the Idempotency-Key header into a standard.

**[48.0s] Takeaway**  
The rule? Retries will happen. Make them safe to repeat.

## Fact check (researched 2026-12-19)
- **Stripe (API v1):** all POST requests accept an idempotency key (sending one with GET/DELETE has no effect).
  Stripe saves the status code and body of the first request made with a key, whether it succeeded or failed,
  **including 500 errors**, and returns that saved result for retries with the same key. Keys can be pruned once
  they are **at least 24 hours old**; a reused key after pruning is treated as a new request. Stripe suggests V4
  UUIDs, up to 255 characters. If the parameters differ from the original request, Stripe returns an error.
- **IETF:** `draft-ietf-httpapi-idempotency-key-header` (HTTPAPI working group, Standards Track) defines the
  `Idempotency-Key` HTTP header for making non-idempotent methods like POST and PATCH fault-tolerant. The latest
  revision found was **-08 (October 2026)**. It is still an **Internet-Draft, not an RFC**: the video says
  "is turning ... into a standard", not "is a standard".
- Background (RFC 9110): POST is not an idempotent method, which is why a blind retry can repeat its effect.

What is illustration, not data:
- The "$49.99 Coffee Shop" payment, the key `7f3a9c2e-…` and the "SEEN KEYS" store are an illustration.
  Real servers also guard against two retries arriving concurrently (Stripe returns a conflict in that case);
  the short leaves that detail out.

## Sources
- https://docs.stripe.com/api/idempotent_requests
- https://docs.stripe.com/docs/idempotency
- https://stripe.com/blog/idempotency
- https://www.ietf.org/archive/id/draft-ietf-httpapi-idempotency-key-header-08.html
- https://www.rfc-editor.org/rfc/rfc9110#name-idempotent-methods
