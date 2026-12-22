# Cổng HTTPS. Lấy khung của gói Caddy chuẩn, thay chương trình bằng bản dựng lại có thư viện đã vá (xem main.go).
FROM golang:1.27.5-bookworm@sha256:d545147393d9f53226bb60624f0f53a6173493c9d3eb456ec800e15b9152036e AS tai
WORKDIR /ma
COPY go.mod go.sum main.go ./
RUN CGO_ENABLED=0 GOTOOLCHAIN=local go build -trimpath -ldflags "-s -w" -o /tmp/caddy .

FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
COPY --from=tai /tmp/caddy /usr/bin/caddy
# Cấu hình nằm trong gói: đổi cấu hình là ra gói mới, nên lúc cập nhật cổng tự khởi động lại, lúc quay về cũng về đúng cấu hình cũ.
COPY Caddyfile /etc/caddy/Caddyfile
