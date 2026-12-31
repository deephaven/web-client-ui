# Agent sandbox dev container

This dev container runs Copilot sessions from the VS Code Agents window in a container, so you can give them **Allow all** permissions (and **Autopilot**) without giving them your machine. Each session gets its own container and its own deephaven-core server.

## Start a sandboxed session

1. Create a worktree for the task, based on a branch that contains this `.devcontainer` folder. Dev Container sessions edit their folder directly and can't create a worktree themselves.

   ```sh
   git worktree add -b <branch> <path> origin/main
   ```

2. In the Agents window, select **New Session**, expand the worktree folder's menu in the workspace picker and select **Use Dev Container**. The label gains a **- Dev Container** suffix.
3. Choose **Allow all** in the permissions picker and send your prompt.

The first start builds the images, pulls `ghcr.io/deephaven/server:edge` and runs `npm ci` and `npm run build:necessary`, which takes a few minutes. Later containers reuse the images and a shared npm cache. If startup fails, check the folder's **Dev Container** output channel.

`initialize.sh` takes the Node and Playwright versions and the core's `app.d` from the worktree's last commit, not its files, so commit changes to them before restarting the container.

Use a worktree, not the repository's main checkout. The main checkout's HEAD and index are in the shared `.git` folder, which is read-only in the container, so `initialize.sh` refuses to start there.

## What's in the container

- The Playwright image used by the e2e Dockerfile, with Node from `.nvmrc`. Both versions come from the repo, so updating `.nvmrc` or `@playwright/test` updates the image on the next start.
- deephaven-core as the `dhc-server` service, with anonymous auth and the e2e `app.d` data copied into its image. It's only reachable from the container, at `http://dhc-server:10000`, and `VITE_PROXY_URL` points there, so `npm run start:app` works with no configuration. Run `docker pull ghcr.io/deephaven/server:edge` on the host to pick up a newer core.
- No Docker. The agent can't reach the Docker socket, so `npm run e2e:docker` and `tests/docker-scripts` don't work; run Playwright directly instead (see [AGENTS.md](../AGENTS.md#in-a-dev-container-session)).
- No forwarded ports. Use Playwright inside the container to look at the UI.

## What the sandbox protects

The agent runs commands as you would, but only sees the worktree, the repository's `.git` folder and the network. It can't reach your home directory, SSH keys, other checkouts or the Docker socket.

Files that the host later executes are read-only in the container (see [initialize.sh](initialize.sh)):

| Path                                                          | Why                                                                                                                                                                                                                                             |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.devcontainer/`                                              | `initializeCommand` and the mounts run on the host at the next container start.                                                                                                                                                                 |
| `.vscode/`                                                    | VS Code on the host reads the settings and tasks.                                                                                                                                                                                               |
| The worktree's `.git` file                                    | It points git at a git dir; a different one could configure host git.                                                                                                                                                                           |
| The shared `.git` folder, except `objects/`, `refs/`, `logs/` | Host git reads config, hooks, a `commondir` redirect, submodule metadata and the main checkout's state from there for every checkout. Other worktrees' paths don't exist in the container, so `git worktree prune` would delete their metadata. |
| This worktree's `commondir`, `gitdir` and `config.worktree`   | They point git at other folders or configure it.                                                                                                                                                                                                |

Git commands that write the top of the shared `.git` folder fail:

- Saving config, as in `git branch --set-upstream-to` or `git push -u`, prints `could not write config file ... Device or resource busy`. The rest of the command still works.
- Deleting a ref, as in `git branch -d` or `git fetch --prune`, fails because git can't lock `packed-refs`. Delete branches from the host.

## What it doesn't protect

- **The worktree's files, including ignored ones** such as `node_modules`, `dist` and `.nx`. Review the agent's changes in the Agents window before you open the worktree in a VS Code window or run `npm` in it on the host. A nested repository's git config or a modified dependency would run there. Merging the branch elsewhere only brings over committed, reviewable changes.
- **Branches and objects in the shared repository.** The agent can create and move any branch, not just its own. Push work you can't lose.
- **The network.** Outbound access is unrestricted.
- **Your GitHub access.** By default the Agents window forwards your Git credentials and SSH agent into the container, so the agent can push and act on GitHub as you. Turn off `chat.agentHost.devContainer.credentialForwarding.enabled` to give the container only your Git name and email, and push from the host instead.

## Rootless Docker

Rootless Docker maps your user to root in the container, and any other container user to an ID that can't write the worktree. `initialize.sh` detects rootless Docker and runs the container as root, which has no more access to the host than you do. With rootful Docker it runs as `ubuntu`, whose UID the Dev Containers CLI changes to yours.
