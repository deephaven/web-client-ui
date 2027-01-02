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

Use a worktree, not the repository's main checkout; `initialize.sh` refuses to start there.

## What's in the container

- The Playwright image used by the e2e Dockerfile, with Node from `.nvmrc`. Both versions come from the repo, so updating `.nvmrc` or `@playwright/test` updates the image on the next start.
- deephaven-core as the `dhc-server` service, with anonymous auth and the e2e `app.d` data copied into its image. It's only reachable from the container, at `http://dhc-server:10000`, and `VITE_PROXY_URL` points there, so `npm run start:app` works with no configuration. Run `docker pull ghcr.io/deephaven/server:edge` on the host to pick up a newer core.
- No Docker. The agent can't reach the Docker socket, so `npm run e2e:docker` and `tests/docker-scripts` don't work; run Playwright directly instead (see [AGENTS.md](../AGENTS.md#in-a-dev-container-session)).
- No forwarded ports. Use Playwright inside the container to look at the UI.

## Git in the container

The container has its own copy of the repository's git metadata, in a Docker volume named `web-client-ui-devcontainer-git-<id>`, mounted at the same path as the host's `.git` folder. It's copied from the host the first time a container starts for the worktree, and it reads the host's objects read-only. After that, the host and the container don't see each other's commits, branches or index:

- The copy has the host's branches, tags and the worktree's branch as of that first start. It leaves out reflogs, so only the latest stash is there, and annotated tags become lightweight tags. The worktree's index is rebuilt from its last commit, so changes staged on the host show as unstaged in the container.
- The agent's commits stay in the container, including across restarts, until it pushes them. To review them as commits, have the agent push the branch.
- On the host, the worktree's files change as the agent works, but its branch doesn't move, so the agent's committed work shows up as uncommitted changes. To bring the pushed commits into the worktree on the host, fetch the branch and run `git reset <commit>`, which moves the branch and leaves the files alone.
- The `<id>` is stored in the worktree's host git folder, in `devcontainer-git-volume`. Removing the worktree removes it, so a worktree recreated at the same path gets a new volume. The old volume stays, with any commits the agent didn't push. To find volumes for removed worktrees, run `docker volume ls --filter label=web-client-ui.devcontainer.worktree --format '{{.Name}} {{.Label "web-client-ui.devcontainer.worktree"}}'`.
- Deleting the volume loses any commits the agent hasn't pushed. The next start copies the host's git metadata again.
- The volume reads the host's objects, so the host keeps a ref, `refs/devcontainer/<id>`, that stops `git gc` from pruning anything the volume was seeded with. It points at a commit whose parents are every host ref at that time, so it shows up in `git log --all`. It stays until you remove it, even after the worktree is gone. When you delete a volume, delete its ref too:

  ```sh
  docker volume rm web-client-ui-devcontainer-git-<id>
  git update-ref -d refs/devcontainer/<id>
  ```

- The volume is writable by every user in the container, and git there accepts metadata owned by another user (`safe.directory`), because the container user's UID depends on your OS and Docker setup.

## What the sandbox protects

The agent runs commands as you would, but only sees the worktree, its own git metadata, the host's git objects (read-only) and the network. It can't reach your home directory, SSH keys, other checkouts, the host's git metadata or the Docker socket.

Host git follows symlinks when it writes reflogs, `FETCH_HEAD`, `COMMIT_EDITMSG` and refs, so git metadata the agent could write would let it make host git write to any of your files. That's why git metadata isn't shared. Files in the worktree that the host later executes are read-only in the container (see [initialize.sh](initialize.sh)):

| Path                       | Why                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `.devcontainer/`           | `initializeCommand` and the mounts run on the host at the next container start.                                                      |
| `.vscode/`                 | VS Code on the host reads the settings and tasks. `initialize.sh` creates it if it's missing and refuses to start if it's a symlink. |
| The worktree's `.git` file | It points host git at the worktree's git metadata.                                                                                   |

## What it doesn't protect

- **The worktree's files, including ignored ones** such as `node_modules`, `dist` and `.nx`. Review the agent's changes in the Agents window before you open the worktree in a VS Code window or run `npm` in it on the host. A nested repository's git config or a modified dependency would run there. Merging the pushed branch elsewhere only brings over committed, reviewable changes.
- **The network.** Outbound access is unrestricted.
- **Your GitHub access.** By default the Agents window forwards your Git credentials and SSH agent into the container, so the agent can push and act on GitHub as you. Turn off `chat.agentHost.devContainer.credentialForwarding.enabled` to give the container only your Git name and email; the agent then can't push, and its commits stay in the container.

## Rootless Docker

Rootless Docker maps your user to root in the container, and any other container user to an ID that can't write the worktree. `initialize.sh` detects rootless Docker and runs the container as root, which has no more access to the host than you do. With rootful Docker it runs as `ubuntu`, whose UID the Dev Containers CLI changes to yours.
