# Lesson 6 — Real-time collaboration: the concepts (no code)

> Goal: understand **how tools like Codeshare and Google Docs let several people
> edit the same text at once**, how the data travels, why **conflicts** are the
> hard part, the ways to solve them, and how to **share a link** with someone
> (locally, on Wi-Fi, or over the internet) without paying for hosting.
>
> This lesson has **no code**. Lesson 7 builds it into our notepad.

Branch: `docs/collaboration-concepts`

---

## Part 1 — The big picture

### What happens when two people edit together

```
 You (app or browser)            Server (reachable by both)          Friend (browser or app)
 ┌──────────────┐               ┌──────────────────────┐              ┌──────────────┐
 │ type "a"     │ ── "insert ──►│ receives the edit,   │── "insert ──►│ applies it:  │
 │ at position 5│    a at 5"    │ forwards it to       │    a at 5"   │ text updates │
 │              │◄── "insert ───│ everyone in the same │◄── "insert ──│ types "b"    │
 │ applies it   │    b at 2"    │ ROOM (document)      │    b at 2"   │ at position 2│
 └──────────────┘               └──────────────────────┘              └──────────────┘
```

**The server in the middle is called a relay server** (or just "the relay").
To **relay** means to pass a message along, like a relay race baton. It
doesn't edit the text or decide anything; it just **receives each edit and
forwards it** to everyone else in the same document (the **room**).

**Where will ours run?** It doesn't exist yet. We'll build it in **Lesson 7**,
and it will run **inside your notepad app** (in the main process) when you
click "Start Sharing". There's no separate machine or cloud service: your Mac
becomes the server, and your friend connects to it. (Part 10 shows the full
picture.)

Three ideas carry the whole lesson:

1. **Edits are tiny messages**, not a video stream. When you type one letter,
   the app sends something like `{ insert: "a", at: 5 }`, a few bytes. Everyone
   applies the same small changes to their **own copy** of the document.
2. **Everyone has a full copy.** Your editor doesn't wait for the server before
   showing your letter. It shows it **immediately**, then tells the others. This
   is why collaborative editors feel instant.
3. **The hard part is conflicts, not networking.** Sending messages is solved.
   The difficult question is: _if two people change the same spot at the same
   moment, how do all copies end up **identical** and **correct**?_
   (Parts 4–6.)

**Python analogy:** each person has their own `list` of characters. The
"network" is a stream of small `list.insert()` / `del` instructions passed
between them. The challenge is making sure every list ends up the same, even
when instructions arrive in different orders.

### "Shows it immediately, then tells the others": what that means

Your edit **does** go through the server. Your friend sees it **only** after
the server forwards it. What doesn't wait for the server is **your own
screen**.

There are two ways an editor could handle your keystroke:

**A. Wait for the server (how it does NOT work):**

```
0 ms    you press "s"
        → send to server ... wait ...
50 ms   server says "OK"     → NOW "s" appears on YOUR screen
100 ms  friend receives it   → appears on friend's screen
```

Every letter you type would lag 50 ms behind your fingers. With a slow
connection, typing would feel like typing through mud.

**B. Update your own copy first (how it actually works):**

```
0 ms    you press "s"        → "s" appears on YOUR screen right away (your copy)
0 ms    send "insert s" to the server in the background
50 ms   server receives it   → forwards it to everyone in the room
100 ms  friend receives it   → "s" appears on friend's screen (their copy)
```

So **every person's screen shows their own copy of the document**, which
lives in their app or browser tab, like a variable in memory. Typing changes
**your** copy instantly, and the server's job is to **deliver the change to
everyone else's copy**. Your friend sees it after one network trip, a few
to ~100 ms later, which still feels live.

This trick is called **optimistic updates** (or **local-first**): act
as if the change already succeeded, and sync in the background.

**What it causes:** for a moment, the copies **differ**. Yours has the
`s`; your friend's doesn't yet. If your friend types during that moment,
two edits cross in the network. That's exactly the **conflict problem** in
Part 5, and why we need OT or a CRDT to make every copy end up identical.

**Python analogy:**

```python
my_copy.insert(5, "s")              # 1. update my own list: instant
send_to_server(("insert", 5, "s"))  # 2. queue the message; don't wait
# ...later, on the friend's machine:
friend_copy.insert(5, "s")          # 3. applied when the message arrives
```

---

## Part 2 — Networking basics (just enough)

> **Want the full picture?** See
> [Deep dive: ports, sockets and servers](deep-dive-ports-and-sockets.md): what
> happens layer by layer when a program "runs on a port".

### Client and server

| Term       | Meaning                                        | Example                                |
| ---------- | ---------------------------------------------- | -------------------------------------- |
| **Server** | A program that **waits** for others to connect | The relay in the middle of the diagram |
| **Client** | A program that **connects to** a server        | Your notepad, your friend's browser    |

A server isn't special hardware. **Any computer running a program that listens
for connections is a server**, including your Mac. In Lesson 7, **your notepad
app will be both**: it runs a small server _and_ is a client of it.

### IP addresses and ports

- An **IP address** identifies a **computer** on a network, like a street
  address. Example: `192.168.1.20`.
