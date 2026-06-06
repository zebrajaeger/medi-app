# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS builder
WORKDIR /workspace

# Workspaces include @prisma/client in api. Skip implicit generation in this image.
ENV PRISMA_SKIP_POSTINSTALL_GENERATE=1
ARG VITE_API_BASE_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json

RUN npm ci

COPY tsconfig.base.json ./
COPY apps/web ./apps/web

RUN npm run -w @medi-app/web build

FROM nginx:1.27-alpine AS runtime

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /workspace/apps/web/dist /usr/share/nginx/html

EXPOSE 80
