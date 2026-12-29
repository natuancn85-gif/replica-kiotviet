# Trạng thái Replica

target: phần mềm bán hàng KiotViet (bản web chủ dự án đang dùng) @ xem đến 2026-12-22
owner: third-party
goal: dựng lại theo app khác, viết mới từ đầu
stack: chưa có -> TypeScript, Hono, PostgreSQL, React + Vite
size: L
phase: diff
coverage: 241 mục · gắn 241 · dead 0 · open 0

Thẻ mục tiêu: TRONG: bán tại quầy, hàng hóa, kho, mua hàng, đối tác, sổ quỹ, báo cáo, thiết lập, phân quyền · NGOÀI: sàn
thương mại điện tử, dịch vụ trả phí · Giữ: quyết định nghiệp vụ QĐ-01 đến QĐ-18 của chủ dự án · KHÔNG dùng mã app cũ ·
Xong = `check.py audit` qua, test xanh, build xanh.

## decisions

- D1: viết mới hoàn toàn trên nhánh riêng `viet-lai-tu-dau-opus56`, không chung lịch sử với main (chủ dự án yêu cầu 22/12)
- D2: câu hỏi về tiền, tồn kho, làm tròn, hủy sửa, bán nợ: lấy theo quyết định QĐ-01, 02, 03, 04, 05, 06, 11, 13, 17 chủ dự án đã chốt, không hỏi lại
- D3 ASSUMED: khách và nhà cung cấp riêng từng chi nhánh (QĐ-09), dù app gốc dùng chung cả chuỗi
- D4 ASSUMED: app nội bộ -> bỏ entrepreneur và launch, brand chỉ chạy bước quét
- D5 ASSUMED: phiên 12 giờ, 30 ngày nếu duy trì đăng nhập; sai 5 lần khóa 5 phút
- D6 ASSUMED: bốn vai trò mẫu: chủ cửa hàng, quản lý, thu ngân, thủ kho; chỉ chủ cửa hàng được hủy chứng từ lúc mới cài
- D7 ASSUMED: nhập file hàng hóa không ghi đè tồn kho của hàng đã có
- D8 ASSUMED: khuyến mại không cộng dồn trên cùng một dòng
- D9 ASSUMED: không có máy chủ dữ liệu thì app tự dùng cơ sở dữ liệu nhúng (PGlite) để chạy thử; chạy thật dùng PostgreSQL
- D10: hóa đơn bán lúc mất mạng lấy giờ máy chủ nhận làm giờ sổ, giờ bán thật ghi riêng ở `mat_mang_luc`, để ngày đã chốt sổ không bị đổi
- D11: mẫu in là lựa chọn và chữ thường, không cho gõ mã HTML, nên không thể chèn mã lệnh vào phiếu
- D12: đổi điểm lấy quà bằng cách trừ điểm có ghi lý do; chưa quy điểm ra tiền ngay trên hóa đơn
- D13: sửa hóa đơn, giao đơn đặt, dùng voucher phải có mạng; bán thường thì không cần
- D14: 22/12 chủ dự án yêu cầu rà lại toàn bộ và viết nốt các phần chưa có -> thêm T051 đến T072, làm nốt T046, T048; D12 thay bằng T070
- D15 ASSUMED: serial là lô có đúng một cái, dùng chung sổ lô; tổng lô được nhỏ hơn tồn, phần chênh là hàng chưa ghi lô
- D16 ASSUMED: không chọn lô thì lấy lô gần hết hạn, bỏ qua lô đã hết hạn
- D17 ASSUMED: đổi hàng dùng một phương thức tiền cho cả phiếu trả và hóa đơn mới
- D18 ASSUMED: thu hộ chuyển từ nợ khách sang bên giao khi đơn thành Đã giao; đổi trạng thái bằng tay
- D19 ASSUMED: khóa sổ chặn hủy và sửa chứng từ, phiếu quỹ, chấm công đến hết ngày khóa
- D20 ASSUMED: nhân viên tách khỏi tài khoản; mỗi người một chi nhánh trả lương; ứng dư chuyển sang tháng sau
- D21 ASSUMED: ảnh hàng thu nhỏ trên máy người dùng, lưu trong cơ sở dữ liệu, tải bằng địa chỉ riêng
- D22: 22/12 chủ dự án yêu cầu mỗi tài khoản 2 máy cố định, máy lạ phải có mã chủ đọc cho -> bản 1.1.0, xem docs/quyet-dinh/06-hai-may.md
- D23 ASSUMED: nhắn Zalo cảm ơn chỉ gửi khách đã đồng ý, đợi 2 phút sau khi bán, 7:00 đến 21:30, mỗi lần mua một tin; không rõ đã tới chưa thì không gửi lại (T073)

