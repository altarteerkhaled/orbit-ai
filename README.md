# Orbit AI

A company-controlled Chrome side panel that connects approved websites to Claude Code running on the employee's computer.

- Chat with streaming replies
- Select any element on a page and ask Claude about it or change it
- Select several elements, write notes on them in the page and send them together
- See Orbit AI work on the page, with its own cursor and a Stop button
- Tie each conversation to one project or clone, with its Git branch in view
- Reopen the last three chats
- Optional auto mode, available only when company policy allows it
- Get a warning when a page tries to instruct the assistant
- Let Claude read, click, type, scroll and navigate on approved websites
- Company policy enforced separately in the extension and in the local bridge
- User approval for every sensitive action

| Approval | Selected element | Settings |
|---|---|---|
| ![Approval request](docs/images/approval.png) | ![Selected element](docs/images/selected.png) | ![Settings](docs/images/settings.png) |

## Quick start

Requires Linux or Windows 10/11, Chrome 120 or newer, Node.js 20.19 or newer, and Claude Code.

```sh
npm install
npm run build
npm run bridge:install
npm run demo
```

Load `dist/extension` as an unpacked extension, open <http://localhost:4200> and select the Orbit AI icon. Windows support is new and not yet tested on a real Windows computer. See [Set up and update](SETUP.md) for the full steps and how to reload after an update.

## Documentation

- [Set up and update](SETUP.md)
- [Full documentation (PDF)](docs/Orbit-AI-Overview.pdf): features, architecture, security, settings and installation

## Commands

| Command | Purpose |
|---|---|
| `npm run build` | Build the extension, bridge and MCP server into `dist` |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | Full flow in a real browser, with a scripted Claude |
| `npm run check` | Type check, tests and build |
| `npm run demo` | Serve the demo website on port 4200 |
| `npm run bridge:install` / `bridge:uninstall` | Install or remove the bridge for the current user |
| `npm run mcp:register` | Give terminal Claude Code sessions the browser tools |
| `npm run docs` | Rebuild the PDF from `docs/pdf-source` |
