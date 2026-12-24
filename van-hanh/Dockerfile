# Hộp cơ sở dữ liệu và hộp sao lưu dùng chung một gói: PostgreSQL 16 cộng công cụ mã hóa age.
# age dựng từ mã nguồn đúng phiên bản (Go tự so mã băm với sổ công khai) để dùng thư viện Go đã vá, thay vì tệp dựng sẵn cũ hơn.
FROM golang:1.27.5-bookworm@sha256:d545147393d9f53226bb60624f0f53a6173493c9d3eb456ec800e15b9152036e AS tai
RUN CGO_ENABLED=0 GOTOOLCHAIN=local GOBIN=/tmp/age go install -trimpath filippo.io/age/cmd/age@v1.4.0 filippo.io/age/cmd/age-keygen@v1.4.0

FROM postgres:16-bookworm@sha256:13549a9e842d6c688c77087e518976f54fa998fb961eeb642e9f86ff0af27caa
COPY --from=tai /tmp/age/age /tmp/age/age-keygen /usr/local/bin/
COPY chung.sh sao-luu.sh sao-luu-nen.sh day-wal.sh lay-wal.sh lich.sh kiem-lich.sh thu-phuc-hoi.sh phuc-hoi.sh phuc-hoi-toi-luc.sh kiem-du-lieu.sh /van-hanh/
COPY cho-sao-luu-nen.sh /docker-entrypoint-initdb.d/
# gosu chỉ cần khi chạy bằng root; hộp này không bao giờ chạy cơ sở dữ liệu bằng root nên bỏ đi, bớt một thứ phải vá.
RUN rm -f /usr/local/bin/gosu && mkdir -p /wal /sao-luu /ngoai && chown postgres:postgres /wal /sao-luu /ngoai
USER postgres
