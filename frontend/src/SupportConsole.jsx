// SupportConsole: live agent view. Polls /handoffs for new requests and shows a notification
// card on top for each pending one; once opened, the chat is shared live with the customer —
// both sides poll the same session log, and the agent replies directly into it.
import { useEffect, useRef, useState } from 'react'
import MessageBubble from './components/MessageBubble.jsx'
import { getHandoffs, acceptHandoff, getMessages, appendMessage } from './api.js'

export default function SupportConsole() {
  const [handoffs, setHandoffs] = useState([])
  const [openId, setOpenId] = useState(null)
  const [messages, setMessages] = useState([])
  const [status, setStatus] = useState('pending')
  const [input, setInput] = useState('')
  const chatRef = useRef(null)

  // Refresh the handoff list (drives the notification cards on top).
  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const data = await getHandoffs()
        setHandoffs(data.handoffs || [])
      } catch {}
    }, 1500)
    return () => clearInterval(id)
  }, [])

  // Live-poll the open session's log so the agent sees the customer's new messages.
  useEffect(() => {
    if (!openId) return
    const id = setInterval(async () => {
      try {
        const data = await getMessages(openId)
        setMessages(data.messages || [])
        if (data.handoff) setStatus(data.handoff)
      } catch {}
    }, 1500)
    return () => clearInterval(id)
  }, [openId])

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight
  }, [messages])

  async function accept(sid) {
    try {
      await acceptHandoff(sid)
    } catch {}
    setStatus('accepted')
    setOpenId(sid)
  }

  async function send(e) {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || !openId) return
    setInput('')
    try {
      await appendMessage(openId, 'agent', trimmed)
    } catch {}
  }

  const pending = handoffs.filter((h) => h.status === 'pending')

  if (openId) {
    return (
      <div className="app console">
        <header className="app-header">
          <div className="brand">
            <h1 className="brand-title">Support Console</h1>
            <div className="brand-status">
              <span>{status === 'accepted' ? 'Active chat' : 'Waiting for the customer…'}</span>
            </div>
          </div>
          <button className="talk-human" type="button" onClick={() => setOpenId(null)}>
            All chats
          </button>
        </header>

        <main className="chat-area" ref={chatRef}>
          <div className="messages">
            {messages.length === 0 && (
              <div className="message-row bot">
                <div className="bubble bubble-bot">
                  <p>Waiting for the customer to chat…</p>
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.seq}>
                <MessageBubble message={{ role: m.role === 'agent' ? 'agent' : m.role, text: m.content }} />
              </div>
            ))}
          </div>
        </main>

        <footer className="app-footer">
          <form className="input-bar" onSubmit={send}>
            <input
              className="chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Reply as the support agent…"
              aria-label="Reply as the support agent"
            />
            <button className="send-btn" type="submit">
              Send
            </button>
          </form>
        </footer>
      </div>
    )
  }

  return (
    <div className="app console">
      <header className="app-header">
        <div className="brand">
          <h1 className="brand-title">Support Console</h1>
          <div className="brand-status">
            {pending.length > 0 ? (
              <span className="badge">{pending.length} new handoff</span>
            ) : (
              <span>No pending handoffs</span>
            )}
          </div>
        </div>
      </header>

      <main className="chat-area">
        <div className="console-list">
          {handoffs.map((h) => (
            <div key={h.session_id} className={`handoff-card ${h.status === 'pending' ? 'card-new' : ''}`}>
              <div className="card-top">
                <span className={`card-status ${h.status}`}>
                  {h.status === 'pending' ? 'NEW handoff request' : 'Active chat'}
                </span>
                <span className="card-meta">{h.message_count} msgs</span>
              </div>
              <p className="card-preview">“{h.preview || '—'}”</p>
              <div className="card-actions">
                {h.status === 'pending' && (
                  <button className="quick-reply" type="button" onClick={() => accept(h.session_id)}>
                    Accept
                  </button>
                )}
                <button className="quick-reply" type="button" onClick={() => setOpenId(h.session_id)}>
                  Open chat
                </button>
              </div>
            </div>
          ))}
          {handoffs.length === 0 && (
            <div className="message-row bot">
              <div className="bubble bubble-bot">
                <p>
                  No handoffs yet. Open the customer chat in another tab and click “Talk to Human”.
                </p>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
