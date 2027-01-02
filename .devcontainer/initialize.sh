#!/usr/bin/env bash
# initializeCommand for devcontainer.json. Runs on the host before every container start, builds
# the images and writes docker-compose.local.yml with their tags and mounts.
#
# The agent in the container gets full permissions, so it must not be able to change anything
# that the host later executes. The worktree is mounted read-write, except:
#   - .devcontainer: initializeCommand and these mounts run on the host at the next start.
#   - .vscode: workspace settings and tasks are read by VS Code on the host.
#   - .git: the file that points host git at this worktree's git dir.
# The repository's git dir isn't shared. Host git follows symlinks when it writes reflogs,
# FETCH_HEAD, COMMIT_EDITMSG and refs, so any writable git metadata would let the agent make
# host git write to host files. The container gets a private copy in a volume instead, at the
# same path, and reads the host's objects read-only as alternates.
#
# Everything else in the worktree is agent-controlled and may be a symlink to a host file, so
# this script reads the repo files it needs from HEAD rather than the worktree.
set -euo pipefail

workspace=${1:?usage: initialize.sh <workspace folder>}
cd "$workspace"
workspace=$(pwd)

out=.devcontainer/docker-compose.local.yml
tmp=$(mktemp "$out.XXXXXX")
context=$(mktemp -d)
trap 'rm -rf "$tmp" "$context"' EXIT

git_dir=$(git rev-parse --path-format=absolute --git-dir)
common_dir=$(git rev-parse --path-format=absolute --git-common-dir)
if [[ $git_dir == "$common_dir" ]]; then
  echo "initialize.sh: $workspace is the repository's main checkout." >&2
  echo "  Agent sessions need a linked worktree: git worktree add -b <branch> <path>" >&2
  exit 1
fi

version_pattern='^[0-9]+(\.[0-9]+)*$'
node_version=$(git show HEAD:.nvmrc | tr -d '[:space:]v')
playwright_version=$(git show HEAD:package.json | sed -n 's/.*"@playwright\/test": *"\([0-9.]*\)".*/\1/p' | head -n 1)
if [[ ! $node_version =~ $version_pattern || ! $playwright_version =~ $version_pattern ]]; then
  echo "initialize.sh: could not read the Node or Playwright version" >&2
  exit 1
fi

image="web-client-ui-devcontainer:node$node_version-playwright$playwright_version"
docker build \
  --build-arg "NODE_VERSION=$node_version" \
  --build-arg "PLAYWRIGHT_VERSION=$playwright_version" \
  --tag "$image" \
  .devcontainer

# git archive stores symlinks as links, so one in app.d resolves inside the core container.
dhc_version=${DHC_VERSION:-edge}
app_d_tree=$(git rev-parse --short=12 HEAD:tests/docker-scripts/data/app.d)
dhc_image="web-client-ui-devcontainer-dhc-server:$dhc_version-$app_d_tree"
git archive HEAD:tests/docker-scripts/data | tar -x -C "$context"
docker build \
  --build-arg "DHC_VERSION=$dhc_version" \
  --file .devcontainer/dhc-server.Dockerfile \
  --tag "$dhc_image" \
  "$context"

# Rootless Docker maps the host user to root in the container, and any other container user to
# an unprivileged subordinate ID that can't write the workspace. Root there has no more access
# to the host than you do. With rootful Docker, `ubuntu` is updated to the host user's UID.
user=ubuntu
if docker info --format '{{join .SecurityOptions " "}}' | grep -q 'name=rootless'; then
  user=root
fi

# An ID stored in this worktree's host git dir names its compose project and its private git
# volume, which keeps the agent's commits across restarts. A worktree removed and recreated at
# the same path gets a new ID; the old volume is kept for recovering unpushed commits. Without
# a project name, the CLI derives one from the folder name, which other worktrees can share.
id_file="$git_dir/devcontainer-git-volume"
if [[ ! -s $id_file ]]; then
  od -An -N6 -tx1 /dev/urandom | tr -d ' \n' > "$id_file"
fi
worktree_id=$(tr -cd '0-9a-f' < "$id_file")
git_volume="web-client-ui-devcontainer-git-$worktree_id"
new_volume=false
if ! docker volume inspect "$git_volume" > /dev/null 2>&1; then
  new_volume=true
  docker volume create --label "web-client-ui.devcontainer.worktree=$workspace" "$git_volume" > /dev/null
fi

