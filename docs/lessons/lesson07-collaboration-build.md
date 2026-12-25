# Lesson 7 — Building real-time collaboration

> Goal: turn Lesson 6's concepts into a working feature. Share a link, and
> two people (app or browser) edit the same note live, on Wi-Fi or over the
> internet through a free tunnel.

Branch: `feat/collaboration`

| Step | What we build                                             |
| ---- | --------------------------------------------------------- |
| 1    | **CRDT playground**: see Yjs merge edits, outside the app |
| 2    | Relay server inside the app's main process                |
| 3    | Menu: Start Sharing / Stop Sharing / Copy Share Link      |
| 4    | `<textarea>` ↔ Yjs binding                                |
| 5    | Browser guest (the web version of our UI)                 |
| 6    | App guest: Join Shared Note…, "2 people editing"          |
| 7    | Internet via Cloudflare Quick Tunnel                      |
| 8    | `.dmg` for friends                                        |

---

## Step 0 — Adding the `yjs` dependency

```
npm install yjs
```

Following our rule (CLAUDE.md: ask before adding a dependency, check its
`peerDependencies`), we checked it first:

|                    |                                                    |
| ------------------ | -------------------------------------------------- |
| Version            | 13.6.33                                            |
| License            | MIT (same as ours)                                 |
| `peerDependencies` | None                                               |
| Pulls in           | `lib0`: a small utility library by the same author |

It goes in **`dependencies`**, not `devDependencies`, because the app needs it
**while running**, not just while building (Lesson 2).

`package-lock.json` also changed. It records the **exact** versions installed
(yjs and lib0), so everyone who runs `npm install` gets the same ones. Always
commit it.

---

## Step 1 — CRDT playground

Before touching the app, we try Yjs in a **tiny standalone script**. It's the
same habit as the Step 0 prototype in Lesson 5: learn the tool in isolation,
where nothing else can go wrong.

File: `docs/lessons/examples/crdt-demo.mjs`. It's a learning example, not app
code, so it lives next to the lessons.

`.mjs` = a JavaScript file that uses `import` (ES modules). Node runs it
directly, with no build step needed.

### Piece 1: two people, one shared text

```js
import * as Y from 'yjs'

const alice = new Y.Doc()
const bob = new Y.Doc()

alice.getText('note').insert(0, 'cat')
Y.applyUpdate(bob, Y.encodeStateAsUpdate(alice))

console.log('alice:', alice.getText('note').toString())
console.log('bob:  ', bob.getText('note').toString())
```

| Line                           | Meaning                                                                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `import * as Y from 'yjs'`     | Load everything Yjs exports under the name `Y`. Python: `import yjs as Y`                                                                                          |
| `new Y.Doc()`                  | A **document**: one person's **copy** (Lesson 6: "everyone has a full copy"). Two `Doc`s = Alice's app and Bob's app, simulated in one script                      |
| `.getText('note')`             | Get the shared **text** named `'note'` inside the document. Every copy must use the **same name** to mean the same text                                            |
| `.insert(0, 'cat')`            | Alice types `cat` at position 0. We use **normal positions**; Yjs gives each character its ID (`A1`, `A2`, `A3` in Lesson 6) internally                            |
| `Y.encodeStateAsUpdate(alice)` | Pack **everything** in Alice's copy into an **update**: a compact binary message (`Uint8Array`, like Python's `bytes`). This is what would travel over the network |
| `Y.applyUpdate(bob, …)`        | Bob's copy **merges** that update. Here we "send" it by just passing it along; in the app, the relay will carry it                                                 |
| `.toString()`                  | Read the visible text (tombstones hidden)                                                                                                                          |

Run it:

```
node docs/lessons/examples/crdt-demo.mjs
```

```
alice: cat
bob:   cat
```

Bob got Alice's text **only** through the update, the same way a friend will
over the network.

### ESLint fix: telling it this file runs in Node

`npm run lint` first failed:

```
'console' is not defined  no-undef
```

ESLint's `no-undef` rule flags variables that are never declared. It
doesn't know **where** a `.mjs` file runs (Node? browser?), so it doesn't
know `console` exists. We tell it, **only for the examples folder**:

```js
// eslint.config.mjs
{ files: ['docs/lessons/examples/**'], languageOptions: { globals: { console: 'readonly' } } },
```

| Part                               | Meaning                                                     |
| ---------------------------------- | ----------------------------------------------------------- |
| `files: [...]`                     | Apply this block only to matching files. `**` = any depth   |
| `globals: { console: 'readonly' }` | "`console` exists here; you may use it but not reassign it" |

Our `.ts` files didn't need this: TypeScript already knows `console`
(from `@types/node` and the DOM types), and typescript-eslint turns `no-undef`
off for `.ts` files, because TypeScript does that check better.

---

### Piece 2: editing at the same time

This is Lesson 6's "cat" conflict (Part 5), now running for real. The full
file:

```js
import * as Y from 'yjs'

const alice = new Y.Doc()
const bob = new Y.Doc()
const text = (doc) => doc.getText('note').toString()
const show = (step) => console.log(step, '→ alice:', text(alice), '| bob:', text(bob))

alice.getText('note').insert(0, 'cat')
Y.applyUpdate(bob, Y.encodeStateAsUpdate(alice))
show('start  ')

alice.getText('note').insert(3, 's')
bob.getText('note').insert(1, 'h')
show('typed  ')

const fromAlice = Y.encodeStateAsUpdate(alice)
const fromBob = Y.encodeStateAsUpdate(bob)
Y.applyUpdate(alice, fromBob)
Y.applyUpdate(bob, fromAlice)
show('synced ')
```

**The two helpers** replace the two `console.log` lines from piece 1, because
we now print three times:

| Line                                    | Meaning                                                                                                                    |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `const text = (doc) => …`               | A small **arrow function**: "given a document, return its visible text". Python: `text = lambda doc: doc.get_text('note')` |
| `const show = (step) => console.log(…)` | Print both copies side by side, labelled with the step name. The spaces in `'start  '` just line up the output             |

**The new part, in three stages:**

| Code                                     | What it simulates                                                                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `alice…insert(3, 's')`                   | Alice adds `s` at the end → her copy: `cats`                                                                                      |
| `bob…insert(1, 'h')`                     | **At the same moment**, Bob adds `h` after `c` → his copy: `chat`. Neither has seen the other's edit yet: they are **concurrent** |
| `fromAlice = encodeStateAsUpdate(alice)` | Alice's app packs her changes to send                                                                                             |
| `fromBob = encodeStateAsUpdate(bob)`     | Bob's app packs his                                                                                                               |
| `applyUpdate(alice, fromBob)`            | Alice receives Bob's `h` **after** her own `s`                                                                                    |
| `applyUpdate(bob, fromAlice)`            | Bob receives Alice's `s` **after** his own `h`: the **opposite order**                                                            |

Run it:

```
node docs/lessons/examples/crdt-demo.mjs
```

```
start   → alice: cat | bob: cat
typed   → alice: cats | bob: chat
synced  → alice: chats | bob: chats
```

**Both copies: `chats`.** ✅ Compare with Lesson 6, Part 5, where naive
positions gave Bob **`chast`**. Here, Alice's `s` was stored as "after `t`", not
"at position 3", so Bob's extra `h` didn't push it into the wrong place.

**What's in each update?** `encodeStateAsUpdate(doc)` packs the **whole**
document, including the `cat` the other person already has. That's fine:
applying something you've already seen does nothing. Yjs recognises the IDs
and skips them. This property is called **idempotent**: applying it twice has
the same effect as applying it once. Python analogy: `my_set.add(x)` twice.

In the app we'll send **only the new change**, which Yjs gives us through the
`doc.on('update', …)` event (Lesson 6, "What is Yjs?"). The whole-document
version is just simpler for a demo.

---

### Piece 3: all three conflict cases

We now want **three** scenarios, each starting fresh from `cat`. Copying the
setup three times would be repetitive, so the steps become **one function**,
called once per scenario. This is a **refactor**: same behavior, better
structure.

```js
import * as Y from 'yjs'

// Alice and Bob both start with "cat", edit at the same moment, then exchange updates.
function demo(name, aliceEdit, bobEdit) {
  const alice = new Y.Doc()
  const bob = new Y.Doc()
  alice.getText('note').insert(0, 'cat')
  Y.applyUpdate(bob, Y.encodeStateAsUpdate(alice))

  aliceEdit(alice.getText('note'))
  bobEdit(bob.getText('note'))
  const typed = `${alice.getText('note')} | ${bob.getText('note')}`

  const fromAlice = Y.encodeStateAsUpdate(alice)
  const fromBob = Y.encodeStateAsUpdate(bob)
  Y.applyUpdate(alice, fromBob)
  Y.applyUpdate(bob, fromAlice)
  console.log(
    `${name}  typed: ${typed}  →  synced: ${alice.getText('note')} | ${bob.getText('note')}`,
  )
}

demo(
  'different spots',
  (text) => text.insert(3, 's'),
  (text) => text.insert(1, 'h'),
)
demo(
  'same spot      ',
  (text) => text.insert(1, 'x'),
  (text) => text.insert(1, 'y'),
)
demo(
  'delete + insert',
  (text) => text.delete(1, 1),
  (text) => text.insert(2, 'r'),
)
```

**New JavaScript ideas:**

