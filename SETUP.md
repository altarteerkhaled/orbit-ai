# Set up and update IRTIQA

## Before you start

You need:

- Linux, or Windows 10 or 11, with Google Chrome 120 or newer
- Git
- Node.js 20.19 or newer (24 recommended)
- Claude Code, installed and signed in

Get your security team's approval for the extension and the Claude sign-in method first.

## First setup

**1. Get the project and install the bridge**

On Linux:

```sh
git clone https://github.com/altarteerkhaled/orbit-ai.git irtiqa
cd irtiqa
nvm use 24
npm install
npm run build
npm run bridge:install
```

Without `nvm`, skip that line and check your version with `node --version`.

On Windows:

1. Install [Google Chrome](https://www.google.com/chrome/), [Git](https://git-scm.com/download/win) and [Node.js 24](https://nodejs.org).
2. Install Claude Code from **PowerShell**:

   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```

3. Open **Command Prompt**, run `claude` and sign in. If Windows cannot find it, add `C:\Users\<you>\.local\bin` to your PATH and open Command Prompt again.
4. In **Command Prompt**, run these one at a time:

   ```bat
   cd %USERPROFILE%
   git clone https://github.com/altarteerkhaled/orbit-ai.git irtiqa
   cd irtiqa
   npm install
   npm run build
   npm run bridge:install
   ```

Windows support is new and has not been tested on a real Windows computer yet.

On both systems, the last command must show a path after `Claude Code:` and a `Registered for:` list.

**2. Load the extension in Chrome**

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Select **Load unpacked** and choose the `dist/extension` folder.

Keep the project folder where it is. Chrome loads the extension from there.

**3. Try it on the demo website**

```sh
npm run demo
```

1. Open <http://localhost:4200>.
2. Select the puzzle icon in Chrome, then **IRTIQA**.
3. Wait for **Connected**, then select **Allow access**.
4. Type `Click the search button` and select **Approve**.

## Add your websites and projects

Edit `~/.config/irtiqa/config.json`. The installer creates it. On Windows, `~` is your user folder: `C:\Users\<you>\.config\irtiqa\config.json`.

```json
{
  "features": { "sourceCodeAccess": true, "sourceCodeEditing": true },
  "browser": {
    "allowedOrigins": ["http://localhost:4200"],
    "allowNavigation": true,
    "allowClick": true,
    "allowTextInput": true
  },
  "claude": { "projectRoots": ["~/projects"] }
}
```

- `allowedOrigins`: the websites IRTIQA may work on.
- `projectRoots`: every folder directly inside these becomes a project you can choose. On Windows, write paths with forward slashes, such as `C:/work`.

Save the file, then select **Settings → Reconnect** in the panel. Every setting is explained in the [documentation PDF](docs/IRTIQA-Overview.pdf), under Settings.

## Update to a new version

**1. Get and install the new version**

On Windows, use Command Prompt and skip the `nvm` line.

```sh
cd irtiqa
git pull
nvm use 24
npm install
npm run build
npm run bridge:install
```

**2. Reload it in Chrome**

1. Open `chrome://extensions`.
2. Select the round **reload** arrow on the IRTIQA card.
3. Refresh the website you are working on.
4. Close the IRTIQA panel and open it again.

You do not need **Load unpacked** again. Your settings file is kept.

### If you installed it as Orbit AI

IRTIQA is the new name of Orbit AI. Run the same update steps once, from the folder you already have (`orbit-ai` if you cloned it under the old name). The installer:

- copies your settings from `~/.config/orbit-ai/config.json` to `~/.config/irtiqa/config.json`, and keeps the old file
- removes the old bridge and installs the new one

From then on, edit only the new file. If you used `npm run mcp:register`, run it again, then remove the old entry with `claude mcp remove --scope user orbit-browser`.

A company policy file in the old `orbit-ai` folder stays in force until there is one in the new `irtiqa` folder.

## What to do after a change

| You changed | Do this |
|---|---|
| `~/.config/irtiqa/config.json` | **Settings → Reconnect** in the panel |
| IRTIQA's own code, or you ran `git pull` | All the steps in [Update to a new version](#update-to-a-new-version) |
| The Node.js or Claude Code location | `npm run bridge:install`, then **Settings → Reconnect** |
| The project folder's location | `npm run bridge:install`, then **Load unpacked** again |

## Problems

| You see | Do this |
|---|---|
| The local bridge is not installed | Run `npm run bridge:install`, then select **Retry** |
| Configuration restricted | Read the message. Fix the settings file, or sign in to Claude Code with an approved method |
| Not connected after an update | Run `npm run bridge:install` and reload the extension, so both have the same version |
| The website is not approved | Add it to `allowedOrigins`, then **Settings → Reconnect** |
| IRTIQA does not react on a page | Refresh the page, then select **Allow access** if it is shown |

Personal Claude logins are blocked by default. See Installation in the [documentation PDF](docs/IRTIQA-Overview.pdf).

## Company policy file

When this file exists, the personal settings file is ignored.

| System | File | Protection |
|---|---|---|
| Linux | `/etc/irtiqa/config.json` | Owned by root and writable only by root |
| Windows | `C:\Program Files\irtiqa\config.json` | Not writable by the user |

IRTIQA locks itself if the file is not protected.

## Remove it

```sh
npm run bridge:uninstall
```

Then select **Remove** on the IRTIQA card in `chrome://extensions`. Your settings in `~/.config/irtiqa` are kept.
