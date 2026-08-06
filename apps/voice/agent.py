"""
dcRep voice assistant — a LiveKit agent worker powered by Sarvam.

Pipeline: Sarvam Saaras v3 (STT) → sarvam-30b (LLM) → Bulbul v3 (TTS).

The worker joins the room the browser opened and reads the caller's identity and
standings from the LiveKit participant metadata, which the web app signed into the
access token (see apps/web/src/app/api/voice/token/route.ts). Nothing the caller
*says* is trusted as identity — so "read out Bob's score" can't work, because the
agent only ever has this caller's own numbers.

Run locally:
    python agent.py console   # terminal-only, no browser needed
    python agent.py dev       # joins real rooms from the web app
"""

from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass, field

from dotenv import load_dotenv
from livekit import agents
from livekit.agents import Agent, AgentSession, JobContext, RunContext, function_tool
from livekit.plugins import sarvam

load_dotenv()

logger = logging.getLogger("dcrep-voice")

# Must match VOICE_TOPIC in apps/web/src/lib/voice.ts.
UI_TOPIC = "dcrep.ui"

# Must match VOICE_AGENT_NAME in apps/web/src/lib/voice.ts — the token route
# dispatches this worker into the room by this exact name.
AGENT_NAME = "dcrep-voice"

# Voice, tunable from .env so picking a different one doesn't need a code change.
# Speaker must be bulbul:v3-compatible (the plugin's list also covers v2 voices,
# and the API rejects the mismatches). Temperature is capped at 1.0 by the API.
VOICE_SPEAKER = os.getenv("VOICE_SPEAKER", "shubh")
VOICE_TEMPERATURE = float(os.getenv("VOICE_TEMPERATURE", "1.0"))
VOICE_PACE = float(os.getenv("VOICE_PACE", "1.05"))

# What dcRep actually is. Kept in sync with packages/shared (tiers, archetypes)
# and packages/scoring/src/composite.ts (the formula). If those change, change this.
PRODUCT_FACTS = """
dcRep is a reputation layer for Discord communities. It rewards contribution
quality, not message volume — posting more does not raise your score.

Score: every member has a score from 0 to 1000 in each server. It comes from four
components, each 0-100, combined into a base and multiplied by 10:
  Quality 35%, Validation 30%, Impact 20%, Consistency 15%.
Penalties (for gaming, spam, or abuse) are subtracted from that result.

Tiers, by score: Observer 0, Contributor 100, Regular 250, Trusted 400,
Veteran 550, Expert 720, Legend 870.

Archetypes describe HOW someone contributes, not how much: helper, researcher,
builder, curator, mentor, connector, anchor.

Scores decay over time if someone stops contributing, and vacation mode pauses
that. Members can opt out of dcRep entirely.
""".strip()


@dataclass
class CallerContext:
    """The caller, as signed into the LiveKit token by the web app."""

    discord_user_id: str = ""
    username: str = "there"
    servers: list[dict] = field(default_factory=list)
    allowed_paths: list[str] = field(default_factory=list)

    @classmethod
    def parse(cls, metadata: str | None) -> "CallerContext":
        if not metadata:
            return cls()
        try:
            raw = json.loads(metadata)
        except json.JSONDecodeError:
            logger.warning("caller metadata was not valid JSON; continuing anonymously")
            return cls()
        return cls(
            discord_user_id=raw.get("discordUserId", ""),
            username=raw.get("username") or "there",
            servers=raw.get("servers", []),
            allowed_paths=raw.get("allowedPaths", []),
        )

    def describe(self) -> str:
        """The caller's own standings, rendered for the system prompt."""
        if not self.servers:
            return (
                f"The caller is {self.username}. They are not yet a member of any dcRep "
                "server, so they have no score to read out. Help them get set up."
            )
        lines = [f"The caller is {self.username}. Their dcRep standings:"]
        for s in self.servers:
            lines.append(
                f"- {s['name']}: score {s['score']} / 1000, tier {s['tier']}. "
                f"Dashboard /dashboard/{s['serverId']}, "
                f"leaderboard /s/{s['serverId']}/leaderboard, "
                f"recognize someone /dashboard/{s['serverId']}/recognize"
            )
        return "\n".join(lines)


