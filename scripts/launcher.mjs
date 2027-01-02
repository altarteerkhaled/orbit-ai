/** The script that Chrome starts: a shell script on Linux, a batch file on Windows. */
export function launcherScript({ windows, extensionId, claude, node, bridge }) {
  if (windows) {
    return [
      '@echo off',
      'chcp 65001 >nul <nul',
      `set "IRTIQA_EXTENSION_ID=${escapeBatch(extensionId)}"`,
      `set "IRTIQA_CLAUDE_PATH=${escapeBatch(claude)}"`,
      `"${escapeBatch(node)}" "${escapeBatch(bridge)}" %* & exit /b`,
      '',
    ].join('\r\n');
  }
  return [
    '#!/bin/sh',
    `export IRTIQA_EXTENSION_ID=${quoteShell(extensionId)}`,
    `export IRTIQA_CLAUDE_PATH=${quoteShell(claude)}`,
    `exec ${quoteShell(node)} ${quoteShell(bridge)} "$@"`,
    '',
  ].join('\n');
}

function escapeBatch(value) {
  return value.replaceAll('%', '%%');
}

function quoteShell(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}
