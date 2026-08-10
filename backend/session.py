# In-memory session store keyed by session id. State resets on server restart (acceptable per PLAN.md).
# The full chat transcript lives in the `log` field (role user/bot/agent); `messages` is the LLM
# context subset. `handoff` tracks the live-agent flow: None | pending | accepted.

import time
import uuid

_SESSIONS = {}


def new_session_id():
    # Generate a fresh unique session id for a new chat.
    return str(uuid.uuid4())


def _new_state(session_id):
    # Build the central conversation state: form, pending slot, intent queue, retries, availability,
    # plus the full chat log (seq-ordered) and the handoff status for the support console.
    return {
        "session_id": session_id,
        "messages": [],
        "log": [],
        "seq": 0,
        "form": {"order_number": None, "activity": None, "season": None},
        "pending_slot": None,
        "intent_queue": [],
        "retries": {"order_number": 0, "activity": 0, "season": 0},
        "unrecognized": 0,
        "handoff": None,
        "updated_at": time.time(),
        "ai_available": True,
    }


def get_session(session_id):
    # Return the state dict for a session, creating it on first use.
    if session_id not in _SESSIONS:
        _SESSIONS[session_id] = _new_state(session_id)
    return _SESSIONS[session_id]


def append_message(state, role, content):
    # Record one chat entry in the session log with an incrementing seq (user/bot/agent).
    seq = state["seq"]
    state["seq"] = seq + 1
    state["updated_at"] = time.time()
    state["log"].append({"seq": seq, "role": role, "content": content})
    return seq


def sessions():
    # All live sessions (used by the support console's handoff list).
    return _SESSIONS
