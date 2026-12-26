# Architecture

```mermaid
flowchart LR
  Page[Webpage] <--> Content[Content script]
  Content <--> Worker[Service worker]
  Panel[Side panel] <--> Worker
  Worker <-->|Native Messaging| Bridge[Local bridge]
  Bridge <-->|Agent SDK| Claude[Claude Code]
  Claude <-->|MCP over stdio| Mcp[Browser MCP server]
  Mcp <-->|Unix socket| Bridge
```

## Responsibilities

| Part | Location | Role |
|---|---|---|
| Side panel | `apps/browser-extension/src/app` | Interface only. Never touches a webpage. |
| Service worker | `apps/browser-extension/src/background` | Connection, tab authorization, second policy check, action execution |
| Content script | `apps/browser-extension/src/content-scripts` | Inspection, redaction and DOM actions, injected only when needed |
| Local bridge | `apps/local-bridge` | Claude sessions, first policy check, approvals, limits |
| MCP server | `apps/browser-mcp` | Exposes eight browser tools and forwards calls to the bridge |
| Shared packages | `packages` | Message schemas, configuration layers, policy rules, error catalog |

## Browser action flow

1. Claude calls a tool. The MCP server forwards it with its session token.
2. The bridge finds the active task, checks the tool against policy and counts the action.
3. The extension describes the live target: tab, document, URL and element.
4. The bridge authorizes that target and asks for approval when policy requires it.
5. The extension resolves the target again. If the document, URL or element changed, the action stops.
6. The extension applies the policy itself and consumes the approval it recorded from the user's click.
7. The page performs the action. Only a confirmed result reaches Claude as success.

## Lifecycle

Chrome starts the bridge when the first side panel opens and stops it when the last one closes. Without an open panel there is nobody to approve actions, so no automation is possible.

Each conversation owns one Claude session, one project at most, and one random token. A task is a single user message. It is bound to the tab that was active when the message was sent, and ends on completion, cancellation or timeout.

Terminal sessions find the bridge through a private file in `$XDG_RUNTIME_DIR/orbit-ai`. The user approves each terminal task before it can use the current tab. If several Chrome profiles have a panel open, terminal sessions use the most recently connected one.

## On the page

While a task uses the page, the content script shows a border, a status bar with a Stop button and a cursor that moves to the element being used. Each selected element gets a numbered icon that opens a small note editor. All of it lives in closed shadow roots, so page scripts cannot read it, and it never changes the page's own elements.

## Technical limitations

- Clicks and text entry are synthetic DOM events. Pages that require trusted input will ignore them. Trusted input needs the Chrome debugger permission, which this project avoids.
- Only the top frame is supported. Content in iframes and closed shadow roots is not read.
- A button that navigates through JavaScript cannot be recognized as a link beforehand. It still needs click approval, and Claude receives an error if the page lands on an unapproved website.
- Chrome host permissions ignore port numbers. The port is enforced by Orbit AI's own policy.
