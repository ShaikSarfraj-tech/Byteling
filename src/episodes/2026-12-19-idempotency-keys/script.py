"""Narration script. {spoken|display} lets the TTS pronounce a term one way
while captions show it another. *word* marks a highlighted technical keyword."""
TITLE = "Why you don't get charged twice (idempotency keys)"
VOICE = "am_michael"
SPEED = 1.04
SENTENCES = [
    ("You tap *Pay.* The app *freezes.* You tap again. Did you just pay *twice?*", 0.4),
    ("Here's the problem. Your first request *did* reach the server. The card was *charged.* Only the *response* got *lost.*", 0.38),
    ("So the app *retries,* and the server sees a brand new *request.* Charge number *two.*", 0.4),
    ("The fix is an *idempotency* *key.* The app makes one random *ID* per payment, and sends it with every *retry.*", 0.38),
    ("The server checks: have I seen this key? *No?* Run the charge, and *save* the response.", 0.32),
    ("*Yes?* Don't charge again. Just return the *saved* response.", 0.4),
    ("*Stripe* works exactly like this. It keeps keys for at least {twenty-four|*24*} hours, and even replays saved *errors.*", 0.38),
    ("And an {I.E.T.F.|*IETF*} draft is turning the {idempotency|*Idempotency-Key*} {key|} header into a *standard.*", 0.4),
    ("The rule? *Retries* will happen. Make them *safe* to *repeat.*", 0.0),
]
