# Workspace manager

A DSH plugin that adds a **Workspace manager** entry to the sidebar. Clicking it opens a dedicated page for organizing workspaces and conversations by drag and drop.

## Install

```sh
dsh plugin --profile web add github:Haydenzhou/dsh-workspace-organizer
```

Pin a version:

```sh
dsh plugin --profile web add github:Haydenzhou/dsh-workspace-organizer#v1.2.0
```

Compatible with DSH `0.4.0-rc.1` and later (`engines.dsh: ^0.4.0-rc.1`).

## Features

- **Move a conversation across workspaces**: drag a conversation onto another workspace.
- **Reorder**: drag workspaces to reorder; drag conversations to reorder them.
- **Merge workspaces**: drag a workspace header onto a conversation in another workspace.
- **Nest as a child workspace**: drag a workspace onto a target workspace header to register it as a child workspace.
- **Delete a workspace**: removes only the workspace registration; files and conversations are kept.
- **Delete a single conversation**: permanently deletes the conversation and its sub-conversations after confirmation. Cannot be undone.

## Structure

- `index.js`: Host half; registers `/workspace-organizer/api/*` routes implementing move, merge, child workspace, and conversation deletion.
- `client.js`: Client half; registers `sidebar.panellist` (sidebar entry) and `main` (dedicated page).
- `locale/`: Chinese and English titles and descriptions.
- `docs/`: Chinese and English detail docs and README.
- `icon.svg`: plugin icon.

## License

MIT
