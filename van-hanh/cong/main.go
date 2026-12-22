// Cổng HTTPS: đúng Caddy bản chuẩn, dựng lại từ mã nguồn để dùng Go và thư viện đã vá.
// Gói dựng sẵn thường ra trước bản vá của thư viện vài tuần.
package main

import (
	caddycmd "github.com/caddyserver/caddy/v2/cmd"

	_ "github.com/caddyserver/caddy/v2/modules/standard"
)

func main() {
	caddycmd.Main()
}
