# Zero-dependency container for Moxie's Node.js + built-in SQLite backend.
# Useful for Fly.io or any Docker host if you prefer containers over systemd.
FROM node:24-alpine

WORKDIR /app
COPY package.json ./
COPY server ./server
COPY shared ./shared

# Never bundle local dev database files inside the image.
RUN rm -rf /app/server/data && mkdir -p /data && chown -R node:node /app /data

USER node
ENV HOST=0.0.0.0
ENV API_PORT=8082
ENV DATABASE_PATH=/data/moxie.sqlite

EXPOSE 8082
VOLUME ["/data"]
CMD ["node", "server/index.mjs"]
