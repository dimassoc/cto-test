FROM node:18-slim

ENV DEBIAN_FRONTEND=noninteractive
ENV TZ=Asia/Shanghai
ENV LANG=zh_CN.UTF-8
ENV LANGUAGE=zh_CN:zh
ENV LC_ALL=zh_CN.UTF-8

RUN apt-get update && apt-get install -y \
    build-essential \
    python3 \
    tesseract-ocr \
    tesseract-ocr-chi-sim \
    tesseract-ocr-eng \
    poppler-utils \
    curl \
    locales \
    tzdata \
    && sed -i -e 's/# zh_CN.UTF-8 UTF-8/zh_CN.UTF-8 UTF-8/' /etc/locale.gen \
    && locale-gen \
    && ln -snf /usr/share/zoneinfo/$TZ /etc/localtime \
    && echo $TZ > /etc/timezone \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY tsconfig.json ./
COPY src ./src

RUN npm install -g typescript && \
    npm run build && \
    npm uninstall -g typescript && \
    rm -rf src tsconfig.json

ENV NODE_ENV=production
ENV BIND_ADDRESS=0.0.0.0
ENV PORT=8080
ENV ATTACHMENTS_ROOT=/app/attachments
ENV DB_PATH=/app/data/notes.db
ENV MAX_ATTACHMENT_MB=50
ENV OCR_LANGS=chi_sim+eng
ENV QUEUE_CONCURRENCY=2

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8080/healthz || exit 1

CMD ["node", "dist/index.js"]
