# North Star Support Bot

## Updated system according to the review received

Repository: https://github.com/pkbros/cutomerBot2

Live Deployment: https://cutomerbot2-1.onrender.com/

---

## What changed since the last build

- **Removed LangGraph.** It was overkill for one conversational agent. The system is now just an agent core, a few flow actions, and a session state.
- **LLM-first intent detection.** One call to Llama 3.3 70B extracts the intent and the data (order number, activity, season). No fragile keyword matching on top.
- **All fallbacks handled gracefully.** Invalid orders re-prompt, a human handoff is offered after two failures (never forced), and if the AI goes down the buttons still work.
- **Compound requests answered as separate bubbles.** "Order 222 and returns and shipping" gets one bubble per answer, in order.
- **Shipping Info is now a button.** Every flow works with clicks alone: Track Order, Returns, Product Advice, Shipping Info, Talk to Human.
- **Live agent handoff.** "Talk to Human" notifies the Support Console, which pops a notification card on top; the agent accepts and the chat becomes shared live between the two — both sides see every message and reply in the same thread.

## Test runs

### 1. Happy path — compound request, invalid order, recovery

```
User:   i need details of order 222 and returns and shipping policy.
Bot:    Order #222 is Processing. Ships in 24 hours
        (then) 30-day returns. Items must be unused. Original packaging required.
        (then) Standard shipping: 3-5 business days. Expedited shipping: 1-2 business days.

User:   what about order 555 and returns system.
Bot:    I couldn't find an order with number '555'. Please double-check and enter a valid
        order number, or go back to menu to restart.

User:   its 222
Bot:    Order #222 is Processing. Ships in 24 hours
```

Shows: one message split into three answers, a clean re-prompt for a bad order number, and easy recovery.

### 2. Fallback and handoff

```
User:   where is my abc
Bot:    I didn't understand that. Here are a few things I can help with:
        Track Order | Returns | Product Advice | Shipping Info | Talk to Human

User:   broooooooooooo
Bot:    I'm not sure I understood that. Would you like to talk to a human instead,
        or pick an option below?
        Track Order | Returns | Product Advice | Shipping Info | Talk to Human

User:   talk to a human
Bot:    A support agent has been notified and will join this chat shortly.
        You can keep typing meanwhile.
```

Shows: garbage never becomes an order prompt, and after two misses the bot offers a human — never forces it.

### 3. Live handoff — Support Console

```
(Customer tab)
User:   i need a human, my order is stuck
Bot:    A support agent has been notified and will join this chat shortly.

(Support Console tab, at /#support)
Agent:  [notification card pops to the top] NEW handoff request → Accept
Agent:  Hi, this is Sam from support. I can see order 222 is processing
        and ships in 24 hours — can you confirm your order number?

(Customer tab — updates live)
Agent:  Hi, this is Sam from support. I can see order 222 is processing
        and ships in 24 hours — can you confirm your order number?

User:   order 333
(Agent tab — sees it live)
Agent:  Got it — order 333 was delivered. Anything else I can help with?
```

Shows: a new handoff raises a notification card on top of the console, and after that the chat is shared live between customer and agent in one thread (the bot steps aside).

### 4. Product advice with slot validation

```
User:   i need ideas on what to buy
Bot:    Happy to help you gear up. What activity are you preparing for?
        Hiking | Camping | Cold weather

User:   camping
Bot:    Got it. Will you be out in a particular season?
        Summer | Winter | Year-round

User:   yes in summer
Bot:    Based on that, I'd recommend checking out: Tents, Sleeping bags, Camp stoves.
```

Shows: slot filling with free-text answers, invalid input re-prompts with the option buttons, and a final recommendation.

### 5. AI down — still works

```
(no AI key / Groq unreachable)
User:   hello
Bot:    Sorry, I can't reach the AI right now. Please use the buttons to navigate,
        or try typing again in a moment.
        Track Order | Returns | Product Advice | Shipping Info | Talk to Human
```

Shows: when the AI is unreachable the chat responds with a clear notice and every button flow still works.
