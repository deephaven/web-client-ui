# Built by initialize.sh with a context extracted from the committed tests/docker-scripts/data,
# not the worktree, so a symlink there can't put host files in the image.
ARG DHC_VERSION=edge
FROM ghcr.io/deephaven/server:${DHC_VERSION}
COPY app.d /data/app.d