- A **port** identifies a **program** on that computer, like an apartment number.
  A number from 1 to 65535, e.g. `1234`. Vite's dev server used port `5173`
  (Lesson 2).
- Together, `192.168.1.20:1234` = "the program listening on port 1234 on that
  computer".

**Python analogy:** `socket.bind(('0.0.0.0', 1234))` + `listen()` makes a
server; `socket.connect(('192.168.1.20', 1234))` makes a client.

### The three kinds of address you'll meet

| Address                      | Example                    | Who can reach it                                             |
| ---------------------------- | -------------------------- | ------------------------------------------------------------ |
| **localhost**                | `127.0.0.1` or `localhost` | **Only your own computer.** Every computer calls itself this |
| **Private (Wi-Fi / LAN) IP** | `192.168.1.20`, `10.0.0.5` | Devices on the **same Wi-Fi / network**                      |
| **Public IP**                | e.g. `203.0.113.7`         | The internet, **but usually not directly** (see NAT)         |

**LAN** = Local Area Network: your home or office network.

### Why your friend across town can't just connect to your Mac

```
             Internet
                │
        ┌───────┴────────┐
        │ Your router    │  ← has the ONE public IP for your whole home
        │ (NAT)          │
        └──┬──────────┬──┘
           │          │
     Your Mac      Your phone       ← private IPs: 192.168.1.20, 192.168.1.21
```

- Your router has **one** public IP shared by all your devices. Inside, each
  device gets a **private** IP. Translating between them is called **NAT**
  (Network Address Translation).
- **Outgoing** connections work fine (your Mac → a website), because the router
  remembers who asked and routes the reply back.
- **Incoming** connections from the internet (friend → your Mac) are **blocked by
  default**, because the router doesn't know which device they're for. That's
  also a safety feature.
- You _could_ configure **port forwarding** on the router, but it's fiddly,
  exposes your Mac, and often impossible (many internet providers put whole
  neighbourhoods behind shared IPs, called **CGNAT**).

### Common confusion: "Is it because Wi-Fi signals don't reach that far?"

**No. Distance and Wi-Fi signal have nothing to do with it.** Your friend
never needs to reach your Wi-Fi signal. There are **two separate kinds of
connection**:

| Connection                          | Medium                                                        | Range                           |
| ----------------------------------- | ------------------------------------------------------------- | ------------------------------- |
| Your Mac ↔ your router              | **Wi-Fi radio** (or a cable)                                  | Your home only, ~tens of meters |
| Your router ↔ the rest of the world | **Your internet line** (fiber, cable, DSL) from your provider | **Worldwide**                   |

Your friend's data travels over the **internet line**, through cables and
provider networks, the same way a website reaches you. Only the **last few
meters** to your Mac are Wi-Fi radio:

```
Friend's laptop ─Wi-Fi─► friend's router ═══ internet (cables, worldwide) ═══► YOUR router ─Wi-Fi─► your Mac
                                                                               ▲
                                                                   the data DOES arrive here
                                                                   ...and gets stopped here
```

So your friend's connection **does reach your router**, across any distance.
The router just **refuses to pass it on**:

1. The packet is addressed to your **public IP**, which belongs to the router,
   not to any one device.
2. The router asks: "Did any device inside ask for this?" For a **reply** to
   something your Mac requested (like a web page), yes, so it forwards it.
   For a **new, unrequested** connection: no record exists.
3. So the router doesn't know **which** device (Mac? phone? TV?) it's for,
   and **drops** it. That's NAT plus the router's firewall doing their job.

**Analogy:** your home is an apartment building with one street address (the
public IP) and a doorman (the router). A courier from another city can reach
the building fine. But a package addressed only to "the building", with no
apartment number, that nobody inside ordered, gets refused at the door.

**Ways to get past the doorman:**

| Option              | Idea                                                                                            | Downside                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Port forwarding** | Tell the doorman: "anything for port 1234 goes to the Mac"                                      | Router settings, exposes your Mac, often blocked by **CGNAT** |
| **Tunnel** (Part 8) | Your Mac calls **out** to a service and keeps the line open; visitors come in through that line | Depends on the tunnel service (free for us)                   |

And **on the same Wi-Fi** none of this applies: your friend's device is already
inside the building, so it just uses your Mac's **private IP** directly.

The fix without paying for anything is a **tunnel** (Part 8).

### Firewalls

A **firewall** decides which connections are allowed. macOS has one: the first
time our app starts listening for connections, macOS may ask **"Allow incoming
network connections?"**. That's expected for a sharing feature.

---

## Part 3 — How the messages travel: transports

### TCP vs UDP

Every message on the internet is split into **packets**. Two basic ways to send
them:

|          | **TCP**                                            | **UDP**                               |
| -------- | -------------------------------------------------- | ------------------------------------- |
| Delivery | **Guaranteed**: lost packets are re-sent           | Best effort: packets can be **lost**  |
| Order    | **Guaranteed**: arrives in the order sent          | Can arrive **out of order**           |
| Speed    | Slightly slower (waits for missing packets)        | Faster, no waiting                    |
| Used for | Web pages, email, file downloads, **text editing** | Video calls, online games, live voice |

