# Cổng HTTPS: chỉ có một chương trình Caddy dựng từ mã nguồn với thư viện đã vá (xem main.go), danh sách chứng chỉ gốc và cấu hình.
# Không có hệ điều hành bên trong nên không có gì khác phải vá, cũng không có dòng lệnh cho kẻ lọt vào dùng.
FROM golang:1.27.5-bookworm@sha256:d545147393d9f53226bb60624f0f53a6173493c9d3eb456ec800e15b9152036e AS tai
WORKDIR /ma
COPY go.mod go.sum main.go ./
RUN CGO_ENABLED=0 GOTOOLCHAIN=local go build -trimpath -ldflags "-s -w" -o /tmp/caddy .

FROM scratch
COPY --from=tai /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=tai /tmp/caddy /usr/bin/caddy
# Đổi cấu hình là ra gói mới, nên lúc cập nhật cổng tự khởi động lại, lúc quay về cũng về đúng cấu hình cũ.
COPY Caddyfile /etc/caddy/Caddyfile
ENV HOME=/data XDG_DATA_HOME=/data XDG_CONFIG_HOME=/data/cau-hinh
VOLUME /data
CMD ["/usr/bin/caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
