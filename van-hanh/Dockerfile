# Hộp cơ sở dữ liệu và hộp sao lưu dùng chung một gói: PostgreSQL 16 cộng công cụ mã hóa age.
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS tai
ARG TARGETARCH
# Tải bằng Node để khỏi cài thêm gì; so mã băm rồi mới dùng.
RUN node -e ' \
  const c = require("crypto"), fs = require("fs"); \
  const a = process.argv[1] || (process.arch === "arm64" ? "arm64" : "amd64"); \
  const bam = { amd64: "cbe24006683f8eb669266162894b9a522a1af52f2665fbc63a4bb032ed26ac10", arm64: "6b8dc4333c53a5a57c9e5834e3a48f92605d7154014cd07269ff3327db5d37f4" }[a]; \
  fetch(`https://github.com/FiloSottile/age/releases/download/v1.3.2/age-v1.3.2-linux-${a}.tar.gz`).then((r) => r.arrayBuffer()).then((b) => { \
    b = Buffer.from(b); \
    if (c.createHash("sha256").update(b).digest("hex") !== bam) throw new Error("age tải về sai mã băm"); \
    fs.writeFileSync("/tmp/age.tgz", b); \
  }).catch((e) => { console.error(e); process.exit(1); })' "$TARGETARCH" \
  && tar -xzf /tmp/age.tgz -C /tmp

FROM postgres:16-bookworm@sha256:13549a9e842d6c688c77087e518976f54fa998fb961eeb642e9f86ff0af27caa
COPY --from=tai /tmp/age/age /tmp/age/age-keygen /usr/local/bin/
COPY chung.sh sao-luu.sh sao-luu-nen.sh day-wal.sh lich.sh kiem-lich.sh thu-phuc-hoi.sh phuc-hoi.sh phuc-hoi-toi-luc.sh /van-hanh/
COPY cho-sao-luu-nen.sh /docker-entrypoint-initdb.d/
RUN mkdir -p /wal /sao-luu /ngoai && chown postgres:postgres /wal /sao-luu /ngoai
USER postgres