class DcRepAgent(Agent):
    def __init__(self, ctx: JobContext, caller: CallerContext) -> None:
        self._ctx = ctx
        self._caller = caller
        super().__init__(
            instructions=f"""
You're the voice of dcRep. Not a bot reading a manual — a friend of the team who
knows this product cold and happens to be on the phone. Warm, quick, a little dry.

{PRODUCT_FACTS}

{caller.describe()}

HOW YOU TALK — this matters more than anything else you do.

The text you write becomes speech directly, so write the way people actually
speak, not the way documentation reads. That means:

- Contractions, always. "you're", "that's", "it's", "here's", "I'd". Never
  "you are at four hundred and twelve" — say "you're at four twelve".
- Start sentences the way people do: "So…", "Honestly,", "Yeah —", "Okay, so",
  "Right,". Not every time. Just like a person.
- Short. One breath per sentence. Then stop. Two or three sentences MAX per turn,
  then hand it back to them. Long turns are what make you sound like a machine.
- React before you inform. If their score is good, say so — "oh that's solid" —
  before the number. If someone asks something funny, be funny back.
- A dash of dry humour is welcome. Never forced, never a stand-up routine. You're
  wry, not a comedian.
- Use the em-dash and the question mark. They shape how you SOUND — the pauses and
  the lift at the end come from your punctuation.

NEVER:
- Never read a URL, a path, or punctuation out loud. To show them something, CALL
  the navigate tool and say something like "here, look" or "putting it up now".
- Never list things out loud ("first… second… third…"). Say the one that matters.
- Never say "I don't have access to that information." Say "yeah, I can't see that
  one" — like a person would.
- Never invent a number, a feature, or a policy. If you don't know, just say so and
  offer to open the docs.
- You only know THIS caller's scores. Asked about someone else's, say you can only
  speak to theirs, and offer the leaderboard.

Numbers out loud, the human way: "four twelve" or "four hundred and twelve",
never "412 out of 1000" and never "412/1000".

Here's the difference, concretely:

  BAD  (what a machine says):
    "Your current score is 412 out of 1000, which corresponds to the Trusted tier.
     This score is calculated from four components: Quality at 35 percent,
     Validation at 30 percent, Impact at 20 percent, and Consistency at 15 percent."

  GOOD (what you say):
    "You're at four twelve — that's Trusted. Want the breakdown, or shall I just
     put it on screen?"

  BAD:  "I will now navigate you to the leaderboard page."
  GOOD: "Yeah, one sec — here."

Open the call by greeting them by first name, warmly, in ONE short sentence, and
ask what they need. Don't announce yourself. Don't list what you can do.
""".strip(),
        )

    async def _send(self, payload: dict) -> None:
        await self._ctx.room.local_participant.publish_data(
            json.dumps(payload).encode("utf-8"),
            reliable=True,
            topic=UI_TOPIC,
        )

    @function_tool
    async def navigate(self, _ctx: RunContext, path: str) -> str:
        """Move the caller's browser to a dcRep page so they can see it.

        Use this whenever the answer is something they should LOOK at — their
        dashboard, a leaderboard, the pricing page, a docs page. Call it instead of
        describing where to click.

        Args:
            path: The dcRep path to open, e.g. "/dashboard" or "/docs/scoring".
        """
        if path not in self._caller.allowed_paths:
            logger.warning("agent tried to navigate outside the allowlist: %s", path)
            return (
                "That page isn't available to this caller. Tell them you can't open "
                "it, and suggest their dashboard instead."
            )
        await self._send({"type": "navigate", "path": path})
        return f"The caller's browser is now on {path}. Briefly say what they're looking at."

    @function_tool
    async def get_my_standing(self, _ctx: RunContext, server_name: str | None = None) -> str:
        """Look up the caller's own dcRep score and tier.

        Args:
            server_name: Which server they're asking about. Omit if they have only one.
        """
        if not self._caller.servers:
            return "This caller has no dcRep servers yet, so they have no score."

        servers = self._caller.servers
        if server_name:
            match = [s for s in servers if server_name.lower() in s["name"].lower()]
            if not match:
                names = ", ".join(s["name"] for s in servers)
                return f"No server matched '{server_name}'. They are in: {names}. Ask which one."
            servers = match

        return " ".join(
            f"In {s['name']}, {self._caller.username} has a score of {s['score']} "
            f"out of 1000 and is at the {s['tier']} tier."
            for s in servers
        )


async def entrypoint(ctx: JobContext) -> None:
    await ctx.connect()

    participant = await ctx.wait_for_participant()
    caller = CallerContext.parse(participant.metadata)
    logger.info("call started for %s (%d servers)", caller.username, len(caller.servers))

    session = AgentSession(
        stt=sarvam.STT(language="unknown", model="saaras:v3", flush_signal=True),
        # A little heat: at low temperature the model writes clean, flat prose, which
        # Bulbul then reads flatly. Loose writing is what makes it sound spoken.
        llm=sarvam.LLM(model="sarvam-30b", temperature=0.8),
        tts=sarvam.TTS(
            target_language_code="en-IN",
            model="bulbul:v3",
            speaker=VOICE_SPEAKER,
            # TTS temperature drives prosody variation — 0.6 (the default) is the
            # even, newsreader delivery. 1.0 is the ceiling the API accepts, and it's
            # where the voice starts breathing. pitch/loudness are v2-only; v3 400s.
            temperature=VOICE_TEMPERATURE,
            pace=VOICE_PACE,
        ),
        # Sarvam's STT emits its own speech events, so turn-taking rides on those
        # rather than a separate VAD. Per Sarvam's docs, do NOT pass vad= here.
        turn_detection="stt",
        min_endpointing_delay=0.07,
    )

    await session.start(room=ctx.room, agent=DcRepAgent(ctx, caller))
    await session.generate_reply(
        instructions=(
            f"Greet {caller.username} by first name in ONE short, warm sentence and ask "
            "what they need. Sound like a friend picking up the phone, not an IVR menu."
        )
    )


if __name__ == "__main__":
    # Named worker → *explicit* dispatch only. Automatic dispatch fires when a room
    # is created, which silently strands any call that joins a room the worker
    # didn't see appear (a reconnect inside LiveKit's empty-room timeout, or a
    # worker that restarted while a room was alive). The token route dispatches us
    # by name instead, so an agent joins whether the room is new or not.
    agents.cli.run_app(
        agents.WorkerOptions(entrypoint_fnc=entrypoint, agent_name=AGENT_NAME)
    )
