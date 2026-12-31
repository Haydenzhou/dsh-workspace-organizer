# Workspace manager

Click **Workspace manager** in the sidebar to open a dedicated organizer page and manage DSH workspaces and conversations by drag and drop.

## Features

- **Move a conversation across workspaces**: drop a conversation onto another workspace.
- **Reorder**: drag workspaces to change their order; drag conversations to reorder them.
- **Merge workspaces**: drag a workspace header onto a conversation in another workspace to merge them.
- **Nest as a child workspace**: drag a workspace onto a target workspace header to register it as a child workspace (optionally an existing child folder name).
- **Delete a workspace**: click the trash icon on a workspace and confirm. Only the workspace registration is removed; files and conversations are kept.
- **Delete a single conversation**: click the trash icon on a conversation, confirm in the dialog, and the conversation together with its sub-conversations is permanently deleted. This cannot be undone.

## Usage

1. Find **Workspace manager** in the DSH left sidebar and click it; the management page opens in the main area.
2. Workspaces are grouped: the folder icon marks a workspace (directory); indented rows with a conversation icon are conversations.
3. Drag entries to reorder or move; drop onto the target to apply.
4. Pay attention to delete confirmations: deleting a conversation is permanent.

## Install

```sh
dsh plugin --profile web add github:Haydenzhou/dsh-workspace-organizer
```

## Notes

- Compatible with DSH `0.4.0-rc.1` or later (`engines.dsh: ^0.4.0-rc.1`).
- A conversation can only move between workspaces with the same directory (cwd); DSH rejects mismatches and the page shows the reason.
- Deleting a conversation also removes its subagent/side-conversation descendants. Confirm before deleting.