- D24: 23/12 chủ dự án yêu cầu so lại từng trường dữ liệu, không chỉ từng tính năng -> bản 1.5.0. Kiểm kê từng trường ở `truong.csv`; `test/truong-nhan.test.ts` giữ cho không trường nào mất, `e2e/truong.spec.ts` mở từng màn xem trường có hiện thật
- D25 ASSUMED: phí trả hàng và thu khác hoàn lại là hai ô riêng; phần hoàn không quá số thu khác còn lại của hóa đơn, trừ điểm theo
- D26 ASSUMED: nợ quá hạn tính theo lần nợ cũ nhất, quầy chỉ báo, không chặn bán
- D27 ASSUMED: hàng tặng là dòng thật giá 0 đ, có trừ kho, có giá vốn; hoa hồng theo món không tính cho hàng tặng
- D28 ASSUMED: bán voucher là khoản thu của ngày bán; hóa đơn có voucher tặng kèm đã dùng thì không hủy được
- D29 ASSUMED: phiếu mua dịch vụ tính chi phí một lần vào ngày lập, hủy thì trừ vào ngày hủy; chuyển quỹ và cấn trừ nợ không vào lãi lỗ
- D30 ASSUMED: nhận hàng chuyển thiếu thì phần thiếu về lại kho gửi trong cùng một lần ghi
- D31 ASSUMED: đổi người bán của hóa đơn bị chặn khi tháng đó đã chốt lương hoặc đã khóa sổ
- D32 ASSUMED: căn cước, số tài khoản, nợ và tạm ứng của nhân viên chỉ hiện với người có quyền xem lương
- D33 ASSUMED: cấn trừ nợ không có nút hủy, sửa bằng điều chỉnh nợ
- D34 ASSUMED: khách trả hàng tới mức phần còn lại của hóa đơn không đủ điều kiện được tặng voucher thì voucher tặng kèm chưa dùng hết dùng được; hủy phiếu trả thì dùng lại được. Voucher đã dùng rồi thì màn trả hàng nhắc, không chặn. Hàng tặng cũng chỉ nhắc
- D35 ASSUMED: người có quyền sửa nhà cung cấp, bên giao hàng thì thấy đủ số điện thoại của họ; số của khách vẫn theo quyền sửa khách
- D36: 24/12 chủ dự án yêu cầu thêm 5 máy cho tài khoản chủ -> vai trò chủ 7 máy, vai trò khác vẫn 2 máy, bản 1.5.2
- D37: báo cáo bán hàng đọc thẳng theo chi nhánh và kỳ (view v_ban_hang not materialized), tắt jit ở kết nối, chỉ mục so_no(phieu_id): chỉ đổi tốc độ, số liệu giữ nguyên, bản 1.5.3 (0018)
- D38: 24/12 chủ dự án muốn lúc thử dùng mật khẩu 123456, không mã 6 số; lúc đầu chọn chỉ mở trong mạng nhà, sau đổi sang mở cả mạng ngoài để thử nối nhiều máy -> chế độ thử CHE_DO_THU hai mức (1, mo), bản 1.5.4; tắt trước ngày bán thật
- D39: 24/12 chủ dự án không thấy chỗ chọn cột vì nút nằm cuối bảng -> đưa mọi nút của danh sách lên thanh trên đầu bảng, cuối bảng chỉ còn chuyển trang, bản 1.6.0 (0019)
- D40 ASSUMED: dấu sao là của riêng từng người, chỉ đánh được dòng mình được xem. Phiếu tạm sửa hoặc hoàn thành thì thành phiếu mới nên mất dấu sao
- D41 ASSUMED: gộp đơn đặt tạo một đơn mới, giữ nguyên từng dòng của các đơn cũ kể cả khi trùng món, vì giá từng đơn có thể khác. Ngày hẹn lấy ngày sớm nhất. Tiền cọc chuyển theo từng tài khoản và từng ca, quỹ không đổi. Đơn tạm, đơn đã giao một phần, đơn khác khách, đơn khác nơi giao thì không gộp. Mã đơn cũ trong nội dung chuyển khoản dẫn tới đơn mới (bảng gop_don)
- D42 ASSUMED: đổi người bán nhiều hóa đơn cần quyền hủy chứng từ như khi sửa từng hóa đơn; hóa đơn thuộc tháng đã chốt lương hay ngày đã khóa sổ thì để nguyên và báo rõ
- D43 ASSUMED: dò theo email, địa chỉ, mã số thuế của khách cần quyền xem đủ hồ sơ khách
- D44: không làm: liên kết kênh bán, gửi SMS hàng loạt (cần bên ngoài); xóa nhiều hàng một lúc (khó lấy lại, xóa từng món vẫn được, ngừng bán nhiều món vẫn có)
- D45: 24/12 chủ dự án chọn: sửa hóa đơn thì khuyến mại tính lại theo số lượng mới. Dòng nào tính lại trên số lượng cũ ra đúng số đã giảm thì coi là nhờ chương trình, còn lại là giảm tay và giữ nguyên; chương trình đã áp trên hóa đơn cũ vẫn dùng được khi không đổi khách, giống hàng tặng, bản 1.6.6
- D46: 24/12 chủ dự án chọn: tiền nhờ thu hộ không tính vào hạn mức nợ. ASSUMED: tính cả các đơn trước đang chờ giao, đang giao; đang hoàn, đã hoàn thì tính lại vào hạn mức; bớt tiền thu hộ, hoặc ghi Đã hoàn mà giữ hóa đơn, làm vượt hạn mức thì cần quyền điều chỉnh nợ; Đang chuyển hoàn thì vẫn ghi và báo An ninh; phần không tính không quá số hóa đơn còn thiếu; hóa đơn mất mạng chỉ bỏ phần thu hộ đã nằm trong số nợ ở từng thời điểm
- D47: 24/12 chủ dự án chọn: phiếu nhập trả tiền quá số trong quỹ thì hỏi lại. ASSUMED: gộp chi phí khác vào cùng câu hỏi; người không được xem sổ quỹ không thấy số dư
- D48: 24/12 chủ dự án chọn: phiếu lương ghi số giờ và cách tính làm thêm, lưu cùng lúc chốt (0020); bảng lương chốt trước đó để trống
- D49 ASSUMED: hóa đơn bán lúc mất mạng xét khuyến mại, voucher, ngày sinh theo giờ bán ở quầy; voucher hết hạn trước lúc bán thì không nhận, giống lúc có mạng, bản 1.6.7
- D50 ASSUMED: đối tác, tài khoản quỹ đã ngừng thì không nhận phiếu mới. Vẫn nhận: trả hàng, đổi hàng, thu nợ, sửa phiếu cũ, giao đơn đặt đã có, hóa đơn mất mạng, phiếu đảo
- D51 ASSUMED: cửa hàng đổi giá lúc món đang trong giỏ thì app chỉ báo, người bán bấm mới lấy giá mới, vì giá cũ có thể đã nói với khách. Người không có quyền sửa giá thì phải lấy giá mới mới ghi được
- D52 ASSUMED: bỏ khách hoặc đổi sang khách không có bảng giá riêng thì quay về bảng giá trước khi chọn khách. Người bán tự chọn bảng giá thì giữ bảng đó
- D53 ASSUMED: giảm tay theo phần trăm và giá bán gõ thẳng đi theo số lượng; số tiền giảm của cả dòng thì đứng yên
- D54 ASSUMED: chấm công vào sau giờ hết ca thì làm thêm tính từ lúc vào
- D55 ASSUMED: biểu mẫu sửa hàng, sửa đối tác gửi tên các ô vừa đổi, máy chủ chỉ ghi các ô đó. Danh sách đơn vị phụ và danh sách thành phần mỗi thứ tính là một ô
- D56 ASSUMED: lệnh bán 20 giây không có trả lời thì coi như mất mạng, giữ trên máy và gửi lại với cùng khóa; tra hàng, tra giá 15 giây; việc khác 120 giây
- D57 ASSUMED: thuế trên phiếu trả nhà cung cấp tính theo tiền hàng trả, lần trả cuối lấy phần còn lại nên các lần cộng lại đúng bằng thuế phiếu nhập
- D58 ASSUMED: tài khoản quỹ còn tiền vẫn cho ngừng, chỉ nhắc chuyển quỹ đi trước, vì số trong sổ có thể khác tiền thật
- D59 ASSUMED: bấm Thanh toán lúc giá hoặc khuyến mại chưa về thì app nhớ lần bấm. Đủ số mà tiền không đổi thì tự ghi tiếp; tiền đổi thì báo để người bán xem lại; đã sửa giỏ hay mở hộp khác thì bỏ lần bấm đó
- D60 ASSUMED: chọn bảng giá lúc mất mạng thì bán tạm theo giá lưu trên máy, có mạng lại thì tự thay bằng giá máy chủ và báo. Món đã quét từ trước thì vẫn theo D51
- D61 ASSUMED: hồ sơ nhân viên chỉ gắn được tài khoản đăng nhập của chủ hoặc của người làm ở chi nhánh mà người đang sửa cũng làm; tài khoản đã gắn từ trước thì giữ được. Chủ gắn được mọi tài khoản
- D62: 28/12 chủ dự án gửi sơ đồ liên kết của một phần mềm tương tự, yêu cầu kiểm tra và nối cho đủ -> `replica/lien-ket.csv` ghi mọi đường nối giữa các bảng, đứng ở đầu nào cũng mở được đầu kia hoặc ghi lý do vì sao không. `test/lien-ket.test.ts` giữ danh sách này: thêm bảng, thêm cột mã mà chưa khai thì hỏng
- D63 ASSUMED: tiền thừa, thiếu lúc kết ca không tự ghi vào sổ quỹ, vì đếm nhầm thì đếm lại là hết lệch; người được lập phiếu thu chi xem rồi bấm. Phiếu tính vào kết quả kinh doanh, không tính vào ca của người bấm; mỗi ca chỉ có một phiếu còn hiệu lực; người ghi tự hủy được. App không biết cửa hàng đã tự lập phiếu tay cho khoản đó chưa, nên chỉ dặn trước khi ghi
- D64 ASSUMED: phụ tùng sửa chữa lấy từ kho bằng phiếu xuất dùng nội bộ có ghi phiếu sửa; app cho biết giá bán của phụ tùng, không tự cộng vào tiền sửa. Phụ tùng chưa về kho thì không hủy được phiếu sửa
- D65 ASSUMED: đặt nhà cung cấp cho đơn của khách: số gợi ý bằng số mọi khách đang chờ, trừ tồn, trừ hàng đang về, không quá phần của đơn đó chưa ai đặt giúp
- D66 ASSUMED: thứ đang được nơi khác dùng mà nơi đó còn hiệu lực thì không xóa được, app nói rõ đang dùng ở đâu
- D67 ASSUMED: người không được mở một loại phiếu, hoặc phiếu thuộc chi nhánh khác, thì chỉ thấy chữ. Phiếu của người khác thì mã ở thẻ kho, sổ nợ vẫn bấm được và mở ra câu nói rõ là chỉ xem được phiếu của mình; danh sách chỉ gồm phiếu của mình thì ghi rõ như vậy. Bảng mà bấm vào dòng là mở chi tiết thì trên dòng không có đường dẫn sang trang khác, đường dẫn nằm trong phần mở ra
- D68 ASSUMED: Tổng quan nhắc ca lệch chưa ghi sổ trong 30 ngày gần đây, và ca mở quá 24 giờ mà chưa quá 30 ngày
- D69: 28/12 chủ dự án yêu cầu rà lại lần nữa mọi nút, mọi chỗ nối, thiếu thì viết -> đi mọi trang bằng năm loại tài khoản, bấm từng nút, từng con số; các chỗ còn thiếu viết ở 1.7.1
- D70 ASSUMED: khách lấy máy chưa trả đủ tiền sửa thì phần thiếu là nợ của khách, cùng luật cho nợ và hạn mức như lúc bán; khách lẻ phải trả đủ. Tiền sửa tính vào kết quả kinh doanh ở ngày trả máy, gồm phần thu và phần nợ; thu nợ về sau không tính lần nữa. Tiền sửa vừa bị máy khác ghi lại thì phải xem số mới rồi mới trả máy
- D71 ASSUMED: sửa hóa đơn, gộp đơn thì dấu sao, phiếu sửa máy, phiếu đổi hàng, khoản tiền đã khớp, trạng thái đang giao đi theo phiếu mới. Khoản tiền chỉ đi theo khi phiếu thu mới cùng tài khoản, cùng số tiền; đang giao chỉ giữ khi vẫn bên giao, người giao đó. Hủy hẳn thì mọi thứ đứng yên ở phiếu đã hủy
- D72 ASSUMED: tên người trên phiếu không kèm mã, nên bấm vào thì tìm người có đúng tên đó ở chi nhánh đang làm; trùng tên thì cho chọn
- D73 ASSUMED: bấm vào một con số trong báo cáo thì danh sách mở ra gồm đúng những phiếu đã cộng thành số đó. Dòng theo ngày, theo tháng đếm hóa đơn tới hết ngày đó, tháng đó, nên hóa đơn hủy về sau vẫn được đếm ở ngày bán. Danh sách nào có tiền của từng phiếu nhập, kể cả sổ nợ nhà cung cấp, thì cần quyền như lúc xem phiếu nhập. `test/noi-so-lieu.test.ts` giữ luật này
- D74 ASSUMED: mã nằm trong câu ghi chú, lịch sử, câu app báo thì bấm được khi người xem mở được mã đó; câu báo có mã để lâu 8 giây cho kịp bấm. Câu báo hiện trên một hộp đang mở thì mã nào mở thành hộp chồng lên mới bấm được; mã phải sang trang khác để chữ thường, để không mất phần đang nhập. Tên chi nhánh, tên ca trong lịch, mã vận đơn, chức danh, và tên hàng đứng cạnh mã đã bấm được thì để chữ thường
- D75 ASSUMED: hóa đơn điện tử đã phát hành mà hóa đơn bị sửa thì coi là xong khi hóa đơn thay cho nó có số; bị hủy hẳn, hoặc phiếu trả đã có số bị hủy, thì xong khi ghi số của hóa đơn điều chỉnh lập sau khi hủy (`huy_so`). Số cũ không bao giờ bị ghi đè. Con số nhắc ở Tổng quan và danh sách ở trang thuế dùng chung một điều kiện trong `server/canh-bao.ts`
- D76 ASSUMED: phiếu tiền mặt thuộc ca nào là theo đúng luật cộng Tiền mặt phải có; người không xem được báo cáo chỉ thấy ca của mình. Doanh thu trên phiếu lương mở ra hóa đơn và phiếu trả cả tháng; lương đã chốt thì ghi rõ số đó tính đến lúc chốt
- D77 ASSUMED: thuế mua vào chỉ cộng dòng hàng có ghi thuế suất trên phiếu nhập, trừ hàng trả nhà cung cấp, kỳ tính như báo cáo nhập hàng. Phiếu mua dịch vụ, phiếu sửa chữa không có ô thuế suất nên không có trong bảng kê; trang Thuế nói rõ số tiền còn ngoài bảng và mở ra được từng phiếu, chờ chủ dự án quyết có thêm ô thuế suất hay không
- D78 ASSUMED: trang Phân tích khách chỉ kể phiếu tới nay còn hiệu lực, nên danh sách mở ra từ một con số ở đó cũng chỉ lấy phiếu như vậy. Khách theo tuổi, giới tính, tỉnh thành chỉ mở được khi có quyền sửa khách hoặc xuất dữ liệu, như ô lọc ở danh sách khách. Trung bình một hóa đơn và dòng Các khoản nhỏ khác là số chia, số gộp nên để chữ thường
- D79 ASSUMED: mọi giờ, ngày trên màn hình theo giờ máy chủ, lấy từ ô `x-gio` trong từng câu trả lời; mất mạng thì dùng độ lệch đã biết lần trước. Giờ bán lúc mất mạng nằm ở tương lai thì coi như vừa bán, không từ chối, bản 1.7.2
- D80 ASSUMED: giờ máy chủ lệch quá 3 phút so với giờ Cloudflare ghi ở ô `date` thì mọi màn báo máy chủ sai giờ, và app theo giờ Cloudflare cho tới khi máy chủ đúng lại. Chỉ báo, không chặn lập phiếu. Vào thẳng máy chủ, không qua Cloudflare, thì không có giờ nào để so nên không báo, bản 1.7.2
- D81 ASSUMED: ghi xong một hóa đơn thì nút Thanh toán và phím F9 khóa thêm 0,6 giây, vì màn đã sang hóa đơn kế tiếp mà bấm đúp là ghi luôn hóa đơn đó. Nút đổi tình trạng phiếu sửa chữa, nút Ngừng bán, Bán lại cũng vậy. Giữ phím chỉ tính một lần bấm. Đóng một hộp, chọn một dòng gợi ý, xóa một dòng hàng thì đúng chỗ vừa bấm (ô vuông 40 điểm ảnh) nghỉ nhận bấm 0,4 giây; chỗ khác vẫn bấm được ngay. Bấm nhanh nhiều lần để xóa liền mấy món thì phải chậm hơn 0,4 giây một lần. Muốn đổi số giây thì sửa ở `quaBamDup` và `chanBamDup` trong `web/src/ui.tsx`, bản 1.7.2
- D82 ASSUMED: danh sách ít đổi (tài khoản quỹ, chi nhánh, bảng giá, tên người dùng, thương hiệu, các nhóm, khoản phụ, loại thu chi, mẫu in) được trình duyệt nhớ 30 giây. Máy này ghi gì ngoài hóa đơn bán thì quên ngay để lấy lại; máy khác sửa thì chậm nhất 30 giây sau mới thấy. Giá, tồn, quyền, thiết lập không nằm trong số này. Đổi số giây ở `GIU_DANH_MUC` trong `web/src/api.ts`, bản 1.7.3
- D83 ASSUMED: hộp mở ra từ số của một mặt hàng, một nhóm hàng, một thương hiệu có hai cột riêng cho phần đó, cộng lại bằng số trong báo cáo; tiền của cả phiếu vẫn hiện, ghi rõ là cả phiếu, bản 1.7.3
- D84 ASSUMED: sửa hóa đơn làm tổng tăng thì app không tự ghi khách trả thêm, vì chưa chắc khách đã đưa tiền; chỉ có nút để bấm một lần, bản 1.7.3
- D85 ASSUMED: tắt tính năng Khuyến mại, voucher thì chương trình đang chạy thôi giảm. Hóa đơn cũ mở ra sửa vẫn giữ mức giảm đã có. Voucher đã phát thì còn nguyên, bật lại là dùng tiếp, bản 1.7.3
- D86 ASSUMED: Tổng quan nhắc lương chưa trả đủ theo tháng cũ nhất còn thiếu, không cộng nhiều tháng vào một số, vì màn Bảng lương mở theo từng tháng, bản 1.7.3
- D87 ASSUMED: hàng trùng tên chỉ nhắc, không chặn, vì có khi là hai món thật, bản 1.7.3
- D88 ASSUMED: gõ đủ mã ở một danh sách phiếu thì bỏ qua kỳ đang chọn, các ô lọc khác vẫn giữ. Riêng Sổ quỹ vẫn theo kỳ, vì số dư đầu và cuối ở đó tính theo kỳ; tìm không thấy thì có nút Tìm toàn thời gian và Tìm ở mọi quỹ, bản 1.7.3
- D89 ASSUMED: nút chính vẫn mờ khi còn thiếu, để không gửi nhầm; bấm vào thì nói thiếu ô nào thay vì cho bấm rồi báo lỗi. Đang ghi dở mà bấm đúp thì im, bản 1.7.3. Gõ Enter ở khung thêm khách, nhà cung cấp, chi nhánh, bảng giá cũng vậy, bản 1.7.4
- D90 ASSUMED: giá vốn bình quân giữ 4 số lẻ, các cột theo giá vốn cộng xong mới làm tròn tới đồng. Nên cộng tay các dòng trong báo cáo có lúc lệch vài đồng so với dòng tổng; dòng tổng là số đúng
- D91 ASSUMED: màn bán hàng đang mở một phiếu cũ mà người bán đã bấm mở hộp khác thì không khóa màn, vì mạng treo sẽ làm đứng quầy; phiếu mở xong thì hộp giao hàng điền theo phiếu, hộp khác đóng lại, bản 1.7.4
- D92 ASSUMED: hết hạn đăng nhập (12 giờ) giữa chừng thì màn đang làm vẫn nằm dưới màn đăng nhập, che kín và đứng yên (không gửi gì), để chính người đó vào lại làm tiếp. Người khác vào, hay chi nhánh đang làm không còn được gán, thì mở màn mới. Máy bị gỡ, tài khoản bị khóa thì gỡ hẳn màn. Mọi lệnh gửi kèm người mà màn hình phục vụ; khác người của phiên thì máy chủ từ chối, bản 1.7.5

