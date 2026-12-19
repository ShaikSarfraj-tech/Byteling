"""Narration script. {spoken|display} lets the TTS pronounce a term one way
while captions show it another. *word* marks a highlighted technical keyword."""
TITLE = "Why logging out doesn't kill your JWT"
VOICE = "am_michael"
SPEED = 1.04
SENTENCES = [
    ("You click *log* *out.* But a *stolen* *token* still works. Here's why.", 0.4),
    ("Many apps log you in with a {J.W.T.|*JWT.*} It holds your user *ID,* an *expiry* time, and a *signature.*", 0.38),
    ("On each request, the server just checks the *signature* and the *expiry.* No *database* lookup. That's why it's *fast.*", 0.38),
    ("But that's also the catch. Logging out often just *deletes* the token from *your* browser.", 0.38),
    ("If an attacker *copied* it, the server still sees a *valid* signature, and lets them *in,* until it *expires.*", 0.4),
    ("So how do real systems fix it? Keep access tokens *short.* *Minutes,* not *days.*", 0.36),
    ("Pair them with a *refresh* *token* the server tracks, and *revoke* it on logout.", 0.38),
    ("Need an instant kill switch? Keep a *denylist* of revoked tokens, and check it on every request.", 0.4),
    ("The rule? A {J.W.T.|*JWT*} is a signed *promise.* You can't take it *back.* So make it *expire* *fast.*", 0.0),
]
