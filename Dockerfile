FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /lab
COPY --chown=node:node package.json ./
COPY --chown=node:node src/ src/
COPY --chown=node:node viewer/ viewer/
COPY --chown=node:node reports/ reports/
COPY --chown=node:node tests/ tests/
USER node
CMD ["npm", "run", "verify"]
