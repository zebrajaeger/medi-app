# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS builder
WORKDIR /workspace

# Workspaces include @prisma/client. We generate Prisma client explicitly after source copy.
ENV PRISMA_SKIP_POSTINSTALL_GENERATE=1

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json

RUN npm ci

COPY tsconfig.base.json ./
COPY apps/api ./apps/api
COPY packages/shared ./packages/shared

RUN npm run -w @medi-app/shared build
RUN npm run -w @medi-app/api prisma:generate
RUN npm run -w @medi-app/api build

FROM node:22-alpine AS runtime
WORKDIR /workspace

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3001

COPY --from=builder /workspace/package.json /workspace/package-lock.json ./
COPY --from=builder /workspace/node_modules ./node_modules
COPY --from=builder /workspace/apps/api/package.json ./apps/api/package.json
COPY --from=builder /workspace/apps/api/dist ./apps/api/dist
COPY --from=builder /workspace/apps/api/prisma ./apps/api/prisma
COPY --from=builder /workspace/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /workspace/packages/shared/dist ./packages/shared/dist

EXPOSE 3001

CMD ["node", "apps/api/dist/index.js"]