| Code                                      | Meaning                                                                                                                     | Python                                                   |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `function demo(name, aliceEdit, bobEdit)` | A normal named function                                                                                                     | `def demo(name, alice_edit, bob_edit):`                  |
| `aliceEdit`, `bobEdit`                    | **Functions passed in as arguments** ("callbacks"): each scenario says _what_ Alice and Bob type, and `demo` decides _when_ | Passing a `lambda` to a function, like `sorted(key=...)` |
| `(text) => text.insert(3, 's')`           | A one-line **arrow function**: "given the text, insert `s` at 3"                                                            | `lambda text: text.insert(3, "s")`                       |
| `` `${a} \| ${b}` ``                      | A **template literal**: a string with values inside `${…}`                                                                  | f-string: `f"{a} \| {b}"`                                |
| `${alice.getText('note')}`                | Inside `${}`, JS converts the value to a string by calling its `toString()`, so we no longer need the `text()` helper       | `f"{obj}"` calls `__str__`                               |
| `const typed = …`                         | Saves "what each person sees **before** syncing" to print later                                                             |                                                          |

The three scenarios are Lesson 6's examples:

| Scenario        | Alice (on her copy)                                                  | Bob (on his copy)                            |
| --------------- | -------------------------------------------------------------------- | -------------------------------------------- |
| different spots | `insert(3, 's')` → `cats`                                            | `insert(1, 'h')` → `chat`                    |
| same spot       | `insert(1, 'x')` → `cxat`                                            | `insert(1, 'y')` → `cyat`: **same position** |
| delete + insert | `delete(1, 1)` (from position 1, delete 1 character: the `a`) → `ct` | `insert(2, 'r')` (after the `a`) → `cart`    |

### Running it three times

```
--- run 1
different spots  typed: cats | chat  →  synced: chats | chats
same spot        typed: cxat | cyat  →  synced: cxyat | cxyat
delete + insert  typed: ct | cart  →  synced: crt | crt
--- run 2
different spots  typed: cats | chat  →  synced: chats | chats
same spot        typed: cxat | cyat  →  synced: cyxat | cyxat
delete + insert  typed: ct | cart  →  synced: crt | crt
--- run 3
...                                                (same spot: cyxat | cyxat)
```

**Every line: both copies identical.** ✅ What each result shows:

| Scenario        | Result                                                  | Lesson 6 concept                                                                                       |
| --------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| different spots | `chats`                                                 | "Insert after X" instead of positions                                                                  |
| same spot       | `cxyat` **or** `cyxat`, but **always the same on both** | **Tie-break rule**                                                                                     |
| delete + insert | `crt`                                                   | **Tombstone**: the deleted `a` stayed as a hidden landmark, so Bob's "after `a`" still found its place |

**Why does "same spot" change between runs?** Lesson 6 used the rule "A goes
before B". In Yjs, the "A" and "B" are each document's **client ID**: a
**random number** picked when you create a `new Y.Doc()`. Every run, Alice and
Bob get new random IDs, so sometimes Alice wins the tie and sometimes Bob does.

That's **correct behavior**. Neither order is "right", since they typed at
the same instant. What matters is that **within a run, everyone agrees**,
and they always do. If you ever saw `cxyat | cyxat`, that would be a bug.

> **Testing lesson:** a single run could have hidden this randomness. When
> behavior can vary, run it several times, or better, make the test check
> the **property** ("both copies are equal") rather than one exact string.
> We'll use this idea for automated tests in M5.

**What's next in Lesson 7:** the playground is done. Step 2 moves this into
the app: a **relay server** in the main process that passes updates between
real copies over **WebSockets**.

---

## Step 2 — The relay server

### Choosing the package (and why the official one didn't fit)

The plan was to use `@y/websocket-server`, the official Yjs relay. Checking it
first (our dependency rule) revealed a problem:

| Check                 | Result                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| Its `yjs` requirement | `^14.0.0-7`: Yjs **14**, which is still a **beta** (`next`/`beta` tags on npm)                     |
| Ours                  | `13.6.33`: the stable `latest`                                                                     |
| Consequence           | Two Yjs copies in one app, a known source of bugs (Yjs even prints a warning when it detects this) |
| Also                  | Pulls in `ws` version 6 (current: 8)                                                               |

**Lesson:** "the official package" isn't automatically the right one. Check
what it depends on.

So we write our own relay: exactly the **dumb relay** from Lesson 6 (it only
forwards messages; it never reads them). Yjs's standard client (`y-websocket`,
Step 4) works through a plain forwarding relay: when someone joins, the
others answer the newcomer's "what do you have?" message, through the relay.

New packages:

| Package                  | Where             | Why there                                                       |
| ------------------------ | ----------------- | --------------------------------------------------------------- |
| `ws` 8.23.4 (MIT)        | `dependencies`    | The app uses it **while running**                               |
| `@types/ws` 8.18.2 (MIT) | `devDependencies` | Only needed for **type-checking** (`ws` is written in plain JS) |

`ws` lists two `peerDependencies` (`bufferutil`, `utf-8-validate`), but its
`peerDependenciesMeta` marks both **optional**: native speed-ups we don't
need.

> **Why `@types/…`?** Many JS packages don't ship TypeScript types. The
> community publishes them separately under `@types/<name>` (the
> **DefinitelyTyped** project). We already use `@types/node` and
> `@types/react`.

### The code

File: `src/main/relay-server.ts`. It runs in the **main process** because it
needs Node's networking (the renderer is a sandboxed web page, Lesson 2).

```ts
import { createServer } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'

// A "dumb" relay: forwards every message to the other people in the same room (the URL path).
// It never reads the messages; each copy's CRDT (Yjs) does the merging.
export function startRelay(port: number) {
  const server = createServer()
  const rooms = new Map<WebSocket, string | undefined>()

  new WebSocketServer({ server }).on('connection', (socket, request) => {
    rooms.set(socket, request.url)
    socket.on('close', () => rooms.delete(socket))
    socket.on('message', (data, isBinary) => {
      for (const [other, room] of rooms) {
        if (other !== socket && room === request.url && other.readyState === WebSocket.OPEN) {
          other.send(data, { binary: isBinary })
        }
      }
    })
  })

  server.listen(port)
  return server
}
```

| Line                                                | Meaning                                                                                                                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `import { createServer } from 'node:http'`          | Node's built-in HTTP server (the [deep dive](deep-dive-ports-and-sockets.md), section 5). `node:` = a built-in module, not from npm                                       |
| `import { WebSocket, WebSocketServer } from 'ws'`   | `WebSocketServer` accepts connections; `WebSocket` is one connection (we use it for the `OPEN` constant)                                                                  |
| The comment                                         | Explains the **why** (the design), not the what, so nobody later "improves" it into a server that parses messages                                                         |
| `export function startRelay(port: number)`          | Main will call this when you click "Start Sharing" (Step 3)                                                                                                               |
| `const server = createServer()`                     | An HTTP server **with no request handler yet**. In Step 5 it will also serve the web page for browser guests, on the **same port**                                        |
| `rooms = new Map<WebSocket, string \| undefined>()` | Who is connected, and to which room. `Map` = Python `dict`, which can use objects as keys. `<WebSocket, string \| undefined>` = key type, value type                      |
| `new WebSocketServer({ server })`                   | Attach WebSocket support **to the HTTP server**. A WebSocket starts as an HTTP request that says `Upgrade: websocket` (Lesson 6, Part 3); `ws` handles that upgrade       |
| `.on('connection', (socket, request) => …)`         | Runs once **per person who connects**. `socket` = their connection, `request` = the initial HTTP request                                                                  |
| `rooms.set(socket, request.url)`                    | The **room** is the URL path: connecting to `ws://host:1234/abc123` means room `/abc123`. Different documents = different paths                                           |
| `socket.on('close', …delete)`                       | When someone leaves (closes the app or tab, or loses the network), forget them                                                                                            |
| `socket.on('message', (data, isBinary) => …)`       | Runs for **every message** this person sends (each Yjs update)                                                                                                            |
| `for (const [other, room] of rooms)`                | Loop over everyone. Python: `for other, room in rooms.items():`                                                                                                           |
| `other !== socket`                                  | …except the sender: they already have their own edit (optimistic update, Lesson 6)                                                                                        |
| `room === request.url`                              | …only people in the **same room** (pub/sub topic, Lesson 6, Part 4)                                                                                                       |
| `other.readyState === WebSocket.OPEN`               | …only connections that are fully open (not still connecting or closing)                                                                                                   |
| `other.send(data, { binary: isBinary })`            | Forward the bytes **unchanged**. Yjs updates are **binary**, so we keep the same type                                                                                     |
| `server.listen(port)`                               | Ask the OS for that port (the deep dive, section 6). With no address given, Node listens on **all** addresses (`::`), so Wi-Fi devices can reach it, not just `localhost` |
| `return server`                                     | So the caller can `server.close()` it later (Stop Sharing)                                                                                                                |

**`for … of` with a `Map` vs. alternatives:** at our scale (a handful of
people), looping over everyone is simplest. A big service would keep a
`Map<room, Set<socket>>` to skip other rooms (Lesson 6, Part 9: scaling).

### Testing it

The relay isn't connected to the app's menu yet (Step 3), so we tested it
**directly** with small throwaway scripts (kept outside the project). Node 26
can run `.ts` files directly by stripping the types.

**Test 1 — rooms and forwarding:** Alice and Bob join `/room-1`, Eve joins
`/room-2`. Alice and Eve each send a message.

```
bob got: hello from alice (room-1)
```

| Check                                                | Result |
| ---------------------------------------------------- | ------ |
| Bob (same room) receives Alice's message             | ✅     |
| Alice doesn't get her own message back               | ✅     |
| Eve (other room) receives nothing from room-1        | ✅     |
| Eve's message reaches nobody (she's alone in room-2) | ✅     |

**Test 2 — real Yjs over the relay:** two `Y.Doc`s, each sending its updates
through a WebSocket. Then the concurrent "cat" edit from Step 1, and a timing
of one edit:

```
alice: chats | bob: chats
one edit alice → relay → bob: 1.89 ms
```

Same result as the playground, but now through a **real network server**. And
~2 ms on the same Mac: that's Lesson 6's "latency" with no Wi-Fi in between.

