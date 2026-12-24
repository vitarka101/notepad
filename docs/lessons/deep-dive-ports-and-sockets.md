# Deep dive: how ports, sockets and servers really work

> A companion to **Lesson 6, Part 2** (networking basics). It answers: _what
> actually happens, layer by layer, when a program "runs on a port"?_ No
> project code here. The small examples are for experimenting in a scratch
> folder.

---

## 1. The one sentence to remember

> **A port is not a place where a program runs. It's a number the operating
> system uses to decide which program should receive incoming network data.**

Your program runs as a **process**: it lives in **RAM** and executes on the
**CPU**. Separately, it can ask the OS for a **socket** (a network "phone
line"), and the OS links that socket to a **port number**.

---

## 2. The cast of characters

| Thing                  | What it is                                                    | Analogy (apartment building)              |
| ---------------------- | ------------------------------------------------------------- | ----------------------------------------- |
| **IP address**         | Identifies a computer (or network interface)                  | The building's street address             |
| **Port**               | A number (0–65535) identifying an endpoint on that computer   | The apartment number                      |
| **Socket**             | The OS object a program uses to send and receive network data | The phone line installed in the apartment |
| **Process**            | The running program (has a PID, memory, CPU time)             | The person living there                   |
| **Protocol** (TCP/UDP) | The rules of the conversation                                 | The language spoken on the phone          |

```
          Your Mac  (IP 192.168.1.10)
┌─────────────────────────────────────────────────┐
│  Process: node (PID 4120)  ── socket ── :3000   │ ◄── data for port 3000
│  Process: Vite (PID 4188)  ── socket ── :5173   │ ◄── data for port 5173
│  Process: Notes app        (no socket, no port) │
│                                                 │
│               OS kernel (networking stack)      │
│          reads the port number on each packet   │
│          and hands the data to the right socket │
└─────────────────────────────────────────────────┘
```

---

## 3. A program does NOT need a port to run

Ports are **only for network communication**. Most processes never open one:

| Process                                     | Uses a port?                                       |
| ------------------------------------------- | -------------------------------------------------- |
| A Python script doing math                  | ❌                                                 |
| TextEdit, your shell (`zsh`)                | ❌                                                 |
| Our notepad **today**                       | ❌ (renderer ↔ main talk via IPC, not the network) |
| Vite dev server (`npm run dev`)             | ✅ `5173`                                          |
| Our notepad **after Lesson 7** (sharing on) | ✅ `1234`                                          |

How many **processes** you can run is limited by **RAM, CPU and the OS
process limit**, not by ports.

---

## 4. How many ports are there, really?

- Port numbers go from **0 to 65535** (65,536 values: a 16-bit number).
  Port **0** is special: `listen(0)` means "OS, pick any free port for me".
- **TCP and UDP have separate sets.** TCP port 3000 and UDP port 3000 are
  different things.
- The limit is per **(protocol, IP address)**. A machine with two addresses
  (`127.0.0.1` and `192.168.1.10`) can have **two different programs** on
  `127.0.0.1:3000` and `192.168.1.10:3000`.
- **Two programs can't _listen_ on the exact same (protocol, IP, port).** The
  second gets `EADDRINUSE` (see section 11).

Common ranges:

| Range       | Name                                                         | Examples                           |
| ----------- | ------------------------------------------------------------ | ---------------------------------- |
| 0–1023      | **Well-known** (privileged on Linux)                         | 80 = HTTP, 443 = HTTPS, 22 = SSH   |
| 1024–49151  | **Registered** (what dev servers use)                        | 3000, 5173 (Vite), 5432 (Postgres) |
| 49152–65535 | **Ephemeral** (temporary ports picked by the OS for clients) | 52481                              |

---

## 5. A tiny server, in Node and in Python

**Node.js** (`server.js`):

```js
const http = require('http')

const server = http.createServer((req, res) => {
  res.end('Hello World')
})

server.listen(3000)
```

**Python** (the same idea, standard library):

```python
from http.server import BaseHTTPRequestHandler, HTTPServer

class Hello(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.end_headers()
        self.wfile.write(b"Hello World")

HTTPServer(("", 3000), Hello).serve_forever()
```

Run `node server.js`, open `http://localhost:3000`, and you see _Hello World_.
The following sections show what happened.

---

## 6. What happens when you start the program

```
 You: node server.js
   │
   ▼
 1. OS creates a PROCESS ── gives it a PID, allocates memory
   │
   ▼
 2. Node.js starts ── sets up V8 (runs JS) and libuv (does I/O)
   │
   ▼
 3. V8 runs your file, top to bottom
   │
   ▼
 4. server.listen(3000) ── Node asks the OS for a listening TCP socket
   │
   ▼
 5. OS kernel: socket() → bind(port 3000) → listen()
   │
   ▼
 6. Event loop waits ── the process sleeps until a connection arrives
                         (uses ~0% CPU while waiting)
```

| Layer          | Job                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------- |
| **V8**         | Executes JavaScript (Lesson 1: the engine from Chrome)                                   |
| **libuv**      | Node's C library that talks to the OS for files, network and timers, asynchronously      |
| **Event loop** | "Wait for something to happen, run its callback, repeat." Python: `asyncio`'s event loop |
| **Kernel**     | The core of the OS: owns sockets, ports, memory and processes                            |

### The system calls hidden behind `listen(3000)`

A **system call** is a program asking the kernel to do something it's not
allowed to do itself.

| System call          | Meaning                           | Python `socket` equivalent    |
| -------------------- | --------------------------------- | ----------------------------- |
| `socket()`           | Create a socket                   | `s = socket.socket()`         |
| `bind()`             | Attach it to an IP + port         | `s.bind(("", 3000))`          |
| `listen()`           | Start accepting connections       | `s.listen()`                  |
| `accept()`           | Take the next incoming connection | `conn, addr = s.accept()`     |
| `read()` / `write()` | Receive / send bytes              | `conn.recv()` / `conn.send()` |
| `close()`            | Hang up                           | `conn.close()`                |

```
server.listen(3000)          ← your JavaScript
      │
Node.js C++ bindings
      │
libuv
      │
socket() → bind() → listen() ← system calls
      │
OS kernel
```

`http.createServer` + `listen` is a convenient wrapper around all of this.

---

## 7. What happens when you open `localhost:3000`

```
Browser                                 OS kernel                    Node (port 3000)
   │ A. "localhost" → 127.0.0.1            │                               │
   │ B. TCP handshake ─────────────────────┼──── SYN ────────────────────► │
   │    (from temporary port 52481)  ◄─────┼──── SYN-ACK ─────────────────│
   │                                 ──────┼──── ACK ────────────────────► │ connection open
   │ C. "GET / HTTP/1.1" ──────────────────┼─────────────────────────────► │
   │                                       │                 D. your callback runs
   │ E. ◄──────────────────────────────────┼──── "200 OK  Hello World" ────│
   │ shows Hello World                     │                               │
```

**A. Resolve the name.** `localhost` means `127.0.0.1` (IPv4) or `::1` (IPv6),
the **loopback** address: "this same computer". The data **never leaves your
Mac**; it doesn't touch Wi-Fi or the router.

**B. TCP three-way handshake.** Before any data, both sides agree to talk:

| Step | Message     | Meaning                |
| ---- | ----------- | ---------------------- |
| 1    | **SYN**     | "I'd like to connect." |
| 2    | **SYN-ACK** | "OK, I hear you."      |
| 3    | **ACK**     | "Great, let's go."     |

Note that **the browser has a port too**. The OS gives it a temporary
**ephemeral** port (e.g. `52481`) so replies can find their way back.

**C. The HTTP request** is plain text sent over the connection:

```http
GET / HTTP/1.1
Host: localhost:3000
Connection: keep-alive
```

**D. Your code runs.** Node parses the request and calls your
`(req, res) => …` function.

**E. The response** goes back the same way:

```http
HTTP/1.1 200 OK
Content-Length: 11

Hello World
```

> **WebSockets (Lesson 6):** steps A–C are the same, but the request says
> `Upgrade: websocket`. The server answers `101 Switching Protocols` and the
> **same TCP connection stays open** for two-way messages, instead of closing
> after one response.

---

## 8. How one port serves thousands of users

**A server does not need a new port per user.** The OS tells connections apart
by **four** numbers, the **4-tuple**:

```
(client IP, client port, server IP, server port)
```

```
                                 ┌──────────────────────────────┐
192.168.1.5 : 52101  ──────────► │                              │
192.168.1.6 : 52102  ──────────► │  192.168.1.10 : 3000         │
192.168.1.7 : 52103  ──────────► │  one LISTENING socket        │
192.168.1.5 : 52999  ──────────► │  + one CONNECTED socket per  │
                                 │    client (4 here)           │
                                 └──────────────────────────────┘
```

| Client IP   | Client port | Server IP    | Server port                                             |
| ----------- | ----------- | ------------ | ------------------------------------------------------- |
| 192.168.1.5 | 52101       | 192.168.1.10 | 3000                                                    |
| 192.168.1.6 | 52102       | 192.168.1.10 | 3000                                                    |
| 192.168.1.7 | 52103       | 192.168.1.10 | 3000                                                    |
| 192.168.1.5 | 52999       | 192.168.1.10 | 3000 ← same computer, second tab: different client port |

Every row is unique, so the kernel knows exactly which socket each packet
belongs to.

**Why Node handles many connections with one thread:** with the event loop,
a waiting connection costs only a little memory, not a whole thread. Python:
an `asyncio` server vs. "one thread per client".

**For Lesson 7:** you and your friends will all connect to **one port**
(`1234`) on the host's Mac, each with your own 4-tuple.

---

## 9. Where things live inside your computer

| Part           | Role                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------- |
| **RAM**        | The program's code, variables, objects and network buffers (bytes waiting to be read or sent) |
| **CPU**        | Runs instructions only when there's work (a request arrives)                                  |
| **Kernel**     | Manages processes, memory, sockets and ports                                                  |
| **Event loop** | Decides which callback runs next                                                              |
| **Port**       | Just a number in the kernel's table: `port 3000 → socket #7 → process 4120`                   |

---

## 10. `localhost` vs `0.0.0.0` vs a specific IP

When a server **binds**, it chooses which of the computer's addresses to
listen on:

| Bind address        | Who can connect                                                                         |
| ------------------- | --------------------------------------------------------------------------------------- |
| `127.0.0.1:3000`    | **Only this computer** (loopback)                                                       |
| `192.168.1.10:3000` | Others on the network, via that one address                                             |
| `0.0.0.0:3000`      | **All** IPv4 addresses of this computer (loopback + Wi-Fi + …)                          |
| `[::]:3000`         | All IPv6 addresses (and on most systems IPv4 too). Node's default when you give no host |

```
                       ┌──────── your Mac ─────────┐
  friend on Wi-Fi ───► │ 192.168.1.10 ─┐           │
                       │               ├─► server  │ bound to 0.0.0.0 → both reach it
  your browser ──────► │ 127.0.0.1 ────┘           │
                       └───────────────────────────┘
  (bound to 127.0.0.1 instead → the friend's connection is refused)
```

**This matters for Lesson 7:** to share on Wi-Fi, our server must bind to
**all addresses**, not just `localhost`.

> **Binding to `0.0.0.0` does not make you public on the internet.** The
> macOS **firewall**, your router's **NAT** and the network all still decide
> who can actually reach you (Lesson 6, Part 2). That's why we'll need a
> **tunnel** for friends outside your Wi-Fi.

---

## 11. How it works in production (the big picture)

Real websites don't expose `node` on port 3000 directly:

```
User's browser
     │  1. DNS: "notepad.example.com" → 203.0.113.7
     ▼
 Load balancer   (listens on 443 = HTTPS, handles encryption)
     │  2. forwards each request to one of several servers
     ├──────────────► Node server A  :3000
     ├──────────────► Node server B  :3000
     └──────────────► Node server C  :3000
```

| Piece             | Job                                                                  |
| ----------------- | -------------------------------------------------------------------- |
| **DNS**           | Turns a name into an IP address (the internet's phone book)          |
| **Load balancer** | One public entry point on 443; spreads traffic across servers        |
| **App servers**   | Your Node code, on private addresses the public can't reach directly |

This is what "deploying" grows into (Lesson 6, Parts 8–9). We won't need it.

---

## 11b. "If an IP is public, can't people just flood it?"

**Yes, and it happens.** Overwhelming a target with traffic is called a
**DoS** (Denial of Service) attack. When the traffic comes from thousands of
machines at once (often a **botnet** of hacked devices), it's a **DDoS**
(Distributed DoS). It's illegal, and defending against it is a whole industry.

### Two different ways to "overload" something

| Target                       | What runs out        | Home router's situation                                                                                                                      |
| ---------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **The device** (CPU, memory) | Processing power     | Mostly fine: dropping an unrequested packet is very cheap. The router doesn't run a server, so there's little to "use up"                    |
| **The line** (bandwidth)     | The size of the pipe | **The real weak point**: if 10 Gbit/s of junk is aimed at a 1 Gbit/s home line, the pipe is full **before** the router even sees the packets |

```
Attackers ═══ 10 Gbit/s of junk ═══► your provider ═══ 1 Gbit/s line ═══► your router
                                                     ▲
                                        jammed here: real traffic can't get through,
                                        no matter how good your router is
```

So a router's firewall protects against **unwanted access**, not against
**floods**. Flood protection has to happen **upstream**, before the traffic
reaches the small pipe.

### Why it doesn't happen to every home constantly

| Reason                        | Explanation                                                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **It costs the attacker**     | A big flood needs lots of bandwidth or a botnet. Attackers aim it at targets worth the effort (businesses, game servers), rarely random homes |
| **Your IP is not well-known** | Nobody has a reason to know it. Many home IPs also **change** periodically, and with **CGNAT** many homes share one                           |
| **Providers filter upstream** | Internet providers watch for floods and can **drop** or **reroute** attack traffic in their big network before it reaches your line           |
| **Rate limiting**             | Routers and servers cap how many new connections or packets per second they'll accept from a source                                           |

### How big services survive

- **Scrubbing / DDoS protection** (Cloudflare, AWS Shield, Akamai): traffic
  first goes to a provider with **enormous** network capacity, spread over
  hundreds of data centers. It filters out the junk and forwards only real
  users.
- **Anycast**: the same IP address is announced from many locations
  worldwide, so a flood gets **split** across all of them instead of hitting
  one spot.
- **Hiding the real server**: the public only sees the protection provider's
  IP. The real server's IP stays private.

> **For our notepad:** a **Cloudflare Tunnel** (Lesson 6, Part 8) gives you
> this for free. Your friend connects to Cloudflare's address, and **your home
> IP is never revealed**. That's another reason a tunnel is safer than port
> forwarding, which publishes your home IP and port directly.

---

## 12. Try it yourself on your Mac

Do this in a **scratch folder** (not the project), with `server.js` from
section 5.

**Terminal 1 — start the server:**

```bash
node server.js
```

**Terminal 2 — who owns port 3000?**

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN
```

```
COMMAND  PID  USER  ...  NAME
node    4120  you   ...  *:3000 (LISTEN)        ← * = all addresses
```

**Terminal 3 — make a request without a browser:**

```bash
curl -v http://localhost:3000
```

`-v` (verbose) shows the connection, the request lines (`> GET / …`) and the
response lines (`< HTTP/1.1 200 OK`).

**Terminal 4 — watch the packets** (needs your password):

```bash
sudo tcpdump -i lo0 -nn 'tcp port 3000'
```

Run the `curl` again and you'll see the handshake: flags `[S]` (SYN), `[S.]`
(SYN-ACK), `[.]` (ACK), then the data. `lo0` is the loopback interface. Stop
with Ctrl+C.

**Break it on purpose** by starting a second copy in another terminal:

```bash
node server.js
```

```
Error: listen EADDRINUSE: address already in use :::3000
```

The kernel refuses: that (protocol, address, port) is already taken. This is
the same error you'd get if you ran `npm run dev` twice. (Vite handles that one
by trying the next port, 5174.)

**Clean up:** Ctrl+C in terminal 1 stops the server and frees the port.

---

## 13. The mental model, top to bottom

| Layer                    | Responsibility                                |
| ------------------------ | --------------------------------------------- |
| **Your code**            | What should happen (business logic)           |
| **Express / frameworks** | Optional: nicer routing on top of `http`      |
| **Node.js**              | The runtime: `http`, `net`, `fs` modules      |
| **V8**                   | Executes JavaScript                           |
| **libuv**                | Asynchronous I/O and the event loop           |
| **OS kernel**            | Processes, memory, sockets, ports             |
| **TCP**                  | Reliable, ordered delivery (Lesson 6, Part 3) |
| **IP**                   | Gets packets to the right computer            |
| **DNS**                  | Turns names into IP addresses                 |
| **Hardware**             | Network card, Wi-Fi, cables                   |

> **Your program runs as a process, executes on the CPU, lives in memory, and
> talks to the network through sockets that the operating system attaches to
> ports.**

---

## 14. Real-world example: how AI chatbots and voice mode talk to servers

### Text chat: an HTTP request whose response arrives in pieces (SSE)

When you send a message to Claude or ChatGPT, the **question** goes as a normal
HTTP request (`POST`). The **answer** comes back on that same request, but as a
**stream**: the server sends the reply **piece by piece** while the model is
still writing it. That format is **Server-Sent Events (SSE)**. Anthropic's API
documents it: set `"stream": true` and the response arrives as server-sent
events.

**Why not just wait and send the complete answer?**

A model writes its answer **one token (a word or part of a word) at a time**,
and a long answer can take **10–30+ seconds** to finish.

```
Without streaming:
0 s   you ask ──► server
      ......... blank screen for 20 seconds .........
20 s  ◄── the whole answer at once

With SSE streaming:
0 s   you ask ──► server
0.5 s ◄── "Sure"
0.6 s ◄── ", here's"
0.7 s ◄── " how"   ... words keep arriving as they're generated ...
20 s  ◄── [done]
```

Same total time, but you **start reading after half a second** instead of
staring at a blank screen. The important metric is **time to first token**. It's the same idea as
**optimistic updates** in Lesson 6: show progress immediately.

**What SSE looks like on the wire:** plain text lines, sent as they're ready,
over one HTTP response that stays open until the answer is done:

```
event: content_block_delta
data: {"delta": {"text": "Sure"}}

event: content_block_delta
data: {"delta": {"text": ", here's"}}

event: message_stop
data: {}
```

**Python analogy:** a **generator** instead of a function that returns a list:

```python
def answer():          # SSE: the caller gets each piece as soon as it's ready
    for token in model.generate():
        yield token
```

### Why SSE and not a WebSocket for chat?

Chat is **request → (long) answer**. You ask once, and only the **server**
talks while it answers, so **one-way streaming is enough**.

|                                                                                      | SSE                                                                      | WebSocket                                                        |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Direction                                                                            | Server → you only (your question is the normal request)                  | Both ways, any time                                              |
| Built on                                                                             | **Plain HTTP**: a normal request with a long response                    | Upgrades HTTP into a separate protocol                           |
| Works with existing infrastructure (load balancers, proxies, auth, logging, retries) | ✅ Everything that handles HTTP already works                            | ⚠️ Needs special support for long-lived connections              |
| Server state                                                                         | Each question is an independent request; any server can answer it        | The server must keep each open connection in memory              |
| Fits                                                                                 | **One question → a streamed answer** (AI chat, live logs, notifications) | **Constant two-way traffic** (our shared editor, games, trading) |

**Rule of thumb:** use the simplest tool that fits the traffic. Chat only
needs a streamed reply, so SSE. Our editor needs **both** people sending
**at any time**, so WebSocket.

### Voice mode: real-time audio, typically WebRTC

Live voice is a different problem. Audio flows **both ways continuously**,
you can **interrupt** the AI mid-sentence, and **delay matters more than
perfection**: a 300 ms gap feels awkward, while a tiny audio glitch is barely
noticed.

That's what **WebRTC** was built for (Lesson 6, Part 3: video calls). It
carries audio over **UDP**, where a late packet is **skipped** instead of
re-sent, plus echo cancellation, noise suppression and network-quality
adaptation built in.

| Product                                         | Transport (from public documentation)                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| OpenAI Realtime API (voice apps for developers) | **WebRTC** (recommended for browsers and phones) or **WebSocket** (for servers)      |
| ChatGPT voice mode                              | Built on **WebRTC** (OpenAI announced a partnership with LiveKit, a WebRTC platform) |
| Claude voice mode                               | Not publicly documented, so we don't know                                            |

**Why UDP is fine for voice but not for text:** this is the TCP vs UDP trade-off
from Lesson 6, Part 3:

|                 | Lost packet means                   | Better to                    |
| --------------- | ----------------------------------- | ---------------------------- |
| **Text edit**   | A missing letter, **forever**       | Wait and re-send (TCP)       |
| **Voice audio** | 20 ms of sound, already in the past | Skip it and keep going (UDP) |

### Summary: picking the transport

| Traffic pattern                        | Transport                    | Examples                                             |
| -------------------------------------- | ---------------------------- | ---------------------------------------------------- |
| Ask once, get one answer               | Plain HTTP request/response  | Loading a web page, most APIs                        |
| Ask once, answer streams back          | **SSE** (over HTTP)          | Claude and ChatGPT text replies                      |
| Both sides send small messages anytime | **WebSocket** (over TCP)     | **Our shared notepad**, chat apps, multiplayer games |
| Real-time audio/video, both ways       | **WebRTC** (mostly over UDP) | Voice mode, video calls                              |

---

## How this connects to our notepad

| Concept here             | Where it shows up                                                      |
| ------------------------ | ---------------------------------------------------------------------- |
| Ports                    | Vite's `5173` in `npm run dev`; our sharing server's `1234` (Lesson 7) |
| Processes without ports  | The notepad's main ↔ renderer use **IPC**, not the network             |
| One port, many clients   | Everyone in a shared note connects to the host's `1234`                |
| `0.0.0.0` vs `localhost` | Why the sharing server must listen on all addresses for Wi-Fi          |
| NAT and firewall         | Why friends outside your Wi-Fi need a tunnel                           |
| HTTP → WebSocket upgrade | How live edits flow (Lesson 6, Part 3)                                 |
