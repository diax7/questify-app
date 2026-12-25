# PostgreSQL 17 of our own server (ops/server, docs/SERVER.md): the very image the tests run on, with pgBackRest, which keeps
# every change and copies the whole database each day, here and in an S3-compatible place. Built from this folder.
# The `database` container runs it as PostgreSQL and the `keeper` container as the one that looks after the copies.
FROM postgres:17.12-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325 AS tools
RUN apk add --no-cache "pgbackrest~=2.60"

FROM postgres:17.12-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325
# Alpine's pgbackrest package brings a second PostgreSQL with it, so only the program is taken, with the libraries it uses.
RUN apk add --no-cache busybox-extras jq libbz2 libssh2 libxml2 lz4-libs openssl zstd-libs \
  && mkdir -p /backups /scratch /var/spool/pgbackrest /run/keeper \
  && chown postgres:postgres /backups /scratch /var/spool/pgbackrest /run/keeper \
  && chmod 0700 /backups /scratch /var/spool/pgbackrest
COPY --from=tools /usr/bin/pgbackrest /usr/local/bin/pgbackrest
COPY --chmod=0755 database-init database-run database-restore pgbackrest-push keeper /usr/local/bin/
COPY book.sql counts.sql erased.sql follow.awk /usr/local/share/questify/
# A library or a word that is missing stops the build here, not a restore at night.
RUN pgbackrest version && jq --version && httpd --help >/dev/null 2>&1 \
  && for word in archive-push archive-get backup restore info check stanza-create repo-ls; do pgbackrest help "$word" >/dev/null || exit 1; done
ENV PGBACKREST_CONFIG=/etc/questify/pgbackrest.conf
USER postgres
ENTRYPOINT []
CMD ["database-run"]
