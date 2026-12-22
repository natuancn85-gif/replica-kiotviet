# Gói chạy máy chủ Sổ Quầy. Bản nền ghim bằng mã băm để lần dựng nào cũng giống nhau.
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS dung
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx vite build && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e
ENV NODE_ENV=production MOI_TRUONG=that PORT=3000 HOME=/tmp
WORKDIR /app
# npm không cần lúc chạy; bỏ đi để ít thứ phải vá.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /opt/yarn* /usr/local/bin/yarn*
COPY --from=dung --chown=root:root /app/node_modules ./node_modules
COPY --from=dung --chown=root:root /app/dist ./dist
COPY --chown=root:root package.json CHANGELOG.md ./
COPY --chown=root:root server ./server
COPY --chown=root:root shared ./shared
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/san-sang').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--import", "tsx", "server/index.ts"]
