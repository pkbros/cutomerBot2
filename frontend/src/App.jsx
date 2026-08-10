import { useEffect, useRef, useState } from 'react'
import MessageBubble from './components/MessageBubble.jsx'
import QuickReplies from './components/QuickReplies.jsx'
import OrderForm from './components/OrderForm.jsx'
import SupportConsole from './SupportConsole.jsx'
import { newSession, sendMessage, getMessages, appendMessage } from './api.js'

const MAIN_MENU = ['Track Order', 'Returns', 'Product Advice', 'Shipping Info', 'Talk to Human']
const WELCOME = 'Welcome to basecamp. How can I help you gear up today?'

// App: chat window shell — header, message log, quick replies, order form, and input box.
// Visiting /#support renders the live support console instead of the customer chat.
export default function App() {
  const [isSupport] = useState(() => window.location.hash.startsWith('#support'))
  const [sessionId, setSessionId] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [wakingUp, setWakingUp] = useState(true)
  const [aiAvailable, setAiAvailable] = useState(true)
  const [handoff, setHandoff] = useState(null)
  const chatRef = useRef(null)
  const sessionIdRef = useRef(null)
  const lastSeqRef = useRef(0)

  // On load: create a session and show the welcome message with the 4 quick replies.
  useEffect(() => {
    async function init() {
      try {
        await ensureSession()
        setMessages([
          { id: 1, role: 'bot', text: WELCOME, quickReplies: MAIN_MENU, pendingSlot: null },
        ])
      } catch (err) {
        setMessages([
          {
            id: 1,
            role: 'bot',
            text: 'Could not reach the backend yet. Please try the buttons, or type again in a moment.',
            quickReplies: MAIN_MENU,
            pendingSlot: null,
          },
        ])
      } finally {
        setWakingUp(false)
      }
    }
    init()
  }, [])

  // Create a session lazily if one is missing (first attempt may have failed while waking up).
  async function ensureSession() {
    if (sessionIdRef.current) return
    const data = await newSession()
    sessionIdRef.current = data.session_id
    setSessionId(data.session_id)
    setAiAvailable(!!data.ai_available)
  }

  // Keep the chat scrolled to the newest message.
  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight
  }, [messages, loading])

  // Once a handoff starts, poll the session log so the agent's replies appear live. Messages
  // already shown (seq <= lastSeq) are skipped; agent messages mark the handoff as accepted.
  useEffect(() => {
    if (!handoff || isSupport) return
    const id = setInterval(async () => {
      try {
        const data = await getMessages(sessionIdRef.current)
        const msgs = data.messages || []
        let last = lastSeqRef.current || 0
        const add = []
        for (const m of msgs) {
          if (m.seq <= last) continue
          last = m.seq
          lastSeqRef.current = last
          if (m.role === 'user') continue
          if (m.role === 'agent') setHandoff('accepted')
          add.push({
            id: m.seq + 100000,
            role: m.role === 'agent' ? 'agent' : 'bot',
            text: m.content,
          })
        }
        if (add.length) setMessages((prev) => [...prev, ...add])
      } catch {}
    }, 1500)
    return () => clearInterval(id)
  }, [handoff, isSupport])

  async function handleSend(text) {
    const trimmed = (text || '').trim()
    if (!trimmed || loading) return
    setInput('')
    setMessages((prev) => [...prev, { id: Date.now(), role: 'user', text: trimmed }])
    setLoading(true)
    try {
      await ensureSession()
      if (handoff === 'accepted') {
        // With a live agent: the message goes to the agent, no bot reply.
        await appendMessage(sessionIdRef.current, 'user', trimmed)
        return
      }
      const res = await sendMessage(sessionIdRef.current, trimmed)
      setAiAvailable(!!res.ai_available)
      if (res.handoff) setHandoff(res.handoff)
      if (res.last_seq != null) lastSeqRef.current = Math.max(lastSeqRef.current || 0, res.last_seq)
      const replies = res.replies || [{ reply: res.reply, quick_replies: res.quick_replies || [] }]
      setMessages((prev) => [
        ...prev,
        ...replies.map((b, i) => ({
          id: Date.now() + i + 1,
          role: 'bot',
          text: b.reply,
          quickReplies: b.quick_replies || [],
          pendingSlot: i === replies.length - 1 ? res.pending_slot || null : null,
        })),
      ])
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'bot',
          text: 'Something went wrong talking to the bot. Please try again.',
          quickReplies: MAIN_MENU,
          pendingSlot: null,
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  function onSubmit(e) {
    e.preventDefault()
    handleSend(input)
  }

  if (isSupport) {
    return <SupportConsole />
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <svg className="brand-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 3 3 17h5l4-6 4 6h5L12 3z" />
          </svg>
          <div>
            <h1 className="brand-title">North Star Support Bot</h1>
            <div className="brand-status">
              <span className={`status-dot ${aiAvailable ? '' : 'offline'}`} />
              <span>{aiAvailable ? 'Online' : 'AI offline — buttons work'}</span>
            </div>
          </div>
        </div>
        <button className="talk-human" type="button" onClick={() => handleSend('Talk to human')}>
          Talk to Human
        </button>
      </header>

      <main className="chat-area" ref={chatRef}>
        <div className="messages">
          {wakingUp && messages.length === 0 && (
            <div className="message-row bot">
              <div className="bubble bubble-bot waking">
                <p>Server is waking up, please wait...</p>
              </div>
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id}>
              <MessageBubble message={m} />
              {m.role === 'bot' && m.quickReplies && m.quickReplies.length > 0 && (
                <QuickReplies options={m.quickReplies} onSelect={handleSend} />
              )}
              {m.role === 'bot' && m.pendingSlot === 'order' && (
                <OrderForm onSelect={handleSend} />
              )}
            </div>
          ))}
          {loading && (
            <div className="message-row bot">
              <div className="bubble bubble-bot typing">
                <p>…</p>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="app-footer">
        <form className="input-bar" onSubmit={onSubmit}>
          <input
            className="chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your message..."
            aria-label="Type your message"
          />
          <button className="send-btn" type="submit">
            Send
          </button>
        </form>
        <div className="footer-link">
          <a href="#support" target="_blank" rel="noopener noreferrer">
            Support console
          </a>
        </div>
      </footer>
    </div>
  )
}
