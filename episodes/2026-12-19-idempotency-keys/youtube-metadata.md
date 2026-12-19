# YouTube upload metadata — Idempotency keys explainer

**File:** `episodes/2026-12-19-idempotency-keys/video.mp4` (Shorts, 52s, 9:16)  
**Thumbnail:** `thumbnail.png` (1080×1920)

## Title (58 chars)
Why You Don't Get Charged Twice (Idempotency Keys) #shorts

## Description
You tap Pay, the app freezes, you tap again. Why doesn't your card get charged twice? One HTTP header: the Idempotency-Key.

In 52 seconds:
• The real problem: the charge worked, only the response got lost
• Why a blind retry of a POST request charges you again
• How an idempotency key works: one random ID per payment, sent with every retry
• Server side: seen this key? Replay the saved response instead of charging again
• How Stripe does it (keys kept at least 24 hours, even errors are replayed)
• The IETF draft that is standardising the Idempotency-Key header

The payment and key in the animation are an illustration. Sources are in the episode notes.

Follow for daily software engineering, explained visually.

#idempotency #api #systemdesign #backend #softwareengineering #webdevelopment #stripe #http #restapi #programming #coding #shorts

## Tags
idempotency, idempotency key, idempotent api, idempotency-key header, what is idempotency, charged twice, double charge, payment retries, retry safety, api design, rest api, http post, stripe api, stripe idempotency, ietf idempotency key, system design, system design interview, backend development, distributed systems, software engineering, web development, programming, coding, tech shorts, bytelink

## Settings
- Category: Science & Technology (28)
- Language: English · Made for kids: No · Altered/synthetic content: Yes (AI voice)
- Captions: upload `captions.srt`
- Pinned comment: "Have you ever been double-charged by an app? Which one?"