## open

- Khách hàng dùng chung cả chuỗi như app gốc, hay riêng từng chi nhánh như đã chốt (đang làm: riêng)

## gaps

- 23/12 đã xem app gốc và so từng trường, từng cột, từng ô lọc của mọi màn. CHƯA so số liệu trên cùng một chuỗi việc
- Trường chưa làm vì cần bên ngoài: giảm thuế trên hóa đơn và chặn sửa hóa đơn đã phát hành (đi cùng hóa đơn điện tử), cột của sàn bán hàng, tra vận đơn của hãng vận chuyển
- Kỳ lương chỉ theo tháng; phiếu trả hàng nhập không sửa giá trả, vì làm đổi giá vốn
- Chưa in thử trên máy in hóa đơn, máy in tem thật
- Mã QR chuyển khoản: máy giải mã lại đã khớp, chưa quét bằng app ngân hàng thật
- Cần bên ngoài: hóa đơn điện tử, thuế (T047, cần hợp đồng và chữ ký số); hãng vận chuyển, SMS
- Trang hướng dẫn công khai về lô, hạn dùng và coupon bị lỗi máy chủ lúc xem, nên hai phần này suy ra (T062, T069)
- Không làm: chấm công bằng vân tay hoặc Zalo, xác thực hai lớp, nhiều loại tiền, ghi phiếu lùi ngày, phân quyền theo nhóm hàng, thuế thu nhập và bảo hiểm trong lương