---

## Step 3 — Start and stop sharing

Three pieces: (1) make the relay **stoppable** and able to **report errors**,
(2) the **sharing logic** (room ID, Wi-Fi address, link), (3) the **menu**.

### Piece 1: a relay you can stop, and that reports errors

The end of `startRelay` changed from `server.listen(port); return server` to:

```ts
const relay = new WebSocketServer({ server })

relay.on('connection', (socket, request) => {
  // ...same as before...
})

return new Promise<() => void>((resolve, reject) => {
  relay.on('error', reject) // ws re-emits the server's errors (e.g. port in use) here
  server.listen(port, () =>
    resolve(() => {
      for (const socket of rooms.keys()) socket.terminate()
      server.close()
    }),
  )
})
```

| Code                                    | Meaning                                                                                                                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `const relay = …`                       | We now keep a name for the WebSocket server, because we need to listen to its errors                                                                                                |
| `new Promise<() => void>(…)`            | `startRelay` now **promises** to give back a **stop function** (`() => void` = "a function with no arguments that returns nothing"). Python: an `async def` that returns a callable |
| `server.listen(port, () => resolve(…))` | Starting to listen takes a moment. The callback runs **once the port is ours**, and only then is the promise fulfilled                                                              |
| `resolve(() => { … })`                  | The value handed back: a function that stops everything                                                                                                                             |
| `socket.terminate()`                    | Disconnect each person immediately                                                                                                                                                  |
| `server.close()`                        | Stop accepting new connections and give the port back to the OS                                                                                                                     |
| `relay.on('error', reject)`             | If starting fails, the promise **fails** with that error (`reject`), so the caller can show a message                                                                               |

**Why a promise?** Before, `startRelay` returned **immediately**, before the
port was actually ours, so a failure couldn't be reported back. Now the caller
can write `await startRelay(1234)` and use `try/catch`, like Python's
`await` + `try/except`.

**Why return a stop function** instead of the server? The caller doesn't need
to know **how** to stop it (terminate sockets, then close the server). It
just calls `stop()`. This is called **encapsulation**: hide the details behind
a simple interface.

#### The bug our test caught

The first version used `server.once('error', reject)`. The test started a
second relay on the same port and the whole process **crashed**:

```
Error: listen EADDRINUSE: address already in use :::1234
Emitted 'error' event on WebSocketServer instance
```

Why: `ws` **re-emits** the HTTP server's errors on the `WebSocketServer`. In
Node, an `'error'` event that **nobody listens to** is thrown, which crashes the
process. In our app that's the **main process**, so the **whole app would
quit** if port 1234 was busy. Listening on `relay` instead fixed it.

> **Lesson:** test the **failure** paths (busy port, disconnects), not just the
> happy path. This bug was invisible until something went wrong.

`EADDRINUSE` is the same error from the deep dive, section 12, when you start a
second server on the same port.

### Piece 2: the sharing logic

New file: `src/main/sharing.ts`. It holds **what** sharing means, separate
from **how** the menu shows it (piece 3).

```ts
import { randomUUID } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { startRelay } from './relay-server'

const port = 1234

export const sharing: { link?: string; stop?: () => void } = {}

export async function startSharing() {
  sharing.stop = await startRelay(port)
  sharing.link = `http://${wifiAddress()}:${port}/#room=${randomUUID()}`
}

export function stopSharing() {
  sharing.stop?.()
  delete sharing.stop
  delete sharing.link
}

// This Mac's address on the local network (e.g. 192.168.1.20), so others on the Wi-Fi can connect.
function wifiAddress() {
  const addresses = Object.values(networkInterfaces()).flat()
  return addresses.find((a) => a?.family === 'IPv4' && !a.internal)?.address ?? 'localhost'
}
```

| Line                                              | Meaning                                                                                                                                                                 |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `randomUUID`                                      | Node's built-in random ID generator, e.g. `3f2b9c1e-7a4d-4e2b-9c1a-5d8e6f7a8b9c`. Python: `uuid.uuid4()`                                                                |
| `networkInterfaces`                               | Lists this computer's network connections (Wi-Fi, Ethernet, loopback…) and their addresses                                                                              |
| `const port = 1234`                               | One place to change the port                                                                                                                                            |
| `sharing: { link?: string; stop?: () => void }`   | The sharing **state**, like `settings` in `menu.ts`. `?` = "may be missing": when not sharing, both are absent                                                          |
| `async function startSharing()`                   | `async` because it `await`s the relay starting. If that fails, the error passes up to the caller                                                                        |
| `sharing.stop = await startRelay(port)`           | Keep the stop function from piece 1                                                                                                                                     |
| `` `http://${…}:${port}/#room=${randomUUID()}` `` | Build the share link (explained below)                                                                                                                                  |
| `sharing.stop?.()`                                | **Optional call**: call `stop` only if it exists. Python: `if stop: stop()`                                                                                             |
| `delete sharing.stop`                             | Remove the property, back to "not sharing". Python: `del d["stop"]`                                                                                                     |
| `Object.values(networkInterfaces()).flat()`       | `networkInterfaces()` returns `{ en0: [addr, addr], lo0: [addr] }`. `.values` → a list of lists; `.flat()` → one list. Python: `[a for lst in d.values() for a in lst]` |
| `a?.family === 'IPv4' && !a.internal`             | The first **IPv4** address (`192.168.x.x` style) that isn't **internal** (loopback `127.0.0.1`)                                                                         |
| `?.address ?? 'localhost'`                        | Its address; or, if there's no network at all, fall back to `localhost`. `??` = "if missing, use this"                                                                  |

#### Anatomy of the share link

```
http://192.168.1.20:1234/#room=3f2b9c1e-7a4d-4e2b-9c1a-5d8e6f7a8b9c
└─┬┘   └─────┬────┘ └─┬┘ └────────────────────┬───────────────────┘
  │          │        │                       └ the ROOM: a random, unguessable ID
  │          │        └ the PORT our relay listens on
  │          └ your Mac's Wi-Fi address (Lesson 6, Part 2)
  └ a normal web link: a browser guest opens it (Step 5)
```

**Why `#room=…` (after a `#`)?** The part after `#` is called the **fragment**
(or hash). Browsers **never send it to the server** in the HTTP request; it
stays in the browser for the page's own code to read. So:

- The server serves the **same page** to every guest (Step 5).
- The page's code reads the room from the fragment and connects its
  WebSocket to `ws://192.168.1.20:1234/<room>`, where the path is the
  room the relay uses (Step 2).

**Why a random UUID?** Anyone who knows the room ID can join (Lesson 6,
Part 8: "the link works like a password"). A UUID has about 2¹²² possible
values, so it's practically impossible to guess.

**Known limitation:** if your Mac has several networks (e.g. Wi-Fi plus a VPN or
Ethernet), `wifiAddress` picks the **first** one, which might not be the one your
friend is on. Fine for now; easy to improve later.

#### Testing pieces 1 + 2

```
link: http://192.168.1.20:1234/#room=3f2b9c1e-7a4d-4e2b-9c1a-5d8e6f7a8b9c
guest connected via Wi-Fi address: ws://192.168.1.20:1234/3f2b9c1e-…
second start on same port → EADDRINUSE
after stop: guest disconnected, link = undefined
restart works: true
```

| Check                                                           | Result |
| --------------------------------------------------------------- | ------ |
| The link uses the real Wi-Fi address                            | ✅     |
| A guest can connect through that address (not just `localhost`) | ✅     |
| A busy port is a **normal error**, not a crash                  | ✅     |
| Stop disconnects guests and clears the link                     | ✅     |
| Sharing can start again after stopping                          | ✅     |

> **Testing note:** plain Node needs file extensions in imports
> (`'./relay-server.ts'`), but our bundler (electron-vite) doesn't, and our code
> omits them like most bundled projects. So the test ran on temporary copies with
> the extension added.

---

### Piece 3: the menu items

Changes in `src/main/menu.ts`. First, the new imports:

```ts
import { BrowserWindow, clipboard, dialog, Menu, type MenuItemConstructorOptions } from 'electron'
import { sharing, startSharing, stopSharing } from './sharing'
```

| Import                               | Used for                                               |
| ------------------------------------ | ------------------------------------------------------ |
| `clipboard`                          | Electron's access to the system clipboard (copy/paste) |
| `dialog`                             | Native dialog boxes; we use the error box              |
| `sharing, startSharing, stopSharing` | Piece 2's state and functions                          |

Then three new functions, placed above `setAppMenu`:

```ts
function copyShareLink() {
  if (sharing.link) clipboard.writeText(sharing.link)
}

async function toggleSharing() {
  if (sharing.link) {
    stopSharing()
  } else {
    try {
      await startSharing()
      copyShareLink()
    } catch (error) {
      dialog.showErrorBox('Could not start sharing', String(error))
    }
  }
  setAppMenu()
}

function sharingItems(): MenuItemConstructorOptions[] {
  return [
    { label: sharing.link ? 'Stop Sharing' : 'Start Sharing', click: toggleSharing },
    { label: 'Copy Share Link', enabled: Boolean(sharing.link), click: copyShareLink },
  ]
}
```