**Why text editing uses TCP, not UDP:** in a video call, a lost packet is a tiny
glitch, and the next frame replaces it anyway. In a document, a lost message
means **a missing letter, forever**, and an out-of-order message could put text
in the wrong place. For text, **every edit must arrive, in order**.

> **Nuance:** UDP itself isn't "bad"; it just makes no promises. Newer protocols
> like **QUIC** (used by HTTP/3) build reliability **on top of** UDP. What matters
> is whether the connection is **reliable and ordered**, and for editing it must be.

### HTTP vs WebSocket

**HTTP** is how browsers load web pages: **request → response → done**.

```
Browser: "GET /page"   ──►  Server
Browser               ◄──   "here's the page"     (connection's job is done)
```

The problem: the server **can't start a conversation**. If your friend types,
the server has no way to push it to you; it can only answer when asked.

Old workarounds, and the modern answer:

| Technique                    | How                                                           | Downside                                  |
| ---------------------------- | ------------------------------------------------------------- | ----------------------------------------- |
| **Polling**                  | Ask "anything new?" every second                              | Wasteful, and up to 1 s delay             |
| **Long polling**             | Ask, and the server holds the request open until there's news | Clunky; a new request after every message |
| **Server-Sent Events (SSE)** | Server can push, over one open connection                     | **One-way only** (server → you)           |
| **WebSocket**                | One connection stays open; **both sides send anytime**        | (The standard for this job)               |

**A WebSocket starts as HTTP and "upgrades"** into a permanent two-way channel
running on **TCP**. Addresses look like `ws://…` (plain) or `wss://…` (encrypted,
like `https://`).

```
You  ══════════ one open WebSocket ══════════  Server  ═══════ WebSocket ═══════  Friend
      edits flow both ways, any time, milliseconds apart
```

**Python analogy:** like an `asyncio` stream (or the `websockets` library): one
connection, `await ws.send(...)` and `async for msg in ws:` from both ends.

### WebRTC: peer-to-peer (the alternative we won't use)

**WebRTC** lets two browsers connect **directly** (peer-to-peer), with no relay
server for the data. It's what video calls use (on UDP), and it also has
**reliable data channels** for things like text.

Why we're not using it here:

- To find each other through NAT, peers still need a **signaling server**, plus
  **STUN/TURN** servers to get through routers, and sometimes the connection
  fails and must be **relayed** anyway.
- Our design already has a server (in your app), so a WebSocket is simpler and
  more reliable.

---

## Part 4 — The buzzwords placed: streaming, Kafka, Flink, pub/sub, Redis

You've heard these words. Here's what they are, and where (if anywhere) they fit.

### "Streaming"

**Streaming** just means **handling data continuously as it arrives**, instead
of in big batches later.

|                | Batch                                   | Streaming                                                |
| -------------- | --------------------------------------- | -------------------------------------------------------- |
| Example        | Nightly job that totals the day's sales | Update the sales dashboard on every purchase             |
| Python analogy | Read a whole file, then process         | `for line in sys.stdin:` (process each line as it comes) |

Our edits **are** a stream of small events (insert, delete, insert…). So in
a loose sense, collaborative editing is "streaming edits". But it does **not**
mean video streaming, and it doesn't require streaming _platforms_.

### Pub/sub (publish / subscribe)

A pattern: **publishers** send messages to a **topic**; everyone
**subscribed** to that topic receives them. Senders don't need to know who's
listening.

```
Alice ──publish──►  topic "room-42"  ──deliver──►  Bob, Carol, Dave (subscribers)
```

**Our relay server is a tiny pub/sub system.** The relay is the server in the
middle of Part 1's diagram, which we'll build into the notepad in Lesson 7.
Each document **room** is a topic: when you type, your app publishes the
edit to the room, and the relay delivers it to everyone else subscribed to that
room.

### Redis

**Redis** is a very fast **in-memory** database, also widely used for **pub/sub**
**between servers**. It matters only at scale (Part 7): when one server isn't
enough, servers use Redis to pass each other the edits for rooms they share.

### Kafka

**Kafka** is a **durable, ordered log of events** that many backend services can
read, at their own pace, even days later. It's built for **huge volumes**
(millions of events per second) **between backend systems**.

**Python analogy:** an append-only file that many programs `tail -f` at the
same time, each remembering how far it has read, and the file is replicated so
it's never lost.

| Good for                                                               | Not for                                               |
| ---------------------------------------------------------------------- | ----------------------------------------------------- |
| Recording every order, click or edit so many services can process them | Pushing a keystroke to the person next to you in 5 ms |

### Flink

**Apache Flink** is a **stream processing** engine: it runs **continuous
computations** over event streams (often read from Kafka). For example, "count
edits per minute per document" or "detect spam in real time".

### So, do we need them?

| Tool              | Needed for our shared note?       | Where it _would_ appear at scale                         |
| ----------------- | --------------------------------- | -------------------------------------------------------- |
| WebSocket         | ✅ **Yes**: the live connection   | Everywhere                                               |
| Pub/sub (concept) | ✅ Yes, built into our tiny relay | Rooms                                                    |
| Redis             | ❌ No                             | Connecting many relay servers (Part 7)                   |
| Kafka             | ❌ No                             | Saving edit **history** or audit logs, feeding analytics |
| Flink             | ❌ No                             | Real-time **analytics** on those edit events             |

