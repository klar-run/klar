# Runs the Klar MCP server (npm: klar-mcp) over stdio, for MCP directories that verify servers in a
# container (e.g. Glama). It needs no API keys and makes no network calls at runtime.
FROM node:22-alpine
ARG KLAR_MCP_VERSION=latest
RUN npm install -g "klar-mcp@${KLAR_MCP_VERSION}" && npm cache clean --force
WORKDIR /project
USER node
ENTRYPOINT ["klar-mcp"]
