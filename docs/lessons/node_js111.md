**Security.** Web browsers run JavaScript inside a strict **sandbox** so that visiting a website cannot silently steal your personal files (like SSH keys, passwords, or documents) or write malware to your hard drive.

### Why browsers restrict file access

When you open a webpage, you are running untrusted code from a remote server. To keep your machine safe, the browser strips away direct access to your operating system.

Browsers _can_ interact with files, but only with **explicit user permission** for each action:

- **Reading:** Only when you manually select a file via an `<input type="file">` dialog or drag-and-drop it onto the page.
- **Writing:** Only by triggering a file download to your Downloads folder (or using the modern File System Access API, which still forces a pop-up asking you to pick a specific file/folder).

A website can never just run `readFile("/Users/you/secrets.txt")` on its own.

### Why use Node.js instead?

Node.js runs **trusted code** directly on your computer or a backend server—just like Python or Java. Because it sits outside the browser sandbox, Node.js exposes the built-in `fs` (File System) module, which bridges JavaScript to your operating system's file APIs via C/C++ bindings and `libuv`.

That lets you automate file work without a human clicking a file picker:

- **Backend servers:** Reading config files, saving uploaded images/PDFs to disk, or writing server logs.
- **Developer & CLI tools:** Compilers (like TypeScript's `tsc`), bundlers, and linters that scan and rewrite hundreds of source files automatically.
- **Data pipelines:** Streaming and transforming large CSV/JSON files directly from disk.

| Environment | File Access                      | Typical Use                          |
| ----------- | -------------------------------- | ------------------------------------ |
| **Browser** | Sandboxed (user must pick files) | Interactive UIs, client-side uploads |
| **Node.js** | Direct OS access (`fs` module)   | Servers, APIs, CLI tools, scripts    |
