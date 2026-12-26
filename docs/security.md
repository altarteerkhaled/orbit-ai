# Security

## Data that leaves the computer

Claude Code runs locally, but the model does not. The configured AI provider receives:

- User messages
- The selected element's context, as limited by `dataCollection`
- The approved page's URL without query string, title, visible text and element labels, when Claude reads it
- Notes on elements, with the context of each element
- Project files Claude reads, when source code access is on

## Controls

| Risk | Control |
|---|---|
| Unapproved websites | Exact origin checks in the bridge and the extension, plus Chrome's own per-site permission |
| Instructions hidden in pages | Page content is marked as untrusted, and Claude is told to refuse and report such instructions. Known phrases are also detected in code: the user sees a warning, and every change in that task needs approval even where policy does not ask for it. |
| Approval of one thing, execution of another | An approval is used once, expires, and is tied to its task, document, URL and element |
| Misleading button text | Form submissions and links are recognized from page structure |
| Bypassing a disabled feature | Checked at execution in both processes, not only hidden in the interface |
| Webpages sending commands | Page scripts cannot reach the extension or the bridge. Inspection ignores simulated events. |
| Other extensions | Chrome starts the bridge only for the listed extension ID, and the bridge checks it again |
| Remote access | No network port. A Unix socket in a directory only the user can open, with a token for each session. |
| Credentials in pages | Passwords, card, token and hidden fields are never read or filled. Field values are never collected. Known secret patterns are redacted. |
| Files outside the project | Real paths are checked before each file tool. A conversation reaches one project only. Credential files are refused. No shell or web tools are available. |
| Runaway tasks | Stop button, action limit and timeouts |

The bridge ignores personal and project Claude Code settings, loads only its own MCP server, and never uses a permission bypass mode.

## Known limits

- Notes are typed inside the page. The page cannot read the editor, but its scripts can observe key presses while it is focused. Do not write confidential text in notes, use the panel.
- Auto mode removes the approval step for everything except form submissions. A button that changes data without a form, such as a scripted Delete button, runs unasked, and an injected instruction that is not detected could act on approved websites and the chosen project. Allow it only for test sites and projects under version control.
- Detection of hidden instructions uses English phrases. Reworded text, other languages and text in images can pass it. Approvals remain the real protection.
- Saved conversations are stored unencrypted in the Chrome profile and in `~/.claude`.
- Redaction is pattern-based. It cannot recognize every kind of confidential text, such as names or business data. Do not approve websites whose visible content must not reach the AI provider, or turn off `allowPageReading` and `elementText` for them.
- Another program running as the same user can read the terminal token. It still needs the user's approval in the panel.
- The development policy file is writable by the user. Production machines need the administrator file.
- Chrome discards managed values that do not match the schema and reports them in `chrome://policy`. The bridge policy still applies, so deploy both.

## Before a pilot

- Written approval for the extension, the AI provider and the authentication method
- Security review of this document and the enterprise configuration
- Approved websites reviewed for data classification
- Extension signed and distributed through the company channel