# The volume borrows the host's objects, and host git prunes objects that no host ref reaches.
# A host ref for each volume keeps everything the volume is seeded with: it points at a commit
# whose parents are every host ref and worktree HEAD at that time, including other volumes'
# refs, which the seed copies. Deleting or rebasing host branches then can't take objects out
# from under the agent's unpushed commits.
pin_ref="refs/devcontainer/$worktree_id"
if [[ $new_volume == true ]] || ! git rev-parse -q --verify "$pin_ref" > /dev/null; then
  parents=()
  while read -r oid; do
    parents+=(-p "$oid")
  done < <(
    {
      git for-each-ref --format='%(refname) %(objectname)' | grep -v "^$pin_ref " | cut -d' ' -f2
      git worktree list --porcelain | sed -n 's/^HEAD //p'
    } | sed 's/$/^{commit}/' | git cat-file --batch-check='%(objectname)' 2> /dev/null |
      grep -E '^[0-9a-f]{40,64}$' | sort -u
  )
  empty_tree=$(git hash-object -w -t tree /dev/null)
  pin=$(GIT_AUTHOR_NAME=devcontainer GIT_AUTHOR_EMAIL=devcontainer@localhost \
    GIT_COMMITTER_NAME=devcontainer GIT_COMMITTER_EMAIL=devcontainer@localhost \
    git commit-tree --no-gpg-sign "${parents[@]}" -m "Keep objects for $git_volume" "$empty_tree")
  git update-ref "$pin_ref" "$pin"
fi

# Seeded once from the host, with only what the pin covers: refs become the commits they
# point to, annotated tags become lightweight ones, and the worktree's index is rebuilt from
# its HEAD. Reflogs, indexes and pseudo-refs like ORIG_HEAD aren't copied, since the objects
# they reference can still be pruned.
#
# It's made writable by everyone at every start because the container user's UID depends on
# the host and Docker setup, which can change; the Dockerfile sets safe.directory so git
# accepts it.
seed='
set -euo pipefail
name=$1
if [[ ! -e /git/HEAD || -e /git/seeding ]]; then
  find /git -mindepth 1 -delete
  touch /git/seeding
  for f in config packed-refs refs info hooks; do
    if [[ -e /host/$f ]]; then cp -a "/host/$f" /git/; fi
  done
  mkdir -p /git/objects/info /git/refs "/git/worktrees/$name"
  echo /host-objects > /git/objects/info/alternates
  for f in HEAD commondir gitdir config.worktree; do
    if [[ -e /host/worktrees/$name/$f ]]; then cp -a "/host/worktrees/$name/$f" "/git/worktrees/$name/"; fi
  done
  cp -a /host/HEAD /git/HEAD
  git --git-dir=/git for-each-ref \
    --format="%(refname) %(objecttype) %(*objecttype) %(*objectname)" |
    while read -r ref type peeled_type peeled; do
      if [[ $type == tag && $peeled_type == commit ]]; then
        echo "update $ref $peeled"
      elif [[ $type != commit ]]; then
        echo "delete $ref"
      fi
    done | git --git-dir=/git update-ref --stdin
  git --git-dir="/git/worktrees/$name" read-tree HEAD
  rm /git/seeding
fi
chmod -R a+rwX /git
'
docker run --rm --network none --user 0 --security-opt no-new-privileges \
  --mount "type=volume,source=$git_volume,target=/git" \
  --mount "type=bind,source=$common_dir,target=/host,readonly" \
  --mount "type=bind,source=$common_dir/objects,target=/host-objects,readonly" \
  "$image" bash -c "$seed" seed "$(basename "$git_dir")"

quote() {
  printf "'%s'" "${1//\'/\'\'}"
}

mount() {
  local source=$1 target=$2 read_only=$3
  cat >> "$tmp" << EOF
      - type: bind
        source: $(quote "$source")
        target: $(quote "$target")
        read_only: $read_only
        bind:
          create_host_path: false
EOF
}

# .vscode must be a real folder: one the agent creates later in the writable worktree wouldn't
# be protected, and a symlink would mount the host folder it points to into the container.
if [[ -L .vscode || (-e .vscode && ! -d .vscode) ]]; then
  echo "initialize.sh: $workspace/.vscode must be a folder, not a symlink or file" >&2
  exit 1
fi
mkdir -p .vscode

cat > "$tmp" << EOF
# Generated by .devcontainer/initialize.sh on every container start. Do not edit.
name: web-client-ui-devcontainer-$worktree_id
services:
  app:
    image: $(quote "$image")
    user: $user
    volumes:
      - type: volume
        source: git
        target: $(quote "$common_dir")
EOF

mount "$workspace" "$workspace" false
mount "$workspace/.devcontainer" "$workspace/.devcontainer" true
mount "$workspace/.vscode" "$workspace/.vscode" true
mount "$workspace/.git" "$workspace/.git" true
mount "$common_dir/objects" /host-objects true

# The npm cache is named per host user, because it's owned by the container user that first
# fills it.
cat >> "$tmp" << EOF
  dhc-server:
    image: $(quote "$dhc_image")
volumes:
  git:
    name: $(quote "$git_volume")
    external: true
  npm-cache:
    name: web-client-ui-devcontainer-npm-cache-$(id -u)
EOF

mv "$tmp" "$out"