| Code                                              | Meaning                                                                                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `copyShareLink`                                   | Put the link on the clipboard, if we're sharing. Then you can paste it into a message to your friend                                                    |
| `async function toggleSharing()`                  | One menu item that **starts or stops**, depending on the current state. `async` because starting has to `await` the relay                               |
| `if (sharing.link)`                               | "Are we sharing?" A link exists only while sharing (piece 2)                                                                                            |
| `await startSharing(); copyShareLink()`           | Start, then **copy the link automatically**, one click fewer for the common case                                                                        |
| `catch (error) { dialog.showErrorBox(…) }`        | If starting fails (e.g. the port is busy), show a native error box instead of silently doing nothing. Python: `except Exception as error:`              |
| `String(error)`                                   | Turn the error into readable text, e.g. `Error: listen EADDRINUSE: …`                                                                                   |
| `setAppMenu()`                                    | **Rebuild** the menu so labels and enabled states match the new state (Lesson 5, Step 6: menus are built from state)                                    |
| `sharing.link ? 'Stop Sharing' : 'Start Sharing'` | The label flips with the state                                                                                                                          |
| `enabled: Boolean(sharing.link)`                  | "Copy Share Link" is greyed out when there's nothing to copy. `Boolean(x)` turns a value into `true`/`false` (`undefined` → `false`). Python: `bool(x)` |
| `sharingItems()`                                  | A **function returning the items**, like `viewItems()`, so both menus share one definition                                                              |

**Where they appear.** The File menu used to be the built-in `{ role: 'fileMenu' }`.
We replace it with our own, keeping the standard last item:

```ts
{
  label: 'File',
  submenu: [
    ...sharingItems(),
    { type: 'separator' },
    isMac ? { role: 'close' } : { role: 'quit' },
  ],
},
```

`role: 'fileMenu'` contains just **Close Window** on macOS and **Quit** on
Windows/Linux, so we add the matching role ourselves. Every platform keeps its
normal behavior.

And at the end of the right-click menu:

```ts
    ...viewItems(),
    { type: 'separator' },
    ...sharingItems(),
```

This matters because in **Show Over Full-Screen Apps** mode the menu bar is
hidden (Lesson 5, Step 6), so the right-click menu is the only way to reach
sharing.

**Design note: why does `menu.ts` call `setAppMenu()`, not `sharing.ts`?**
`sharing.ts` only knows **what** sharing is. If it imported `menu.ts` while
`menu.ts` imports `sharing.ts`, we'd have a **circular import** (A needs B, B
needs A), which is a classic source of confusing bugs. Keeping the menu code in
`menu.ts` means the dependency goes **one way**: `menu → sharing → relay`.

### Testing in the real app

We launched the built app and drove the **real menu items** through Chrome
DevTools Protocol (as in Lesson 5). The test replaced `clipboard.writeText` and
`dialog.showErrorBox` with recorders, so it didn't overwrite your real
clipboard or pop up dialogs. Addresses and room IDs are masked below.

```
1 launch        File: Start Sharing | Copy Share Link (disabled) | --- | Close Window
2 port busy     click Start → error box: Could not start sharing / Error: listen EADDRINUSE: address already in use :::1234
                File: Start Sharing | Copy Share Link (disabled) | --- | Close Window
3 start         → clipboard: http://<wifi-ip>:1234/#room=<room>
                File: Stop Sharing | Copy Share Link | --- | Close Window
4 guest via link → connected
5 copy link     → clipboard: http://<wifi-ip>:1234/#room=<room>
6 stop          → guest disconnected | File: Start Sharing | Copy Share Link (disabled) | --- | Close Window
7 right-click menu has sharing items → Start Sharing, Copy Share Link
```

| #   | Check                                                       | Result |
| --- | ----------------------------------------------------------- | ------ |
| 1   | Starts not sharing; Copy greyed out; Close Window kept      | ✅     |
| 2   | Busy port: error box, app **keeps running**, menu unchanged | ✅     |
| 3   | Start: link copied automatically, label → Stop Sharing      | ✅     |
| 4   | A guest can connect using the copied link                   | ✅     |
| 5   | Copy Share Link copies the same link                        | ✅     |
| 6   | Stop: guest disconnected, menu back to the start            | ✅     |
| 7   | The right-click menu has the sharing items                  | ✅     |

**Possible later polish:** the error text is technical (`EADDRINUSE`). A
friendlier version would say "Port 1234 is already in use by another app."

### Try it

1. Restart `npm run dev` (main-process change).
2. **File → Start Sharing**. macOS may ask **"Allow incoming network
   connections?"** Click **Allow** (Lesson 6, Part 2: firewall).
3. Paste somewhere: you'll see your share link.
4. **File → Stop Sharing**.

Nothing visible happens to the text yet. The relay is running, but the
editor isn't connected to it. That's Step 4.

> **"The link doesn't open in my browser!"** Expected at this point. Opening
> the link makes the browser send a normal HTTP request ("send me the page"),
> but our server only handles **WebSockets** so far: `createServer()` has **no
> request handler**. The browser connects, waits for an answer that never
> comes, and eventually times out.
>
> ```
> Browser: "GET / — please send the page" ──► relay
> Relay:   (only forwards WebSocket messages) … no answer …
> Browser: loading … timeout
> ```
>
> Step 5 teaches the server to **send the web version of our editor** when a
> browser asks. Then the link opens.

---

## Step 4 — Connecting the editor to Yjs

Three pieces:

1. **The text lives in Yjs**: typing goes into a `Y.Doc` (no network yet).
2. **Connect to the relay** while sharing.
3. **Keep your cursor in place** when someone else's edit arrives.

### The `y-websocket` dependency

| Package         | Role                                                                                          | Version | License | Peer requirement                   |
| --------------- | --------------------------------------------------------------------------------------------- | ------- | ------- | ---------------------------------- |
| `y-websocket`   | Yjs's standard **client** for syncing a `Y.Doc` over a WebSocket. It runs in the **renderer** | 3.1.0   | MIT     | `yjs ^13.5.6` → we have 13.6.33 ✅ |
| ↳ `y-protocols` | The message formats (sync, presence)                                                          | 1.0.7   | MIT     | `yjs ^13.0.0` ✅                   |

Why not write our own client too? It handles the hard parts: **catching up**
when someone joins late, **reconnecting** after Wi-Fi drops, and
**presence** (who's here). These are easy to get subtly wrong. Our dumb relay just
forwards its messages.

We'll use it in piece 2. Piece 1 only uses `yjs`.

### Piece 1: the text lives in Yjs

Until now, the text was React state: `useState('')` in `App.tsx`. To share
it, the **real** text must live in a `Y.Doc`, so Yjs can sync it. React state just
**mirrors** it for display.

```
Before:   textarea ⇄ React state (text)

After:    textarea ──typing──► applyChange ──► Y.Text (the real text) ◄── edits from others (piece 2)
             ▲                                     │
             └────── React state (text) ◄──observe─┘
```

New file `src/renderer/src/useSharedText.ts`:

```ts
import { useEffect, useState } from 'react'
import * as Y from 'yjs'

const doc = new Y.Doc()
const sharedText = doc.getText('note')

// The note's text lives in a Yjs document (so it can be shared); React state mirrors it.
export function useSharedText() {
  const [text, setText] = useState(sharedText.toString())

  useEffect(() => {
    const update = () => setText(sharedText.toString())
    sharedText.observe(update)
    return () => sharedText.unobserve(update)
  }, [])

  return [text, (next: string) => applyChange(sharedText, next)] as const
}

// Turn "the whole new text" into one small Yjs edit: keep the common start and end,
// replace only the middle. Typing "s" at the end of "cat" becomes insert(3, "s").
function applyChange(shared: Y.Text, next: string) {
  const prev = shared.toString()
  let start = 0
  while (start < prev.length && prev[start] === next[start]) start++
  const maxEnd = Math.min(prev.length, next.length) - start
  let end = 0
  while (end < maxEnd && prev.at(-1 - end) === next.at(-1 - end)) end++

  doc.transact(() => {
    shared.delete(start, prev.length - start - end)
    shared.insert(start, next.slice(start, next.length - end))
  })
}
```

#### What's a custom hook?

`useSharedText` is a **custom hook**: our own function that uses React's hooks
(`useState`, `useEffect`) inside. The rules:

- The name starts with **`use`** (React and ESLint rely on this convention).
- It's called from a component, like the built-in hooks.

It **packages** related logic so `App` stays simple. `App` changed by just
**one line**:

```ts
const [text, setText] = useState('') // before
const [text, setText] = useSharedText() // after
```

`Editor` and `StatusBar` **didn't change at all**. They still receive
`text` and `onChange`. That's the payoff of **lifting state up** (Lesson 4):
the text's owner changed, and the children didn't notice.

#### The hook, line by line

| Code                                               | Meaning                                                                                                                      |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `const doc = new Y.Doc()` (outside the function)   | **One** document for the window, created once when the file loads. Inside the function it would be recreated on every render |
| `doc.getText('note')`                              | The shared text. The **same name** `'note'` everyone uses (Step 1)                                                           |
| `useState(sharedText.toString())`                  | React's copy, starting with whatever the document holds                                                                      |
| `sharedText.observe(update)`                       | "Call `update` whenever the text changes", whether we typed it or (piece 2) someone else did                                 |
| `update = () => setText(sharedText.toString())`    | Copy the document's text into React state → re-render                                                                        |
| `return () => sharedText.unobserve(update)`        | **Cleanup** (Lesson 5): stop observing if the component goes away                                                            |
| `[]`                                               | Run this effect **once**, after the first render                                                                             |
| `return [text, (next) => applyChange(…)] as const` | Same shape as `useState`: `[value, setter]`. The "setter" writes **into Yjs**, not into React                                |
| `as const`                                         | Tells TypeScript this is a fixed pair `[string, function]`, not "an array of strings-or-functions"                           |

#### `applyChange`: turning "new text" into a small edit

A `<textarea>`'s `onChange` gives us the **whole new text**, not "what changed".
But Yjs needs **edits** (`insert`/`delete` at a position). Replacing the whole
text on every keystroke would be wrong: with two people typing, each would
erase the other's work (that's **last-write-wins**, Lesson 6).

So we **compare** old and new text:

