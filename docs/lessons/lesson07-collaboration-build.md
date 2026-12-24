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

---

**Next step:** Step 4, the `<textarea>` ↔ Yjs binding: typing becomes Yjs edits,
and the app connects to the relay.