**Key point:** Kafka and Flink sit **beside** the live editing path, for
history and analytics. They're **not** what makes typing appear on your friend's
screen. The live path stays: **WebSocket → relay → WebSocket.**

---

## Part 5 — The conflict problem

Messages travel fast, but **not instantly**, often 5 to 100 milliseconds. People type
faster than that. So two people regularly edit **before seeing each other's
latest change**. Those edits are **concurrent**.

### Worked example: "cat"

Both Alice and Bob have the text **`cat`** (positions start at 0):

```
 c   a   t
 0   1   2   3 ← position 3 = after the last letter
```

At the same moment:

- **Alice** adds `s` at the end → `insert("s", at=3)` → her screen: **`cats`**
- **Bob** adds `h` after `c` → `insert("h", at=1)` → his screen: **`chat`**

Each sends their edit to the other. **Naively apply each message as-is:**

|                           | Alice's copy                  | Bob's copy                                        |
| ------------------------- | ----------------------------- | ------------------------------------------------- |
| Own edit                  | `cats`                        | `chat`                                            |
| Apply the other's message | `insert("h", 1)` → `chats` ✅ | `insert("s", 3)` → `cha`+`s`+`t` = **`chast`** ❌ |

**The copies now disagree: `chats` vs `chast`.** Bob's copy is wrong:
Alice's position `3` meant "after `cat`", but on Bob's screen the text had
already shifted by one, so position 3 now points between `a` and `t`.

Nothing was lost in the network. The messages were **correct when sent** and
**wrong when applied**. This is the core problem every collaborative editor
must solve. The property we want:

> **Convergence:** once everyone has received all the edits, **every copy is
> identical**, and it keeps **everyone's intent** (Alice wanted `s` at the end,
> Bob wanted `h` after `c` → `chats`).

---

## Part 6 — The solutions

### 1. Locking (take turns)

Only one person may edit at a time (or one paragraph at a time). Others wait.

| ✅                                    | ❌                                    |
| ------------------------------------- | ------------------------------------- |
| Very simple; conflicts are impossible | Not real-time co-editing; people wait |

**Seen in:** older document systems ("checked out by Bob"), some wikis,
spreadsheet cells being edited.

### 2. Last-write-wins (LWW)

Everyone sends their **whole document** (or a whole field). Whatever arrives
**last** overwrites everything.

With "cat": Alice saves `cats`, Bob saves `chat`. If Bob's arrives last, the
final text is **`chat`**, and **Alice's `s` silently disappears**.

| ✅               | ❌                                                     |
| ---------------- | ------------------------------------------------------ |
| Trivial to build | **Loses work** whenever two people edit close together |

**Seen in:** fine for simple settings ("theme = dark"), never for text.

### 3. Diff and merge (git-style, "differential synchronization")

Periodically compare ("**diff**") your copy with the last shared version, send
the differences, and **merge** them, like `git merge`. **Differential
Synchronization** (designed by Neil Fraser at Google) does this continuously,
using fuzzy patching (`diff-match-patch`).

| ✅                                    | ❌                                                                                                                                                    |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Works with any plain text; simple-ish | Merges are **best effort**: overlapping edits can conflict or merge oddly; needs a central "shadow" copy; not ideal for character-by-character typing |

**Seen in:** git (with **manual** conflict resolution), early web collaboration experiments.

### 4. OT: Operational Transformation

**Idea:** keep sending small operations (`insert`, `delete` at a position), but
before applying a **concurrent** operation, **transform** it: adjust its
position to account for what already happened.

Back to "cat". Bob receives Alice's `insert("s", 3)` after he already did
`insert("h", 1)`:

```
Transform rule: if an earlier insert happened at a position BEFORE mine,
                shift my position right by its length.

Bob's insert was at 1  <  Alice's 3   →   Alice's op becomes insert("s", 3 + 1) = insert("s", 4)

Bob's copy:  chat  →  insert "s" at 4  →  chats ✅
Alice's copy: cats →  Bob's insert("h", 1) needs no shift (1 < 3) → chats ✅
```

**Same position?** If both insert at position 1 at the same moment, a
**tie-break rule** decides, e.g. "lower user ID goes first", applied
identically everywhere.

**Usually with a central server:** practical OT systems send all operations
through **one server that decides the official order**. Each client transforms
incoming operations against its own unconfirmed ones. The server is the
referee.

| ✅                                                                               | ❌                                                                                                                                                                         |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Proven for 15+ years at huge scale; compact messages; the document is plain text | Transformation rules are **notoriously hard to get right** (many published algorithms were later found buggy); usually **needs a central server**; offline editing is hard |

**Seen in:** **Google Docs** (OT), many Codeshare-style editors built on OT
libraries such as ShareDB or ot.js. (Codeshare doesn't publish its internals,
but OT is the classic approach for this kind of product.)

### 5. CRDT: Conflict-free Replicated Data Type

