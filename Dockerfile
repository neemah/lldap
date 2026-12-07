# Build image
FROM rust:alpine3.21 AS chef

RUN set -x \
    # Add user
    && addgroup --gid 10001 app \
    && adduser --disabled-password \
        --gecos '' \
        --ingroup app \
        --home /app \
        --uid 10001 \
        app \
    # Install required packages. binaryen provides wasm-opt: otherwise wasm-pack downloads it and ignores the proxy.
    && apk add openssl-dev musl-dev make perl curl gzip binaryen 'ca-certificates>=20261020-r0'

USER app
WORKDIR /app

RUN set -x \
    # Install build tools
    && RUSTFLAGS=-Ctarget-feature=-crt-static cargo install wasm-pack cargo-chef \
    && rustup target add wasm32-unknown-unknown

# Prepare the dependency list.
FROM chef AS planner
COPY . .
RUN cargo chef prepare --recipe-path /tmp/recipe.json

# Build dependencies.
FROM chef AS builder
COPY --from=planner /tmp/recipe.json recipe.json
RUN cargo chef cook --release -p lldap_frontend_opaque --target wasm32-unknown-unknown \
    && cargo chef cook --release -p lldap \
    && cargo chef cook --release -p lldap_migration_tool \
    && cargo chef cook --release -p lldap_set_password

# Copy the source and build the server and the WASM part of the web UI.
COPY --chown=app:app . .
RUN cargo build --release -p lldap -p lldap_migration_tool -p lldap_set_password \
    && wasm-pack build app/opaque --target web --release

# Build the web UI.
FROM node:24-alpine AS web
WORKDIR /app/app
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY schema.graphql /app/
COPY app .
COPY --from=builder /app/app/opaque/pkg opaque/pkg
RUN npm run build

# Final image
FROM alpine:3.21

ENV GOSU_VERSION=1.14
# Fetch gosu. curl is used because the wget from BusyBox can't download over HTTPS through a proxy.
# The checksums are from SHA256SUMS of the gosu release: update them together with GOSU_VERSION.
RUN set -eux; \
        apk add --no-cache --virtual .gosu-deps 'ca-certificates>=20261020-r0' curl; \
        case "$(apk --print-arch)" in \
                x86_64) gosuArch=amd64; gosuSha256=bd8be776e97ec2b911190a82d9ab3fa6c013ae6d3121eea3d0bfd5c82a0eaf8c ;; \
                aarch64) gosuArch=arm64; gosuSha256=73244a858f5514a927a0f2510d533b4b57169b64d2aa3f9d98d92a7a7df80cea ;; \
                armhf|armv7) gosuArch=armhf; gosuSha256=abb1489357358b443789571d52b5410258ddaca525ee7ac3ba0dd91d34484589 ;; \
                *) echo "Unsupported architecture: $(apk --print-arch)" >&2; exit 1 ;; \
        esac; \
        curl --fail --silent --show-error --location --retry 5 --output /usr/local/bin/gosu \
                "https://github.com/tianon/gosu/releases/download/$GOSU_VERSION/gosu-$gosuArch"; \
        echo "$gosuSha256  /usr/local/bin/gosu" | sha256sum -c -; \
        apk del --no-network .gosu-deps; \
        chmod +x /usr/local/bin/gosu; \
        gosu --version; \
        gosu nobody true

WORKDIR /app

COPY --from=web /app/app/dist app
COPY --from=builder /app/target/release/lldap /app/target/release/lldap_migration_tool /app/target/release/lldap_set_password ./
COPY docker-entrypoint.sh lldap_config.docker_template.toml ./
COPY scripts/bootstrap.sh ./

RUN set -x \
    && apk add --no-cache bash tzdata 'ca-certificates>=20261020-r0' \
    && chmod a+r -R .

# Same defaults as the published images, so that it also starts without a mounted volume.
ENV UID=1000
ENV GID=1000
RUN mkdir -p /data && chown "$UID:$GID" /data
VOLUME ["/data"]

ENV LDAP_PORT=3890
ENV HTTP_PORT=17170

EXPOSE ${LDAP_PORT} ${HTTP_PORT}

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["run", "--config-file", "/data/lldap_config.toml"]
HEALTHCHECK CMD ["/app/lldap", "healthcheck", "--config-file", "/data/lldap_config.toml"]
