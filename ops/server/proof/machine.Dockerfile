# A plain Ubuntu 24.04 server for the proof (prove.sh): first what every such server has and this small image lacks, then the packages
# docs/SERVER.md tells a person to install, word for word.
FROM ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ca-certificates curl iproute2 openssl python3
RUN DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends docker.io docker-compose-v2 docker-buildx git