**Idea:** don't describe positions as **numbers** (which shift). Give **every
character a permanent unique ID**, and describe inserts as **"after character
X"**. IDs never shift, so there's **nothing to transform**.

An ID is usually **(who, counter)**: Alice's 1st, 2nd, 3rd character → `A1`,
`A2`, `A3`.

"cat" as a CRDT:

```
 c(A1) → a(A2) → t(A3)
```

The concurrent edits:

- Alice: insert `s` with ID `A4`, **after `A3`** (`t`)
- Bob: insert `h` with ID `B1`, **after `A1`** (`c`)

Apply in **any order**, on **any copy**:

```
Order 1: s then h   →  c a t s   →  c h a t s
Order 2: h then s   →  c h a t   →  c h a t s
                                    ↑ identical: "chats" ✅
```

"After `A3`" means the same thing no matter what else changed. **That's the
whole trick.**

#### Example: both insert at the same spot

Start again from **`cat`**:

```
c(A1) → a(A2) → t(A3)
```

At the same moment, **both** insert right after `c`:

- Alice types `x` → ID `A4`, **after `A1`**
- Bob types `y` → ID `B1`, **after `A1`**

Now `x` and `y` both claim the same spot. They're **siblings**: two
characters inserted after the same character. "After `A1`" alone can't say which
comes first, so every copy uses the **same fixed tie-break rule**. A simple one:

> **Rule:** when siblings compete for the same spot, the one whose ID has the
> smaller **client name** goes first (`A` before `B`).

Watch both copies, which receive the edits in **opposite orders**:

| Step                 | Alice's copy                                                                            | Bob's copy                                                                              |
| -------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Start                | `c a t`                                                                                 | `c a t`                                                                                 |
| Own edit             | insert `x`(A4) after A1 → `c x a t`                                                     | insert `y`(B1) after A1 → `c y a t`                                                     |
| Other's edit arrives | `y`(B1) after A1. Sibling `x`(A4) is already there. A < B → `x` first → **`c x y a t`** | `x`(A4) after A1. Sibling `y`(B1) is already there. A < B → `x` first → **`c x y a t`** |

**Both copies: `cxyat`.** ✅

Was "Alice first" the _right_ answer? There's no right answer; they typed
at the same instant. What matters is that **everyone picks the same one**.
If the rule were "B first", everyone would get `cyxat`, and that would be
equally fine.

