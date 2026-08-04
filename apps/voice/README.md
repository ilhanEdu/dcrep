# dcRep voice assistant

A live voice agent that answers questions about dcRep and drives the user's browser
to the page they're asking about. Sarvam Saaras v3 (STT) → sarvam-30b (LLM) →
Bulbul v3 (TTS), running as a LiveKit agent worker.

## How the pieces fit

```
browser (apps/web)                  this worker
  VoiceDock ──► POST /api/voice/token
                  │ mints a LiveKit token carrying the caller's
                  │ identity + standings + allowed paths as metadata
                  ▼
              LiveKit room ◄───────► agent.py
                  ▲                    reads that metadata (never trusts
                  │                    what the caller *says* they are)
                  └── data channel ◄── navigate("/docs/scoring")
                      router.push()
```

The token is the trust boundary. The agent only ever knows the signed-in caller's
own scores, so "read me Bob's rep" cannot work, and `navigate` is checked against a
server-built allowlist on both ends — a prompt-injected agent still can't send
someone to another server's dashboard or off-site.

## Run it locally

Three processes. From the repo root:

```bash
# 1. LiveKit room server (dev keys: devkey / secret)
livekit-server --dev

# 2. the web app  — needs NEXT_PUBLIC_LIVEKIT_URL, LIVEKIT_API_KEY,
#                   LIVEKIT_API_SECRET in apps/web/.env.local
npm run dev --workspace @dcrep/web

# 3. this worker
cd apps/voice
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env      # then fill in SARVAM_API_KEY
.venv/bin/python agent.py dev
```

Sign in at http://localhost:3000, then hit **Talk to dcRep** in the bottom-right.

To iterate on the prompt without a browser or a mic in the loop:

```bash
.venv/bin/python agent.py console
```

Note that `console` mode has no room, so no caller metadata — the agent will treat
you as a user with no servers. Use it for tone and phrasing, not for testing the
score readout or navigation.

## Keeping it honest

`PRODUCT_FACTS` in `agent.py` is a hand-maintained copy of the scoring model. It
mirrors `packages/shared/src/constants.ts` (tiers) and
`packages/scoring/src/composite.ts` (the Q35/V30/I20/C15 formula). **If those
change, change this** — otherwise the agent will confidently state an old formula.

## Deploying

The worker is a long-lived process, so it can't run on Vercel next to the web app.
It's a second Fly app alongside `dcrep-bot`; the web app only needs the LiveKit URL
and API key/secret to mint tokens.
