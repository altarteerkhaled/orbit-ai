# Configuration

## Layers

| Layer | Source | Can do |
|---|---|---|
| Default | `config/default.config.json` | Safe starting point. No website is approved. |
| Bridge policy | `/etc/orbit-ai/config.json` | Override defaults |
| Chrome policy | Chrome managed storage | Override defaults, then combined with the bridge policy |
| User | Settings screen | Theme, turning features off, choosing an approved project |

When both company layers exist, the strictest value of each setting wins. The bridge never accepts policy from the extension.

If `/etc/orbit-ai/config.json` is absent, the bridge uses `~/.config/orbit-ai/config.json`, and Settings shows the source as **Development file**. If the administrator file is invalid, not owned by root, or writable by others, everything is locked.

Company files contain only the settings they change. The schema is `config/configuration.schema.json`, and `config/enterprise.config.example.json` is a complete example. Unknown keys are errors.

## Settings

### `features`

| Key | Effect |
|---|---|
| `chat` | Conversations with Claude |
| `elementInspector` | Selecting elements |
| `browserAutomation` | All browser tools |
| `sourceCodeAccess` | Claude can read the project directory and propose changes |
| `sourceCodeEditing` | Claude can apply changes. Also needs `sourceCodeAccess`. |

Reading and proposing share one switch: a proposal is only text in a reply, so it cannot be blocked separately once Claude can read the code.

### `browser`

| Key | Effect |
|---|---|
| `enabled` | Master switch for website access |
| `activeTabOnly` | Actions stop when the user leaves the authorized tab |
| `allowedOrigins`, `blockedOrigins` | Exact origins, or `https://*.example.com` for subdomains. Blocked wins. |
| `allowNavigation`, `allowClick`, `allowTextInput`, `allowScroll`, `allowPageReading` | Individual capabilities |

Clicking a link needs both `allowClick` and `allowNavigation`.

### `dataCollection`

`elementHtml`, `elementText` and `elementCss` control what is collected. `sensitiveDataRedaction` controls pattern-based redaction of text. Field values and sensitive fields are always excluded.

### `approvals`

`browserNavigation`, `browserClick`, `browserTextInput`, `formSubmission` and `sourceCodeChanges` accept `required` or `notRequired`. When an action matches several rules, one `required` is enough. Reading and scrolling need no approval.

### `claude`

| Key | Effect |
|---|---|
| `allowedAuthentication` | `apiKey`, `bedrock`, `vertex`, `foundry`, `gateway`, `claudeSubscription` |
| `allowTerminalSessions` | Terminal Claude Code sessions may request browser access |
| `allowAutoMode` | Users may turn on auto mode for a conversation. Off by default. |
| `sessionTimeoutSeconds` | Idle time before a conversation expires |
| `taskTimeoutSeconds`, `actionTimeoutSeconds`, `approvalTimeoutSeconds` | Time limits |
| `maxBrowserActionsPerTask` | Browser action limit for one message |
| `allowedProjectDirectories` | Single project directories Claude may use |
| `projectRoots` | Parent folders. Every direct subfolder is offered as a project, so new clones appear without a configuration change. Hidden folders, deeper folders and symbolic links are not offered. |
| `projects` | Project preselected for each website. It must also be allowed by one of the two settings above. |

Paths are absolute or start with `~/`.

Each conversation uses one project, chosen in the panel before the first message. Claude cannot reach other projects in the same parent folder. To use another project or clone, start a new conversation.

In auto mode, clicks, text entry, navigation and source code changes run without approval, even where `approvals` says `required`. Form submissions follow `approvals`. Website, project and action limits still apply. Suspicious page content ends auto mode for that task, and every new conversation starts with it off. Terminal sessions cannot use it.

### `privacy`

`persistConversations` keeps recent conversations in Chrome storage and in Claude Code's local history. `maxSavedConversations` limits how many, 3 by default. Older ones are deleted from both places. When saving is off, a conversation ends with the panel.

### `application`

`name`, `primaryColor`, `accentColor` and the default `theme`. The name in Chrome's extension list comes from `default.config.json` at build time.
