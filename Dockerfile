# oTmenenniyDLC website — minimal runtime image.
# Node 22+ is required because the server uses the built-in node:sqlite module.

FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV HOST=0.0.0.0

COPY package.json ./
COPY server.js ./
COPY public ./public

# SQLite lives here; mount a volume at /app/data to keep accounts across redeploys.
RUN mkdir -p /app/data

EXPOSE 8080

CMD ["node", "--no-warnings", "server.js"]
