FROM alpine:3.19

RUN apk add --no-cache \
    g++ \
    python3 \
    nodejs

WORKDIR /app