```
prev:  c a t         next:  c h a t
       ↑ same start (1)          same end (2): "at"
       → the middle changed: delete 0 characters, insert "h" at position 1
```

| Code                                                         | Meaning                                                                                         |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `while (… prev[start] === next[start]) start++`              | Count matching characters **from the start**                                                    |
| `maxEnd = Math.min(…) - start`                               | The end-matching can't overlap the start-matching                                               |
| `while (… prev.at(-1 - end) === next.at(-1 - end)) end++`    | Count matching characters **from the end**. `.at(-1)` = last character, like Python's `s[-1]`   |
| `shared.delete(start, prev.length - start - end)`            | Remove the old middle (often 0 characters, when you're just typing)                             |
| `shared.insert(start, next.slice(start, next.length - end))` | Insert the new middle (often 1 character). `slice` = Python `s[a:b]`                            |
| `doc.transact(() => { … })`                                  | Group delete + insert into **one** change: observers fire once, and it's sent as **one** update |

This is a simple **diff**. It works because a keystroke, paste, cut or delete
changes **one contiguous region**.

**Unit test** (each case starts from the previous text; `delta` = the edit Yjs recorded):

```
✓ "cat"                  [{"insert":"cat"}]
✓ "cats"                 [{"retain":3},{"insert":"s"}]
✓ "chats"                [{"retain":1},{"insert":"h"}]
✓ "chts"                 [{"retain":2},{"delete":1}]
✓ "chatts"               [{"retain":2},{"insert":"at"}]
✓ "hello there world"    [{"retain":6},{"insert":"there "}]
✓ ""                     [{"delete":17}]
✓ "aaaa"                 [{"retain":3},{"insert":"a"}]
✓ "line1\nline2\n"       [{"retain":11},{"insert":"\n"}]
… 13 cases, ALL OK
```

`retain: 3` = "skip 3 characters". Every edit is the **smallest** possible.

**In the real app** (typing driven through DevTools):

```
typed c,a,t   → "cat"   cursor=3  status="Lines: 1 · Characters: 3"
typed h at 1  → "chat"  cursor=2  status="Lines: 1 · Characters: 4"
backspace     → "cat"   cursor=1  status="Lines: 1 · Characters: 3"
```

The app behaves exactly as before. That's the goal of this piece:
**same behavior, new foundation**.

> **Known limitation (M5):** JavaScript strings count emoji as **2** units
> (Lesson 4's `'😀'.length === 2`). If two different emoji share their first
> unit, `applyChange` could split one in half. The text still ends up right
> locally, but it's an edge case worth a test later.

---

### Piece 2: connecting to the relay while sharing

The share link is created in **main** (Step 3), but the Yjs document lives in
the **renderer**. So main must **tell** the renderer. It's the same three-layer
path as the opacity slider (Lesson 5), but in the **other direction**:

```
Lesson 5 (opacity):  renderer ──ipcRenderer.send──► preload ──► main      "set opacity to 0.5"
Now (sharing):       main ──webContents.send──► preload ──► renderer      "the share link is …"
```

#### 1. Main sends the link (`src/main/menu.ts`)

```ts
async function toggleSharing(window: BrowserWindow) {
  // ...start or stop, as before...
  window.webContents.send('sharing:changed', sharing.link ?? null)
  setAppMenu()
}

// in sharingItems():
{ label: sharing.link ? 'Stop Sharing' : 'Start Sharing', click: onWindow(toggleSharing) },
```

| Code                                            | Meaning                                                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `toggleSharing(window: BrowserWindow)`          | It now needs **which window** to tell                                                                               |
| `onWindow(toggleSharing)`                       | Our Lesson 5 helper: passes the clicked window, after checking it's a real `BrowserWindow`                          |
| `window.webContents.send('sharing:changed', …)` | Send a message on the channel `'sharing:changed'` to that window's page. `webContents` = the page inside the window |
| `sharing.link ?? null`                          | The link, or `null` when sharing stopped (`undefined` isn't a nice value to send)                                   |

#### 2. The API type (`src/shared/api.ts`)

```ts
export type Api = {
  setOpacity: (opacity: number) => void
  // Calls back with the share link when sharing starts, or null when it stops. Returns "unsubscribe".
  onSharingChanged: (callback: (link: string | null) => void) => () => void
}
```

Read the type from left to right: `onSharingChanged` takes a **callback**
(a function that receives `link`), and **returns** a function (`() => void`)
that stops listening. Python: `unsubscribe = api.on_sharing_changed(callback)`.

#### 3. The preload passes it through (`src/preload/index.ts`)

```ts
onSharingChanged: (callback) => {
  const listener = (_event: IpcRendererEvent, link: string | null) => callback(link)
  ipcRenderer.on('sharing:changed', listener)
  return () => ipcRenderer.removeListener('sharing:changed', listener)
},
```

| Code                                          | Meaning                                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------------------- |
| `ipcRenderer.on('sharing:changed', listener)` | Listen for main's messages on that channel                                            |
| `(_event, link) => callback(link)`            | Electron calls listeners with `(event, ...data)`. We pass **only** `link` to the page |
| `return () => ipcRenderer.removeListener(…)`  | The "unsubscribe" function                                                            |

**Security: why not pass `event` along?** The event object includes
`event.sender`, which gives access to the **raw `ipcRenderer`**: the page could
then send **any** message to main. Electron's security guide specifically warns
about this. Our **least privilege** rule (Lesson 5) says to expose only the data.

#### 4. App keeps the link in state (`App.tsx`)

```ts
const [shareLink, setShareLink] = useState<string | null>(null)
const [text, setText] = useSharedText(shareLink)

useEffect(() => window.api.onSharingChanged(setShareLink), [])
```

| Code                                                             | Meaning                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useState<string \| null>(null)`                                 | The current link; `null` = not sharing                                                                                                                                                                                                                     |
| `useSharedText(shareLink)`                                       | The hook now gets the link as an **argument**                                                                                                                                                                                                              |
| `useEffect(() => window.api.onSharingChanged(setShareLink), [])` | On first render, subscribe: every message from main calls `setShareLink`. The **return value** of `onSharingChanged` is the unsubscribe function, and an effect's return value is its **cleanup**, so React unsubscribes automatically. One line does both |

#### 5. The hook connects while there's a link (`useSharedText.ts`)

```ts
import { WebsocketProvider } from 'y-websocket'

export function useSharedText(shareLink: string | null) {
  // ...
  useEffect(() => {
    if (!shareLink) return
    const { host, hash } = new URL(shareLink)
    const room = new URLSearchParams(hash.slice(1)).get('room') ?? ''
    const provider = new WebsocketProvider(`ws://${host}`, room, doc)
    return () => provider.destroy()
  }, [shareLink])
  // ...
}
```

| Code                                               | Meaning                                                                                                                                                                            |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[shareLink]`                                      | Re-run this effect whenever the link **changes** (start → link, stop → `null`)                                                                                                     |
| `if (!shareLink) return`                           | Not sharing → do nothing                                                                                                                                                           |
| `new URL(shareLink)`                               | Parse the link into parts. Python: `urllib.parse.urlparse`                                                                                                                         |
| `{ host, hash }`                                   | **Destructuring**: take two properties out of the object. `host` = `192.168.1.20:1234`, `hash` = `#room=3f2b…`                                                                     |
| `hash.slice(1)`                                    | Drop the leading `#` → `room=3f2b…`                                                                                                                                                |
| `new URLSearchParams(…).get('room')`               | Read `room` from `key=value` text. Python: `parse_qs(...)["room"]`                                                                                                                 |
| `?? ''`                                            | If somehow missing, use an empty room name                                                                                                                                         |
| `new WebsocketProvider(`ws://${host}`, room, doc)` | **The connection.** It opens `ws://192.168.1.20:1234/<room>` (the relay's room = URL path, Step 2), sends every local change, applies everyone else's, and catches up when joining |
| `return () => provider.destroy()`                  | Cleanup: when sharing stops (the link changes to `null`), disconnect                                                                                                               |

> **Why does the host connect to its own Wi-Fi address**, not `localhost`?
> Both would work. Using the link means the host and guests (Steps 5–6)
> connect the **same way**, from the same code.

#### 6. Allowing WebSocket connections (CSP, `src/renderer/index.html`)

```
default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:
```

| Directive      | Meaning                                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `connect-src`  | Where the page may open **network connections** (fetch, WebSocket). Without it, `default-src 'self'` applies, and the relay's address isn't "self" |
| `'self'`       | Still allowed: the page's own origin                                                                                                               |
| `ws:` / `wss:` | WebSocket connections, plain or encrypted (`wss:` is for the tunnel in Step 7)                                                                     |

Scripts are still `'self'` only, as CLAUDE.md requires. This only allows the page
to **send and receive data**, not to load code.

### The bug the test caught: lost edits

We tested with the **app as host** and a **guest**: a small Node program
using the same `y-websocket` client, playing the friend. In the first run,
everything worked except one case:

```
6 both type at the same time → host "hello [host] from guest!" | guest "hello [host] from guest!"
```

The guest had typed `>> ` at the start, and **it vanished from both copies**.
Both copies agree, so the CRDT did its job, but an edit was **lost**.

**Cause: a timing gap in our code.** When a remote edit arrives, `observe`
calls `setText`, and React **schedules** a re-render for a moment later. If
you type in that gap:

```
1. guest's ">> " arrives     → Y.Text = ">> hello from guest!"
                               textarea still shows "hello from guest!" (React hasn't re-rendered yet)
2. you type " [host]"        → textarea: "hello [host] from guest!"
3. applyChange compares:       prev (Y.Text) ">> hello from guest!"
                               next (textarea) "hello [host] from guest!"
                             → "you deleted '>> '" → sent to everyone ❌
```

`applyChange` assumes the textarea showed the **current** Yjs text when you
typed. The gap broke that assumption.

**Fix:** update the textarea **immediately** when the text changes:

```ts
import { flushSync } from 'react-dom'

// flushSync: show others' edits in the textarea immediately, before your next keystroke.
// Otherwise applyChange would compare against stale text and erase their edit.
const update = () => flushSync(() => setText(sharedText.toString()))
```

`flushSync(fn)` = "run `fn` and **re-render right now**, before returning".
Normally React batches updates for speed; here **correctness** needs the
screen to be current before the next keystroke can happen. The React docs call
`flushSync` an escape hatch for exactly this kind of case: syncing with
something outside React.

**After the fix**, plus a stress test of **30 rounds** of both sides typing at
the same moment:

```
1 host typed before sharing   → "hello"
2 Start Sharing               → http://<wifi-ip>:1234/#room=<room>
3 guest joins, catches up     → "hello"
4 guest types                 → host shows "hello from guest"
5 host types "!"              → guest has "hello from guest!"
6 both type at the same time  → host ">> he [host]llo from guest!" | guest ">> he [host]llo from guest!"
6b 30 rounds both typing at once → identical: true | guest g kept: 30 / 30 | host h kept: 30 / 30
7 one keystroke host → guest  → 3.3 ms (incl. test overhead)
8 Stop Sharing                → guest status: disconnected | host keeps text: "ggg…>> he [host]llo from guest!hhh…#"
```

| #     | Check                                                         | Result                                              |
| ----- | ------------------------------------------------------------- | --------------------------------------------------- |
| 1–3   | Text typed **before** sharing reaches a guest who joins later | ✅ (y-websocket's catch-up, through our dumb relay) |
| 4–5   | Edits flow both ways                                          | ✅                                                  |
| 6, 6b | Simultaneous typing: identical copies, **no lost letters**    | ✅                                                  |
| 7     | Latency                                                       | ~3 ms                                               |
| 8     | Stop disconnects the guest; the host keeps the text           | ✅                                                  |

**Still wrong, on purpose, for piece 3:** in step 6, `[host]` was meant to go
right after `hello` (position 5), but the guest's `>> ` arrived first and
shifted the text by 3. In real use, that's **your cursor staying at the
same number** while a friend types before it. The cursor should move along with
your text.

---

### Piece 3: keeping your cursor in place

**The problem.** A textarea's cursor is just **two numbers**: `selectionStart`
and `selectionEnd` (equal when nothing is selected). When a friend types
**before** your cursor, your text moves right, but those numbers don't:

```
You:     hello| world          cursor = 5
Friend inserts ">> " at 0
Wrong:   >> he|llo world       cursor still 5 → now inside "hello"
Right:   >> hello| world       cursor should become 8
```

And when React sets a new `value` on a textarea, the browser moves the cursor
to the **end**, which is even worse. So after every remote edit we must
**put the cursor back, shifted by what changed before it**.

This is Lesson 6's **OT** idea (transform a position against a concurrent
edit), in miniature, for the cursor only. The text itself is still merged by
the CRDT.

#### Change 1: the hook keeps a ref to the textarea

```ts
const editorRef = useRef<HTMLTextAreaElement>(null)
// ...
return [text, (next: string) => applyChange(sharedText, next), editorRef] as const
```

A **ref** (Lesson 5, `BackgroundPicker`) gives direct access to the real DOM
element, here so we can read and set its cursor. The hook now returns **three**
things, and `App` passes the ref to the editor:

```tsx
const [text, setText, editorRef] = useSharedText(shareLink)
// ...
<Editor ref={editorRef} text={text} onChange={setText} />
```

#### Change 2: `Editor` accepts a `ref`

```tsx
import type { Ref } from 'react'

type EditorProps = {
  text: string
  onChange: (text: string) => void
  ref?: Ref<HTMLTextAreaElement>
}

export function Editor({ text, onChange, ref }: EditorProps) {
  return (
    <textarea
      ref={ref}
      // ...same as before...
    />
  )
}
```

| Code                             | Meaning                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| `ref?: Ref<HTMLTextAreaElement>` | An optional prop: "a ref to a textarea". `Ref` is React's type for anything you can pass as `ref` |
| `ref={ref}`                      | Hand it on to the real `<textarea>`                                                               |

> **React 19 change:** `ref` is now a **normal prop** for function components.
> Older React needed a wrapper called `forwardRef`; you'll still see it in older
> code and tutorials.

`Editor` changed for the first time since Lesson 4, but only to **pass a ref
through**. It still doesn't know anything about Yjs.

#### Change 3: save the cursor, update, restore it shifted

```ts
const update = (event: Y.YTextEvent) => {
  const editor = editorRef.current
  const start = editor?.selectionStart ?? 0
  const end = editor?.selectionEnd ?? 0
  // flushSync: show others' edits in the textarea immediately, before your next keystroke.
  // Otherwise applyChange would compare against stale text and erase their edit.
  flushSync(() => setText(sharedText.toString()))
  if (editor && !event.transaction.local) {
    const isSelection = start !== end
    editor.setSelectionRange(
      moveIndex(start, event.delta, isSelection),
      moveIndex(end, event.delta),
    )
  }
}
```

| Code                             | Meaning                                                                                                                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `(event: Y.YTextEvent)`          | `observe` passes an **event** describing the change. We ignored it before                                                                                                                                   |
| `editor?.selectionStart ?? 0`    | Save the cursor **before** updating (the update moves it to the end). `?.` because the ref could be empty before the first render                                                                           |
| `flushSync(…)`                   | Update the textarea now (piece 2)                                                                                                                                                                           |
| `!event.transaction.local`       | Only for **others'** edits. When **you** type, the browser already put your cursor in the right place. `local` is `true` for changes made in this window, `false` for updates that arrived over the network |
| `editor.setSelectionRange(a, b)` | Put the cursor/selection back, at the shifted positions                                                                                                                                                     |
| `isSelection`                    | Whether text is selected (explained below)                                                                                                                                                                  |

#### Change 4: `moveIndex`, computing the shift

```ts
// Where a cursor position ends up after someone else's edit. The delta lists the edit as steps
// over the old text: retain (skip) n, insert "text", delete n. Text inserted exactly at `index`
// goes before it only if `pushedByInsertHere` (used for a selection's start, so it stays outside).
function moveIndex(index: number, delta: Y.YTextEvent['delta'], pushedByInsertHere = false) {
  let pos = 0
  let shift = 0
  for (const op of delta) {
    if (pos > index || (pos === index && !pushedByInsertHere)) break
    if (op.retain) pos += op.retain
    if (typeof op.insert === 'string') shift += op.insert.length
    if (op.delete) {
      shift -= Math.min(op.delete, index - pos)
      pos += op.delete
    }
  }
  return index + shift
}
```

The **delta** (from Step 4, piece 1's test output) describes an edit as steps
walking through the **old** text:

```
[{ retain: 6 }, { insert: "there " }]  = skip 6 characters, then insert "there "
[{ retain: 2 }, { delete: 1 }]         = skip 2, then delete 1
```

`moveIndex` walks those steps until it passes your cursor, adding up how the
text **before** the cursor changed:

| Code                                        | Meaning                                                                                                                                       |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `pos`                                       | How far we've walked in the old text                                                                                                          |
| `shift`                                     | How much the cursor must move (+ right, − left)                                                                                               |
| `if (pos > index …) break`                  | We've passed the cursor: later edits don't affect it                                                                                          |
| `if (op.retain) pos += op.retain`           | Skipping text: walk forward, no shift                                                                                                         |
| `shift += op.insert.length`                 | Text inserted before the cursor → move right by its length                                                                                    |
| `shift -= Math.min(op.delete, index - pos)` | Text deleted before the cursor → move left. `Math.min` handles a delete that **runs past** the cursor: only the part before the cursor counts |
| `typeof op.insert === 'string'`             | Yjs can also insert non-text items; we only count text                                                                                        |
| `Y.YTextEvent['delta']`                     | TypeScript: "the type of the `delta` property of `YTextEvent`", so we don't have to rewrite it                                                |
| `pushedByInsertHere = false`                | A **default parameter**, same as Python's `def f(x, push=False)`                                                                              |

**Walkthrough:** cursor at 5 in `hello| world`, friend's delta
`[{ insert: ">> " }]`:

```
op 1: pos 0 < 5, insert ">> " → shift = 3
end   → 5 + 3 = 8   →   ">> hello| world" ✅
```

#### The edge case: text inserted exactly at the cursor

If the friend inserts **exactly at** your position, should your cursor go
before or after their text? There's no single right answer, but there must be a
**rule**:

| Situation           | Rule                                            | Why                                                                                            |
| ------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Plain cursor        | Stay **before** the inserted text               | Like a tie-break (Lesson 6): pick one and be consistent                                        |
| Selection **start** | Move **after** it (`pushedByInsertHere = true`) | Text inserted at a selection's edge should land **outside** the selection, not get added to it |
| Selection **end**   | Stay **before** it                              | Same reason, other edge                                                                        |

The first test run caught this: with `hello` selected, the friend's `AB` at
position 0 **joined the selection** (`|ABhello|`). Adding the rule fixed it.

### Test results

The app as host, a guest program editing around the host's cursor. `|` marks
the host's cursor or selection:

```
host cursor after "hello"                     → "hello| world"
guest inserts ">> " BEFORE the cursor         → ">> hello| world"
guest inserts "!" AFTER the cursor            → ">> hello| world!"
guest deletes ">> " (before the cursor)       → "hello| world!"
host types "," at its cursor                  → "hello,| world!"
host selects "hello", guest inserts "AB" at 0 → "AB|hello|, world!"
guest deletes "Bhe" (overlaps the selection)  → "A|llo|, world!"
guest inserts "X" exactly AT the cursor       → "Al|Xlo, world!"
guest copy identical to host: true
```

| Check                                                                            | Result |
| -------------------------------------------------------------------------------- | ------ |
| Insert/delete **before** the cursor moves it                                     | ✅     |
| Edit **after** the cursor doesn't                                                | ✅     |
| Your own typing lands at your cursor                                             | ✅     |
| A selection keeps covering the same text, and shrinks when part of it is deleted | ✅     |
| The earlier 30-round stress test still passes (no lost letters)                  | ✅     |

> **Industry note:** Yjs also offers **relative positions**
> (`Y.createRelativePositionFromTypeIndex`), which anchor a cursor to a
> **character ID** instead of a number, the CRDT way. Editor bindings like
> `y-codemirror` use them. Our `moveIndex` is simpler and teaches the idea; for a
> bigger editor, relative positions would be the next step.

---

**Step 4 complete.** The editor is fully connected: typing becomes Yjs edits,
edits sync through the relay, and your cursor stays put.

## Step 5 — The browser guest

Goal: your share link opens in **any browser** (Chrome, Safari, a phone on the
same Wi-Fi) and edits live, with nothing to install.

Two pieces:

1. **The server sends the page.** When a browser asks for `/`, answer with the
   editor's built files.
2. **The editor works without Electron.** No preload means no `window.api`, so
   the editor reads the room from the link itself and hides desktop-only controls.

### Why this is possible at all

Our renderer is **just a web page**: HTML + JS + CSS. `npm run build` puts it in
`out/renderer/`:

```
out/renderer/index.html
out/renderer/assets/index-BZH39IIj.js    ← all our React code + Yjs, bundled into one file
out/renderer/assets/index-B9SLFqxo.css
```

The random-looking part of the names (`BZH39IIj`) is a **content hash**: it
changes whenever the content changes, so browsers never use an old cached copy.

Electron opens these files from disk. A browser can't reach your disk, but it
can download them over HTTP **from our server**. Same files, two ways in:

```
Your app:        Electron ──loads from disk──► out/renderer/index.html
Friend's browser: Chrome ──GET http://192.168.1.20:1234/──► our server ──reads──► out/renderer/index.html
```

### Piece 1: a small file server

New file `src/main/web-server.ts`:

```ts
import { readFile } from 'node:fs/promises'
import type { RequestListener } from 'node:http'
import { extname, join, sep } from 'node:path'

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
}

// Sends the built web version of the editor (out/renderer) to browser guests.
export function serveFiles(root: string): RequestListener {
  return async (request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost')
    const file = join(root, pathname === '/' ? 'index.html' : pathname)
    const type = contentTypes[extname(file)]
    // Only files inside `root`, and only the types we expect: never e.g. "/../main/index.js".
    if (!file.startsWith(root + sep) || !type) return response.writeHead(404).end()
    try {
      const body = await readFile(file) // read first: if it fails, no "200 OK" has been sent yet
      response.writeHead(200, { 'Content-Type': type }).end(body)
    } catch {
      response.writeHead(404).end()
    }
  }
}
```

| Code                                                 | Meaning                                                                                                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `contentTypes`                                       | The **content type** tells the browser what it's receiving. Browsers refuse to run a script that isn't labelled `text/javascript`. `Record<string, string>` = a dict from string to string |
| `serveFiles(root): RequestListener`                  | Returns a **request handler**: a function Node calls for every HTTP request, with `(request, response)`                                                                                    |
| `new URL(request.url ?? '/', 'http://localhost')`    | `request.url` is just the path (`/assets/x.js?v=1`). `URL` needs a full address, so we add a dummy base. We only use the `pathname`, which drops `?query` parts                            |
| `pathname === '/' ? 'index.html' : pathname`         | Asking for the site itself (`/`) means "the main page"                                                                                                                                     |
| `join(root, …)`                                      | Build the file path on disk, e.g. `…/out/renderer/assets/x.js`. `join` also **resolves `..`**                                                                                              |
| `extname(file)`                                      | The extension: `.js`                                                                                                                                                                       |
| `file.startsWith(root + sep)`                        | **Security check**, explained below. `sep` = the path separator (`/` on Mac)                                                                                                               |
| `!type`                                              | Only send the three kinds of file we expect                                                                                                                                                |
| `response.writeHead(404).end()`                      | "Not found", sent immediately. `writeHead` returns the response, so calls can be chained                                                                                                   |
| `await readFile(file)`                               | Read the whole file (`fs/promises` = the `await`-able version)                                                                                                                             |
| `writeHead(200, { 'Content-Type': type }).end(body)` | "OK, here's a JS file", then the bytes                                                                                                                                                     |

#### Security: path traversal

A server that sends files must make sure it only sends the files you
**intended**. The classic attack is **path traversal**: asking for
`/../main/index.js` to climb **out** of the folder:

```
root:      …/out/renderer
request:   /../main/index.js
join:      …/out/main/index.js        ← outside root! (the app's main-process code)
check:     starts with "…/out/renderer/"?  no → 404
```

`join` resolves the `..`, and then `startsWith(root + sep)` checks the result is
still **inside** `root`. Why `+ sep`? Without it, a sibling folder like
`…/out/renderer-secrets` would also "start with" `…/out/renderer`.

The type check adds a second layer: even inside `root`, only `.html`, `.js` and
`.css` are sent. This principle of **only allowing what you expect** is called
an **allowlist**, and it's safer than trying to block every bad case.

#### Wiring it in

The relay takes an optional page handler (`src/main/relay-server.ts`):

```ts
// `onPage` answers normal web requests (e.g. a browser opening the share link).
export function startRelay(port: number, onPage?: RequestListener) {
  const server = createServer(onPage)
```

`createServer(handler)` calls `handler` for normal requests. WebSocket upgrade
requests go to the `WebSocketServer` instead. **One port, two jobs** (Lesson 6,
Part 10).

And sharing passes the file server (`src/main/sharing.ts`):

```ts
sharing.stop = await startRelay(port, serveFiles(join(__dirname, '../renderer')))
```

`__dirname` = the folder of the running main code (`out/main`), so
`../renderer` = `out/renderer`. The relay file stays a **dumb relay**; serving
files is a separate concern in a separate file.

### Piece 2: the editor without Electron

#### `window.api` may be missing (`env.d.ts`)

```ts
api?: Api // only in the desktop app (from the preload); missing in a browser
```

The `?` makes TypeScript **force** us to handle the missing case everywhere we
use `window.api`. The compiler finds every place that would crash in a
browser.

#### `App.tsx`

```tsx
// In the app, main tells us the link when sharing starts. In a browser, we were opened via the link.
const [shareLink, setShareLink] = useState(window.api ? null : location.href)

useEffect(() => window.api?.onSharingChanged(setShareLink), [])

function changeOpacity(value: number) {
  setOpacity(value)
  window.api?.setOpacity(value)
}

{
  window.api && <OpacitySlider value={opacity} onChange={changeOpacity} />
}
```

| Code                                  | Meaning                                                                                                                                            |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `window.api ? null : location.href`   | In the app: not sharing yet (`null`). In a browser: **the page's own address is the share link** (`http://…:1234/#room=…`), so start connected     |
| `window.api?.onSharingChanged(…)`     | `?.` = only if `api` exists. In a browser this does nothing (and returns `undefined`, so no cleanup)                                               |
| `{window.api && <OpacitySlider … />}` | **Conditional rendering**: if the left side is false, React renders nothing. Window opacity is a desktop-window feature; a browser tab can't do it |

#### `useSharedText.ts`

```ts
const { protocol, host, hash } = new URL(shareLink)
const room = new URLSearchParams(hash.slice(1)).get('room')
if (!room) return
const server = `${protocol === 'https:' ? 'wss' : 'ws'}://${host}` // encrypted page → encrypted socket
const provider = new WebsocketProvider(server, room, doc)
```

| Change                                 | Why                                                                                                                                                       |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `if (!room) return`                    | Someone opening `http://…:1234/` **without** `#room=` gets a plain local notepad instead of joining a room called ""                                      |
| `protocol === 'https:' ? 'wss' : 'ws'` | A page loaded over **https** (the tunnel, Step 7) may only open **encrypted** `wss://` sockets; browsers block "mixed content". Ready now, used in Step 7 |

#### Things that just work

- **The CSP**: `connect-src 'self' ws: wss:` from Step 4 applies in the browser too
  (the same `index.html`).
- **The script tag** in `index.html` is `./assets/…`, a **relative** path, which
  works both from disk (Electron) and from our server (`/assets/…`).
- **The background color menu** doesn't exist in a browser (no app menu), so
  `BackgroundPicker` never receives its event, which is harmless.

### The bug the test caught: headers before the file

The first version had this one-liner:

```ts
response.writeHead(200, { 'Content-Type': type }).end(await readFile(file))
```

Opening the page worked, but **every missing file hung** the browser. Running the
server alone in Node showed why:

```
Error [ERR_HTTP_HEADERS_SENT]: Cannot write headers after they are sent to the client
```

**Order of evaluation:** JavaScript runs `writeHead(200)` **first**, then
evaluates `.end(…)`'s argument, `await readFile(file)`. For a missing file:
`200 OK` is already set → `readFile` fails → the `catch` tries `writeHead(404)`
→ **not allowed**, the error escapes, and the request is never finished. (In
plain Node, that escaped error even **crashed the whole process**.)

**Fix:** read first, answer second:

```ts
const body = await readFile(file) // read first: if it fails, no "200 OK" has been sent yet
response.writeHead(200, { 'Content-Type': type }).end(body)
```

> **Lesson:** an HTTP response is a **one-way street**: once the status line is
> decided, you can't take it back. Do everything that can fail **before**
> committing to `200`.

### Testing

The **app** hosted; **headless Chrome** (Chrome with no visible window,
controlled by a script, with a temporary profile) opened the share link as the
friend.

Note that `curl` and `fetch` **clean up** `../` in URLs before sending them, so
they can't test traversal. The test sent raw paths, as an attacker would:

```
1 Start Sharing                    → http://<wifi-ip>:1234/#room=<room>
2 GET /                            → 200 text/html; charset=utf-8
2 GET /assets/index-BZH39IIj.js    → 200 text/javascript; charset=utf-8
2 GET /../main/index.js            → 404
2 GET /%2e%2e/main/index.js        → 404
2 GET /..%2fmain%2findex.js        → 404
2 GET /assets/../../main/index.js  → 404
2 GET /../../package.json          → 404
2 GET /missing.js                  → 404
2 GET /index.html?x=1              → 200 text/html; charset=utf-8
3 browser opens link, catches up   → "hello from the app"
4 browser: opacity slider shown?   → false | app shows it: true
5 browser types                    → app shows "hello from the app + browser"
6 app types                        → browser shows "hello from the app + browser + app"
7 20 rounds both typing            → identical: true, all 20 letters from each side kept
8 browser errors (CSP etc.)        → none
```

`%2e` is `.` and `%2f` is `/` in **URL encoding**: attackers use them to
sneak past naive checks. All five traversal attempts were refused.

### Try it

1. Run **`npm run build`** once. In dev mode, the server sends the files from
   the **last build** (`out/renderer`), not Vite's live version. (`npm start`
   builds and runs the app in one go.)
2. Restart the app, then **File → Start Sharing**.
3. Paste the link into **Chrome or Safari**, or send it to a **phone on the
   same Wi-Fi**.
4. Type in either one. 🎉

> **Dev-mode caveat:** after changing renderer code, browser guests see the
> change only after the next `npm run build`. The app window itself still
> hot-reloads as usual.

---

**Step 5 complete.** The share link opens in any browser on your network.

## Step 6 — The app guest

Two pieces: (1) **join** a share link from the app, (2) **"2 people editing"**
in the status bar.

### Piece 1: Join Shared Note from Clipboard

#### Design decisions

**Join opens a new window.** If your current note joined the room directly,
Yjs would correctly **merge both texts**: your note plus your friend's, mixed
into one. Notes aren't saved to files yet (M3), so overwriting yours
would lose it. **One window per document** is the standard desktop pattern
(think of each document window in a word processor): your note stays
untouched, and **closing the joined window leaves the room**.

**The link comes from the clipboard.** Electron has no built-in text prompt
(`window.prompt()` isn't supported), so the alternatives were building an input
box, or reading what you've copied. Since you'll **copy** the link from a chat
message anyway, "Join Shared Note from Clipboard" is one click, with no extra UI.

#### Moving window code into `src/main/window.ts`

Joining needs to **create windows** from `menu.ts`. But window creation lived in
`index.ts`, and the window needs `settings` from `menu.ts`, and `menu.ts`
would need the window code: a **circular import** (Step 3). So both move into
a new file that depends on neither:

```ts
import { join } from 'node:path'
import { BrowserWindow } from 'electron'

export const settings = { floatOnTop: true, overFullScreen: false }

// A note window. With `joinLink`, it opens that shared note instead of a note of its own.
export function createWindow(joinLink?: string) {
  const window = new BrowserWindow({
    width: 800,
    height: 600,
    alwaysOnTop: settings.floatOnTop,
    webPreferences: { preload: join(__dirname, '../preload/index.js') },
  })
  const search = joinLink ? `?join=${encodeURIComponent(joinLink)}` : ''
  const devServerUrl = process.env.ELECTRON_RENDERER_URL

  if (devServerUrl) window.loadURL(devServerUrl + search)
  else window.loadFile(join(__dirname, '../renderer/index.html'), { search })
}
```

| Code                                          | Meaning                                                                                                                                                                                             |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settings`                                    | Moved here unchanged. `menu.ts` now imports it from `./window`                                                                                                                                      |
| `joinLink?: string`                           | Optional: no link = your own note (the first window)                                                                                                                                                |
| `` `?join=${encodeURIComponent(joinLink)}` `` | Pass the link to the page as a **query parameter**. `encodeURIComponent` escapes characters like `:`, `/`, `#` so the link fits **inside** another URL. Python: `urllib.parse.quote(link, safe="")` |
| `loadURL(devServerUrl + search)`              | Dev: `http://localhost:5173/?join=…`                                                                                                                                                                |
| `loadFile(…, { search })`                     | Built app: `file://…/index.html?join=…`. Electron adds the query to the file URL                                                                                                                    |

The dependency arrows now go one way: `index → menu → window` and `index → window`.

**`index.ts`** shrinks to the app's startup:

```ts
app.on('browser-window-created', (_event, window) => {
  window.webContents.on('context-menu', () => showContextMenu(window))
})

app.whenReady().then(() => {
  setAppMenu()
  createWindow()
})
```

`'browser-window-created'` fires for **every** new window, so joined windows
get the right-click menu automatically, without `window.ts` needing to know
about menus.

#### The menu item (`src/main/menu.ts`)

```ts
// A share link is an http(s) address with "#room=…". Anything else (e.g. a file:// path) is refused.
function parseShareLink(text: string) {
  const url = URL.parse(text.trim())
  const room = url && new URLSearchParams(url.hash.slice(1)).get('room')
  return url && room && ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
}

async function joinFromClipboard() {
  const link = parseShareLink(await clipboard.readText())
  if (!link)
    return dialog.showErrorBox('No share link on the clipboard', 'Copy a share link first.')
  createWindow(link)
}
```

| Code                                         | Meaning                                                                                                                                                |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `URL.parse(text.trim())`                     | Parse the text as a URL, or return `null` if it isn't one (unlike `new URL`, which **throws**). `trim()` removes stray spaces or newlines from copying |
| `url && …get('room')`                        | Only look for a room if it parsed                                                                                                                      |
| `['http:', 'https:'].includes(url.protocol)` | An **allowlist** again (Step 5): only web addresses. Python: `url.scheme in ("http", "https")`                                                         |
| `url.href`                                   | The cleaned-up full link                                                                                                                               |
| `await clipboard.readText()`                 | Read what you copied. **Async in Electron 45** (see below)                                                                                             |
| `return dialog.showErrorBox(…)`              | Explain instead of doing nothing                                                                                                                       |

**Why validate in main?** The clipboard can contain **anything**. Opening a
window from unchecked text is how bugs, and attacks, start: `file://` paths or
`javascript:` links. Same principle as the opacity IPC (Lesson 5): **check
untrusted input at the boundary**.

**TypeScript caught an API change.** The first version used
`clipboard.readText()` without `await`, and `tsc` reported:

```
Argument of type 'Promise<string>' is not assignable to parameter of type 'string'.
```

In **Electron 45**, `clipboard.readText()` and `writeText()` return
**promises** (matching the browser's `navigator.clipboard`). Many tutorials show
the old synchronous version. The type checker told us before anything ran.

#### Which window gets told about sharing?

With several windows, "the window you clicked Start Sharing in" and "the
window you clicked **Stop** Sharing in" can differ. So main remembers the
sharing window:

```ts
let sharedWindow: BrowserWindow | undefined // the window whose note is being shared

// in toggleSharing, after a successful start:
sharedWindow = window

// after starting or stopping:
if (sharedWindow && !sharedWindow.isDestroyed()) {
  sharedWindow.webContents.send('sharing:changed', sharing.link ?? null)
}
```

`isDestroyed()` guards against sending to a window that has been **closed**
since; that would throw.

#### The page reads `?join=` (`App.tsx`)

```tsx
// In the app: a joined window gets the link as ?join=…, and main sends it when you start sharing.
// In a browser, we were opened via the link itself.
const [shareLink, setShareLink] = useState(
  window.api ? new URLSearchParams(location.search).get('join') : location.href,
)
```

`location.search` = the `?join=…` part. `.get('join')` decodes it back to the
link, or returns `null` (= your own note, not sharing) in a normal window.
Everything else, including connecting, the cursor and catching up, is the same
code as before.

#### Test

```
File menu: Start Sharing | Copy Share Link | Join Shared Note from Clipboard | --- | Close Window
join with clipboard ""                            → No share link on the clipboard | windows: 1
join with clipboard "hello"                       → No share link on the clipboard | windows: 1
join with clipboard "http://example.com/no-room"  → No share link on the clipboard | windows: 1
join with clipboard "file:///etc/passwd#room=x"   → No share link on the clipboard | windows: 1
join with clipboard "javascript:alert(1)#room=x"  → No share link on the clipboard | windows: 1
Start Sharing in window 1                    → link http://<wifi-ip>:1234/#room=<room>
join with the real link                      → ok | windows: 2
window 2 (joined) shows                      → "my own note"
window 1 then shows                          → "my own note + typed in window 2"
window 2 then shows                          → "my own note + typed in window 2 + window 1"
Stop Sharing, window 2 types                 → window 1: "…+ window 1" | window 2: "…+ window 1 (offline)"
```

| Check                                                                  | Result |
| ---------------------------------------------------------------------- | ------ |
| Invalid or dangerous clipboard contents are refused, no window opens   | ✅     |
| A real link opens a **new** window that catches up                     | ✅     |
| Edits flow both ways between windows                                   | ✅     |
| After Stop Sharing, the joined window keeps its copy and works offline | ✅     |

### Try it

On **two Macs** on the same Wi-Fi (or one Mac, two windows):

1. Mac A: **File → Start Sharing** (the link is copied).
2. Send the link to Mac B (chat, AirDrop…), and **copy** it there.
3. Mac B: **File → Join Shared Note from Clipboard**.

---

**Next piece:** "2 people editing" in the status bar.
