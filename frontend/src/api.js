// API helpers: talk to the FastAPI backend. Uses VITE_API_URL when set, else local dev backend.

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export async function newSession() {
  // Ask the backend for a fresh session id and the current AI availability.
  const res = await fetch(`${API_URL}/session/new`, { method: 'POST' })
  if (!res.ok) throw new Error(`Session request failed: ${res.status}`)
  return res.json()
}

export async function sendMessage(sessionId, message) {
  // Send one user message and return the bot's reply object.
  const res = await fetch(`${API_URL}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId, message }),
  })
  if (!res.ok) throw new Error(`Chat request failed: ${res.status}`)
  return res.json()
}

// --- Live support console ---

export async function getHandoffs() {
  // List sessions with a handoff in progress (newest first).
  const res = await fetch(`${API_URL}/handoffs`)
  if (!res.ok) throw new Error(`Handoffs request failed: ${res.status}`)
  return res.json()
}

export async function acceptHandoff(sessionId) {
  // Mark a pending handoff as accepted (agent takes over the chat).
  const res = await fetch(`${API_URL}/handoffs/${sessionId}/accept`, { method: 'POST' })
  if (!res.ok) throw new Error(`Accept handoff failed: ${res.status}`)
  return res.json()
}

export async function getMessages(sessionId) {
  // Full chat log for a session (used for live polling on both sides).
  const res = await fetch(`${API_URL}/sessions/${sessionId}/messages`)
  if (!res.ok) throw new Error(`Messages request failed: ${res.status}`)
  return res.json()
}

export async function appendMessage(sessionId, role, message) {
  // Append a message to the session log as the agent or the user.
  const res = await fetch(`${API_URL}/sessions/${sessionId}/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, message }),
  })
  if (!res.ok) throw new Error(`Append message failed: ${res.status}`)
  return res.json()
}
