# FastAPI app: CORS, session creation, and the single /chat endpoint that drives the agent pipeline.

import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from agent import run_pipeline
from session import append_message, get_session, new_session_id, sessions

load_dotenv()

app = FastAPI(title="North Star Support Bot API")


class ChatRequest(BaseModel):
    # Body shape expected by POST /chat.
    session_id: str
    message: str


class SessionMessageRequest(BaseModel):
    # Body shape expected by POST /sessions/{id}/message (role: agent or user).
    role: str
    message: str


# Allow the frontend origin(s) configured via ALLOWED_ORIGIN (comma-separated). Defaults to local Vite dev server.
origins = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGIN", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _ai_available(session):
    # Report whether the LLM is reachable for this session (lazy: set from real call outcomes).
    return session.get("ai_available", bool(os.getenv("GROQ_API_KEY")))


@app.get("/")
def root():
    # Simple health check for deployment platforms.
    return {"status": "ok"}


@app.post("/session/new")
def create_session():
    # Create a fresh in-memory session and return its id plus current AI availability.
    session_id = new_session_id()
    session = get_session(session_id)
    session["ai_available"] = bool(os.getenv("GROQ_API_KEY"))
    return {"session_id": session_id, "ai_available": session["ai_available"]}


@app.post("/chat")
def chat(req: ChatRequest):
    # Run the agent pipeline for one user message and return every bot bubble plus UI hints.
    # Each resolved intent emits its own bubble (replies array); the top-level reply/quick_replies
    # mirror the first bubble for backward compatibility. Every message is recorded in the session
    # log with a seq; `last_seq` lets the frontend pick up later agent messages via polling.
    session = get_session(req.session_id)
    try:
        if session.get("handoff") == "accepted":
            # Handed off to a live agent: just record the user message. The agent replies through
            # the support console and the customer sees them via polling.
            append_message(session, "user", req.message)
            return {
                "reply": "You're with a support agent now.",
                "quick_replies": [],
                "replies": [],
                "pending_slot": None,
                "ai_available": _ai_available(session),
                "handoff": session.get("handoff"),
                "last_seq": session["seq"] - 1,
            }
        append_message(session, "user", req.message)
        bubbles = run_pipeline(session, req.message)
        session["messages"].append(
            {"role": "assistant", "content": "\n\n".join(reply for reply, _ in bubbles)}
        )
        replies = []
        for reply, buttons in bubbles:
            append_message(session, "bot", reply)
            replies.append({"reply": reply, "quick_replies": buttons})
        return {
            "reply": replies[0]["reply"],
            "quick_replies": replies[0]["quick_replies"],
            "replies": replies,
            "pending_slot": session.get("pending_slot"),
            "ai_available": _ai_available(session),
            "handoff": session.get("handoff"),
            "last_seq": session["seq"] - 1,
        }
    except Exception as exc:
        # Safety net for unexpected errors; keep the menu available so the chat stays usable.
        fallback_reply = f"Sorry, I hit an unexpected error: {exc}. Please try again."
        append_message(session, "bot", fallback_reply)
        return {
            "reply": fallback_reply,
            "quick_replies": ["Track Order", "Returns", "Product Advice", "Talk to Human"],
            "replies": [
                {
                    "reply": fallback_reply,
                    "quick_replies": ["Track Order", "Returns", "Product Advice", "Talk to Human"],
                }
            ],
            "pending_slot": None,
            "ai_available": _ai_available(session),
            "handoff": session.get("handoff"),
            "last_seq": session["seq"] - 1,
        }


@app.get("/handoffs")
def list_handoffs():
    # Support console: every session with a handoff in progress, newest first.
    items = []
    for sid, s in sessions().items():
        status = s.get("handoff")
        if not status:
            continue
        preview = next(
            (m["content"] for m in reversed(s.get("log", [])) if m["role"] == "user"), ""
        )
        items.append(
            {
                "session_id": sid,
                "status": status,
                "message_count": len(s.get("log", [])),
                "preview": preview[:80],
                "updated_at": s.get("updated_at"),
            }
        )
    items.sort(key=lambda i: i["updated_at"] or 0, reverse=True)
    return {"handoffs": items}


@app.post("/handoffs/{sid}/accept")
def accept_handoff(sid: str):
    # Agent accepts the handoff; the chat is now live between both sides.
    session = get_session(sid)
    session["handoff"] = "accepted"
    return {"ok": True, "handoff": session["handoff"]}


@app.get("/sessions/{sid}/messages")
def get_messages(sid: str):
    # Full chat log for a session (used by both the console and the customer's live polling).
    session = get_session(sid)
    return {"messages": session.get("log", []), "handoff": session.get("handoff")}


@app.post("/sessions/{sid}/message")
def post_message(sid: str, req: SessionMessageRequest):
    # Append a message as the agent (marks the handoff accepted) or as the user.
    session = get_session(sid)
    role = "agent" if req.role == "agent" else "user"
    append_message(session, role, req.message)
    if role == "agent":
        session["handoff"] = "accepted"
    return {"ok": True, "seq": session["seq"] - 1}