## log

- 2026-12-22 recon: bắt đầu
- 2026-12-22 recon: QUA (191 mục, sót 0)
- 2026-12-22 spec: QUA (45 thẻ); điểm dừng (b) không chờ vì câu hỏi tiền, tồn kho đã có QĐ của chủ dự án (D2)
- 2026-12-22 architect: QUA (9 lát)
- 2026-12-22 build: lát 1 đến 9 xong, 45/50 tính năng
- 2026-12-22 backend: danh sách bảo mật xong, còn mục cần chủ dự án khi lên máy chủ
- 2026-12-22 test: 55 bài máy chủ, 20 bài trình duyệt; bugs.md không còn S1, S2 mở
- 2026-12-22 brand: quét sạch · diff: audit QUA, phần so với app gốc chờ đăng nhập
- 2026-12-22 rà lại toàn bộ (D14): recon QUA 241 mục, spec QUA 67 thẻ, architect QUA, build lát 10 đến 15, 69/72 tính năng
- 2026-12-22 test: 87 bài máy chủ trên PostgreSQL, 28 bài trình duyệt, axe 0 lỗi; bấm từng nút trên mọi trang tìm ra và sửa BUG-008; dữ liệu bản cũ nâng lên bản mới được
- 2026-12-23 so từng trường (D24): thiếu 408, viết đủ; lần soi thứ hai trên màn thật tìm thêm và viết nốt; soát riêng luồng tiền, kho, nợ, quỹ sửa 8 lỗi trước khi phát hành
- 2026-12-24 so lại 17 danh sách (D39): các nút khó thấy và phần làm nhiều dòng một lần còn thiếu, viết đủ, bản 1.6.0
- 2026-12-24 bốn cách tính chủ dự án chọn sau vòng thử 1.6.4 (D45 đến D48), bản 1.6.6
- 2026-12-24 rà lại toàn bộ mã (D49 đến D61), bản 1.6.7
- 2026-12-25 bấm thử 1.6.7 trên máy thật, gặp máy bán có đồng hồ chậm gần 7 phút (D79), sửa ở bản 1.7.2
- 2026-12-28 so từng đường nối dữ liệu với sơ đồ chủ dự án gửi (D62 đến D68), nối các chỗ còn thiếu, bản 1.7.0
- 2026-12-29 rà lại lần nữa mọi nút, mọi chỗ nối (D69 đến D78), bản 1.7.1
- 2026-12-29 máy chủ mất điện, lên lại thì chậm hơn hai ngày rưỡi mà app không báo; thêm dòng báo (D80), bản 1.7.2
- 2026-12-29 vòng thử mọi tính năng ít nhất 100 lần trên bản 1.7.1, mọi lần đối soát đều khớp; các chỗ lộ ra sửa ở bản 1.7.3 (D82 đến D89, BUG-020 đến BUG-029)
- 2026-12-29 vòng hai trên bản 1.7.3 ở máy riêng, thêm bộ so danh sách và báo cáo với ô lọc, kỳ ngẫu nhiên; các chỗ lộ ra sửa ở bản 1.7.4 (D90, D91, BUG-030 đến BUG-034)
