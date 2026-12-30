FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

WORKDIR /app/Backend

COPY Backend/package*.json ./
RUN npm install --omit=dev

COPY Backend/ ./
COPY frontend/ /app/frontend/

RUN mkdir -p /app/Backend/data

EXPOSE 3000

CMD ["node", "src/server.js"]