> Real libraries use a more careful rule (Yjs's **YATA** algorithm), which also
> makes sure that whole **words** typed by two people at the same spot don't get
> **interleaved** letter by letter (`hweolrllod` instead of `hello` + `world`).
> The principle is the same: a deterministic rule, identical on every copy.

#### Example: why deletes leave a tombstone

Start from **`cat`** again: `c(A1) → a(A2) → t(A3)`. At the same moment:

- Alice **deletes** `a` (A2) → she sees `ct`
- Bob inserts `r` (ID `B1`) **after `a` (A2)** → he sees `cart`

**Attempt 1: really erase deleted characters.**

Alice erased A2 from her copy. Then Bob's message arrives: _"insert `r` after
**A2**"_. **A2 no longer exists on Alice's copy.** Where does `r` go? Alice's
copy can't tell, so the copies **diverge** or the edit is lost. ❌

**Attempt 2: tombstones.**

Deleting only **marks** the character as deleted (a **tombstone**), shown here
as `a̶`. It's **hidden from the screen**, but it **stays in the list** as a
landmark others can still point to:

| Step                 | Alice's copy (internal → shown)                                          | Bob's copy (internal → shown)            |
| -------------------- | ------------------------------------------------------------------------ | ---------------------------------------- |
| Start                | `c a t` → `cat`                                                          | `c a t` → `cat`                          |
| Own edit             | delete A2: `c a̶ t` → **`ct`**                                            | `r`(B1) after A2: `c a r t` → **`cart`** |
| Other's edit arrives | `r` after A2: A2 is still there (as a tombstone) → `c a̶ r t` → **`crt`** | delete A2: `c a̶ r t` → **`crt`**         |

**Both copies: `crt`.** ✅ Both intentions survived: Alice's `a` is gone, and
Bob's `r` is in the place he put it.

**Doesn't this waste memory?** A little. Modern libraries keep it small:

- A tombstone keeps only the **ID**, not the text.
- A run of deleted characters (say, a deleted paragraph) is stored as **one**
  tombstone: "A20 to A520 deleted".
- So a long document's deletion history usually costs very little.

**Python analogy:** instead of `del chars[i]`, you do
`chars[i].deleted = True`, and the screen shows
`"".join(c.text for c in chars if not c.deleted)`.

**The guarantee:** if every copy has received the same set of edits, **in any
order, with any delays, even after being offline**, they are **mathematically
guaranteed** to be identical. This is called **strong eventual consistency**.

| ✅                                                                                                                                                   | ❌                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Convergence is **guaranteed by design**; no central referee required; **offline** editing and later merging just work; any order of delivery is fine | Extra memory for IDs and tombstones (modern libraries make this small); the "same spot" tie-break is deterministic but arbitrary; the math is subtle, so **use a proven library** |

**Seen in:** **Yjs** (the most widely used CRDT library for collaborative
editing; JupyterLab's real-time collaboration uses it), **Automerge**, and
Figma (whose multiplayer system is _inspired by_ CRDTs, with a central server,
according to its engineering blog).

> **How Yjs keeps it small:** it stores runs of consecutive characters typed by
> the same person as **one block** instead of one object per character, and its
> algorithm (**YATA**) handles the tie-breaks. You'll never hand-write a CRDT;
> you use the library and send its updates over the WebSocket.

### What is Yjs?

**Yjs** (pronounced "why-J-S") is a free, open-source **JavaScript library
that implements a CRDT for you**. Everything in the CRDT examples above (IDs
on every character, "insert after X", tie-break rules, tombstones, merging in
any order) is **already written and tested inside Yjs**. We just call it.

- **The name:** "Y" comes from its algorithm, **YATA**; "js" = JavaScript.
- **Install:** `npm install yjs`, like any other package (Lesson 7).
- **Status:** widely used and battle-tested, e.g. JupyterLab's real-time
  collaboration is built on it.

**Python analogy:** like using `collections.Counter` or `heapq`
instead of writing the data structure yourself. You get a well-tested
structure with simple methods; the hard algorithm stays inside.

#### What it gives you

| Yjs piece      | What it is                                                                      | Python-ish equivalent                  |
| -------------- | ------------------------------------------------------------------------------- | -------------------------------------- |
| `Y.Doc`        | The shared **document**, one per room, holding everything below                 | A container object                     |
| `Y.Text`       | Shared **text** (what our notepad needs)                                        | A `str` that everyone can edit at once |
| `Y.Array`      | Shared **list**                                                                 | `list`                                 |
| `Y.Map`        | Shared **key → value** store                                                    | `dict`                                 |
| **Updates**    | Tiny **binary** messages describing each change, ready to send over the network | `bytes`                                |
| `observe(...)` | "Tell me when someone else changed it"                                          | A callback / event listener            |

#### What using it looks like (preview of Lesson 7)

```ts
import * as Y from 'yjs'

const doc = new Y.Doc() // my copy of the document
const text = doc.getText('note') // the shared text inside it

text.insert(0, 'cat') // edit with normal positions; Yjs assigns the IDs
text.toString() // → "cat"

doc.on('update', (update) => {
  // a change happened → a small binary update
  // send `update` to the relay over the WebSocket
})

Y.applyUpdate(doc, updateFromFriend) // merge a friend's update (any order is fine)
```

You still write **normal positions** (`insert(0, 'cat')`). Yjs converts
them to character IDs internally, so you never deal with IDs or tie-breaks
yourself.

#### The ecosystem around it

Yjs only handles **merging**. Separate small packages handle the other jobs:

| Job                                             | Package (examples)                                                          |
| ----------------------------------------------- | --------------------------------------------------------------------------- |
| **Send updates over the network** ("providers") | `y-websocket` (through a server, **our choice**), `y-webrtc` (peer-to-peer) |
| **Save to disk / browser storage**              | `y-indexeddb`, `y-leveldb`                                                  |
| **Connect to an editor** ("bindings")           | CodeMirror, Monaco (VS Code's editor), ProseMirror, Quill                   |
| **Who's online, cursors** ("awareness")         | `y-protocols`                                                               |
| **Other languages**                             | **Yrs** (Rust), **pycrdt** (Python): they talk the same format              |

Since we're keeping our plain `<textarea>`, there's no ready-made binding.
We'll write a **small one ourselves** in Lesson 7, so you'll see exactly how
typing turns into Yjs edits.

#### Alternatives

| Library        | Notes                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------ |
| **Yjs**        | The most widely used for text editors; fast, small updates; big ecosystem (**our choice**) |
| **Automerge**  | A popular CRDT with a JSON-like document model and built-in history; core written in Rust  |
| **Loro**       | A newer, Rust-based CRDT library                                                           |
| ShareDB, ot.js | **OT**, not CRDT (needs a central referee, Part 6)                                         |

---

## Part 7 — When to choose what

| Approach        | Real-time co-editing | Central server required | Offline then merge | Data loss risk    | Complexity to _use_    | Typical use                          |
| --------------- | -------------------- | ----------------------- | ------------------ | ----------------- | ---------------------- | ------------------------------------ |
| Locking         | ❌ (turns)           | ✅                      | ❌                 | None              | Low                    | Forms, checked-out files             |
| Last-write-wins | ❌                   | ❌                      | ⚠️ loses edits     | **High**          | Very low               | Settings, simple fields              |
| Diff and merge  | ⚠️ near-real-time    | ✅ (usually)            | ⚠️ best effort     | Low–medium        | Medium                 | Syncing plain text, git              |
| **OT**          | ✅                   | ✅ (referee)            | ❌ hard            | None (if correct) | High (use a library)   | Google Docs-style editors            |
| **CRDT**        | ✅                   | ❌ (relay is enough)    | ✅                 | None              | Medium (use a library) | Yjs/Automerge apps, local-first apps |

**Rules of thumb:**

- **Text that several people type into at once → OT or CRDT.** Never LWW.
- **No server you control, or offline support needed → CRDT.**
- **Existing big server-centric system → OT is fine** (and battle-tested).
- **Learning project or new product today → CRDT with Yjs** is the common
  modern choice: a **simple relay server** is enough, because the CRDT
  does the merging on each client.

**Our choice: CRDT with Yjs.** Our server (in your app) can stay a **dumb
relay**: it just forwards updates to everyone in the room. Each copy merges
them itself, with guaranteed identical results.

---

## Part 8 — Giving someone a link: local, Wi-Fi, tunnel, cloud

### The link ladder

| Step                | Link looks like                                  | Who can open it                                              | Cost                                       |
| ------------------- | ------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------ |
| **1. localhost**    | `http://localhost:1234/#room=…`                  | Only you (e.g. two windows on your Mac)                      | Free                                       |
| **2. Wi-Fi IP**     | `http://192.168.1.20:1234/#room=…`               | Anyone on the **same Wi-Fi**                                 | Free                                       |
| **3. Tunnel**       | `https://random-words.trycloudflare.com/#room=…` | **Anyone on the internet**, while your Mac is on and sharing | Free                                       |
| **4. Cloud server** | `https://notepad.example.com/#room=…`            | Anyone, **24/7**, even when your Mac is off                  | Usually paid (some free tiers with limits) |

### How a tunnel gets past NAT

The trick: your Mac makes an **outgoing** connection (allowed, Part 2) to the
tunnel service, and keeps it open. The service gives you a public URL and
**forwards** visitors **back through that open connection**.

```
Friend ──► https://xyz.trycloudflare.com ──► Cloudflare ══(your Mac's outgoing connection)══► your app :1234
```

- **Cloudflare Quick Tunnel** (`cloudflared`): free, **no account** needed,
  random URL each time, meant for testing and demos. WebSockets work through it
  (`wss://`).
- **ngrok**: the same idea; free tier, but needs an account.
- **Tailscale**: a different approach, a private network between your devices
  (and invited friends). Free for personal use, but **both** people install it.

### What "deploying" means

**Deploying** = running your server on **someone else's always-on computer**
(a cloud provider such as Fly.io, Render, Railway or AWS) instead of your Mac, at a
permanent address. You'd do it when the app must work **even when your Mac is
asleep**. Costs: compute time, bandwidth, and a domain name if you want a nice URL.

**We're not deploying (your choice: no paid hosting).** Tunnels give us
internet sharing for free, as long as your Mac is on and sharing.

### Wi-Fi or tunnel: which is best?

**First, the key fact: consistency does NOT depend on the network.** With a
CRDT, every copy ends up **identical** whether edits take 2 ms or 2 seconds.
The network only affects **latency**: **how quickly** you see your friend's
typing.

|               | Same Wi-Fi                               | Tunnel                                                            |
| ------------- | ---------------------------------------- | ----------------------------------------------------------------- |
| Path          | Your friend's device → router → your Mac | Friend → nearest Cloudflare server → your Mac's tunnel → back     |
| Typical delay | **A few milliseconds**                   | **Tens of milliseconds more** (depends on distance to Cloudflare) |
| Works for     | People **in the same place**             | People **anywhere**                                               |
| Setup         | None                                     | Install `cloudflared` once                                        |
| Encrypted     | ❌ `http`/`ws` on your local network     | ✅ `https`/`wss`                                                  |

For reference: below ~100 ms, a change feels **instant** to people. Both options
usually stay well under that. (In Lesson 7 we'll **measure** the real numbers
on your network.)

**Recommendation:** **Wi-Fi when you're together** (fastest, simplest), **tunnel
when you're apart**. We'll support both.

### Security basics

- **Anyone with the link can edit.** The link contains a long random **room
  ID** (e.g. `3f2b9c1e-…`) that's practically impossible to guess, so it works
  like a password. Share it only with people you trust.
- **Sharing is opt-in:** the server only runs while you've clicked "Start
  Sharing". Stop sharing and the link stops working.
- **A tunnel exposes only the one port** you point it at, and only while it's running.
- On Wi-Fi without a tunnel, traffic isn't encrypted. Fine at home, but avoid it
  on public Wi-Fi (use the tunnel's `https` link there).

---

## Part 9 — Scaling: what changes with many users

Our notepad: **one host, a few friends, one room**. A product like Codeshare:
**millions of documents**. What changes as you grow:

| Problem                                              | Standard solution                                                                                                                 |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Many documents                                       | **Rooms**: each document is a separate channel; users only receive their room's edits                                             |
| One server can't hold all connections                | **Many servers** behind a **load balancer** (spreads connections across servers)                                                  |
| Two people in the same room on **different** servers | **Sticky routing**: send everyone in a room to the same server, **or** let servers share edits through **Redis pub/sub** (Part 4) |
| Server restarts mustn't lose documents               | **Persistence**: save the CRDT state to a database (Yjs has adapters for LevelDB, Postgres, etc.)                                 |
| Edit history grows forever                           | **Snapshots / compaction**: periodically store the merged state and discard old updates                                           |
| "Who's here? Where's their cursor?"                  | **Presence** (Yjs calls it **awareness**): small, temporary state such as name, color and cursor, **not** saved                   |
| Abuse and floods                                     | **Authentication**, permissions per document, **rate limits**                                                                     |
| History, audit, analytics                            | Write every edit to **Kafka**; analyze with **Flink**; **beside** the live path (Part 4)                                          |

A single small Node.js server can comfortably handle **many** WebSocket
connections, so scaling is a problem for products, not for sharing a note with
friends.

---

## Part 10 — Our plan (the bridge to Lesson 7)

### Your decisions

| Decision          | Choice                                                                             |
| ----------------- | ---------------------------------------------------------------------------------- |
| Conflict handling | **CRDT with Yjs**                                                                  |
| Editor            | **Keep our `<textarea>`**; we'll write a small binding between it and Yjs          |
| How guests join   | **Both**: open the link in a **browser** (no install), **or** use the app (`.dmg`) |
| Reach             | **localhost → Wi-Fi → free tunnel**; no paid hosting                               |

### Architecture

```
Host: your Notepad app                                        Guests
┌────────────────────────────────────────┐
│ MAIN PROCESS                           │   ws://192.168.x.x:1234     ┌─────────────────┐
│  HTTP + WebSocket server on port 1234  │◄────────(same Wi-Fi)────────│ Browser tab     │
│   • serves the web version of our UI   │                             └─────────────────┘
│   • relays Yjs updates per room        │   wss://xyz.trycloudflare.com ┌─────────────────┐
│                                        │◄────────(tunnel, anywhere)───│ Notepad.app     │
│ RENDERER                               │                              │ (from .dmg)     │
│  Y.Doc (CRDT) ↔ <textarea>             │                              └─────────────────┘
└────────────────────────────────────────┘
```

- **The host's app runs the server**, in the main process: no terminal, no
  separate program. A friend with the `.dmg` can host too.
- **One port serves both** the web page (for browser guests) and the WebSocket
  (for everyone).
- **Browser guests get the same React UI** we already built. It's web code,
  so it runs in any browser. Desktop-only controls (opacity, float on top) are
  hidden there.
- **Only the text is shared.** Opacity, background color and Float on Top stay
  **personal** to each person.
- **Room ID** = a random ID in the link, e.g. `#room=3f2b9c1e-…`.

### How a keystroke travels (end to end)

```
1. You type "s"
2. Your textarea's onChange → our binding turns it into a Yjs edit: insert "s" after character A3
3. Yjs updates YOUR copy instantly (you see it with 0 ms delay)
4. Yjs produces a tiny binary update → sent over the WebSocket
5. Server: "who else is in this room?" → forwards the update
6. Friend's Yjs merges it (CRDT: correct in any order) → their textarea updates
```

### Lesson 7 steps (each small, with a pause)

1. **CRDT playground**: a tiny script where two Yjs documents edit "cat"
   concurrently and end up identical (Part 6, live).
2. **Server in main**: HTTP + WebSocket on port 1234.
3. **Menu**: File → Start Sharing / Stop Sharing / Copy Share Link.
4. **Textarea ↔ Yjs binding**, keeping your cursor in place when remote edits arrive.
5. **Browser guest**: the web version of the UI.
6. **App guest**: File → Join Shared Note…, plus "2 people editing" in the status bar.
7. **Internet**: Cloudflare Quick Tunnel; measure latency vs Wi-Fi.
8. **`.dmg`** for friends (unsigned; how to open it on their Mac).

---

## Glossary

| Term                   | Meaning                                                                      |
| ---------------------- | ---------------------------------------------------------------------------- |
| Client / server        | Connects to / waits for connections                                          |
| IP address / port      | Which computer / which program on it                                         |
| localhost              | "This computer" (`127.0.0.1`)                                                |
| LAN, private IP        | Your local network; addresses like `192.168.x.x`                             |
| NAT                    | Router sharing one public IP among home devices; blocks incoming connections |
| TCP / UDP              | Reliable + ordered / fast best-effort packet delivery                        |
| WebSocket (`ws`/`wss`) | A permanent two-way connection over TCP                                      |
| WebRTC                 | Direct browser-to-browser connections                                        |
| Streaming              | Processing events continuously as they arrive                                |
| Pub/sub                | Publish to a topic; all subscribers receive                                  |
| Redis                  | In-memory database; pub/sub between servers                                  |
| Kafka                  | Durable, replayable event log for backend services                           |
| Flink                  | Continuous computations over event streams                                   |
| Concurrent edits       | Edits made before seeing each other's changes                                |
| Convergence            | All copies end up identical                                                  |
| OT                     | Transform operations' positions against concurrent ones                      |
| CRDT                   | Unique IDs per element; merges in any order, guaranteed to converge          |
| Tombstone              | A deleted item kept as a marker                                              |
| Yjs                    | The most widely used CRDT library for collaborative editing                  |
| Awareness / presence   | Temporary "who's here, where's their cursor" state                           |
| Tunnel                 | Public URL forwarded to your computer via its outgoing connection            |
| Deploying              | Running your server on an always-on cloud computer                           |
| Latency                | How long a message takes to arrive                                           |

---

**Next:** finish Lesson 5 (PR for the appearance features), then **Lesson 7**:
building collaboration, starting with the CRDT playground.
