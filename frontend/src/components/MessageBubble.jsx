// MessageBubble: renders a single user, bot, or agent chat bubble with the two-tone scheme.

export default function MessageBubble({ message }) {
  const role = message.role
  const side = role === 'user' ? 'user' : role === 'agent' ? 'agent' : 'bot'
  return (
    <div className={`message-row ${side}`}>
      <div
        className={`bubble ${
          side === 'user' ? 'bubble-user' : side === 'agent' ? 'bubble-agent' : 'bubble-bot'
        }`}
      >
        <p>{message.text}</p>
      </div>
    </div>
  )
}
