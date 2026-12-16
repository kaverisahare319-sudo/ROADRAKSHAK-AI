FROM node:20-slim

WORKDIR /app

# Sharp runtime dependencies on Debian slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    libvips42 \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

RUN mkdir -p /app/uploads/originals /app/uploads/thumbnails

EXPOSE 5000

CMD ["node", "src/server.js"]
