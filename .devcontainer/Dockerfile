# Built on the same Playwright image as tests/docker-scripts/Dockerfile so browsers, fonts and
# e2e screenshots match CI. initialize.sh passes both versions in from package.json and .nvmrc.
ARG NODE_VERSION
ARG PLAYWRIGHT_VERSION

FROM node:${NODE_VERSION}-bookworm-slim AS node

FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble

# The Playwright image ships a different Node; /usr/local/bin comes first on PATH.
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# ffmpeg is used by scripts/e2e-record.mjs
RUN set -eux; \
  apt-get update; \
  apt-get install --yes --no-install-recommends build-essential ffmpeg; \
  rm -rf /var/lib/apt/lists/*

# The Dev Containers CLI only changes `ubuntu`'s UID to the host user's when no other user has
# it, and the Playwright image's `pwuser` has 1001.
RUN userdel --remove pwuser

# Under the home folder so the Dev Containers CLI changes its owner when it updates `ubuntu`'s
# UID to the host user's; a new volume copies the ownership of its mount point from the image.
RUN install -d -o ubuntu -g ubuntu /home/ubuntu/.npm

# The private git metadata volume can be owned by a different UID than the container user;
# see initialize.sh
RUN git config --system --add safe.directory '*'

# The Agents window forwards the SSH agent but not known_hosts
COPY ssh_known_hosts /etc/ssh/ssh_known_hosts
