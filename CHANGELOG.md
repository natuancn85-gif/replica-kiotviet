# Nhật ký thay đổi

Mỗi bản phát hành một mục, bản mới nhất ở trên cùng. Số bản lấy từ `package.json` và hiện ở góc dưới thanh menu.

## 1.7.5 (chưa phát hành)

Sửa chỗ lộ ra ở vòng thử thứ hai trên web thật. Không đổi cơ sở dữ liệu.

- **Màn Bảng giá: vừa đổi sang bảng khác thì ô giá chỉ hiện khi giá của bảng đó đã tải xong.** Trước đây ô trống hiện ra ngay, gõ số vào lúc đó thì số mất khi giá về mà không có câu nào.
- **Món còn hơn 2.000 lô trong kho: hộp chọn lô luôn có đủ các lô gần hết hạn nhất.** Trước đây chỉ lấy 2.000 lô nhập gần đây nhất, lô cũ sắp hết hạn có thể không hiện.
- **Hết hạn đăng nhập giữa chừng thì không mất việc đang làm dở.** Màn đăng nhập phủ lên trên; đúng người đó đăng nhập lại là làm tiếp, phiếu và hộp đang mở còn nguyên. Người khác đăng nhập thì mở màn mới. Máy bị gỡ thì vẫn xóa sạch như trước. Trước đây app gỡ cả màn, phiếu đang gõ mất mà không có câu nào.
- **Hai thẻ trong cùng một trình duyệt, thẻ này đổi sang người khác thì thẻ kia phải đăng nhập lại.** Việc của người trước không bị ghi thành của người sau.

## 1.7.4 (chưa phát hành)

Sửa mấy chỗ lộ ra ở vòng thử thứ hai. Không đổi cơ sở dữ liệu.

- **Bấm Giao hàng ở đơn đặt rồi bấm ngay Giao hàng tận nơi thì hộp điền đủ theo đơn.** Trước đây bấm lúc đơn chưa mở xong thì hộp để trống, không có bên giao, mã vận đơn, người nhận của đơn. Hộp khác đang mở của hóa đơn trước thì đóng lại, để không ghi nhầm sang đơn vừa mở.
- Gõ số hóa đơn của nhà cung cấp ở danh sách Nhập hàng, Mua dịch vụ: số đó trùng kiểu mã của app (PN và sáu số) thì phiếu vẫn hiện ra.
- Màn Đối soát sổ sách: lệch hơn 100 chỗ thì ghi đủ số chỗ, và đưa ra 100 chỗ lệch nhiều nhất. Trước đây là 100 chỗ bất kỳ.
- Gõ Enter ở khung thêm khách, nhà cung cấp, chi nhánh, bảng giá mà còn thiếu ô thì app nói thiếu ô nào, như khi bấm vào nút mờ.
- **Món có hơn 300 lô hay serial đang còn thì hộp chọn nói rõ là mới bày 300 lô**, và chỉ cách gõ số lô vào ô tìm để thấy lô khác. Trước đây các lô sau không hiện mà không có câu nào, người bán tưởng đã hết. Trang lô của món có hơn 2.000 lô đã qua tay cũng nói như vậy, và bày lô đang còn trước. Hộp Ca làm việc ghi rõ đó là 20 ca gần nhất, có đường sang màn Kết ca.
- Phiếu tạm mà người khác vừa hoàn thành hoặc xóa, khách hay nhà cung cấp mà người khác vừa xóa: app nói đúng chuyện vừa xảy ra và phải làm gì, thay vì chỉ báo không thấy.
- Khách đang âm điểm mà bấm dùng điểm thì app nói khách đang âm bao nhiêu điểm. Trước đây câu báo là khách chỉ có -5 điểm.

## 1.7.3 (29/12/2026)

Sửa những chỗ lộ ra sau khi bấm thử mọi tính năng ít nhất 100 lần. Cơ sở dữ liệu chỉ thêm ba chỉ mục (0025, 0026), không đổi số liệu nào.

**Con số bấm vào thì mở ra đúng bằng con số đó**

- **Bấm số lượng hay số tiền của một mặt hàng, một nhóm hàng trong báo cáo thì hộp mở ra có thêm hai cột Số lượng món này và Tiền món này**, cộng lại đúng bằng số vừa bấm. Trước đây hộp chỉ có tiền của cả phiếu: phiếu có ba món thì tổng ở dưới lớn hơn số trong báo cáo, nhìn vào tưởng app cộng sai. Lọc theo thương hiệu, thuộc tính cũng vậy.
- **Tổng quan, mục Cần để ý: ba dòng nay mở ra đúng những thứ đã đếm.**
  - Lô hết hạn hoặc sắp hết hạn: trước đây danh sách mở ra thiếu các lô đã quá hạn. Màn Lô có thêm lựa chọn Đã hết hoặc sắp hết hạn. Màu vàng theo đúng số ngày báo trước đặt ở Thiết lập.
  - Phiếu chuyển chờ nhận: trước đây lẫn cả phiếu chi nhánh mình gửi đi.
  - Lương chưa trả đủ: trước đây đếm mọi tháng mà chỉ mở được một tháng. Nay đếm và mở tháng cũ nhất còn thiếu, có ghi rõ tháng nào; trả xong thì tới tháng sau.
- **Tắt Khuyến mại, voucher ở Thiết lập thì các chương trình đang chạy thôi giảm giá.** Trước đây menu Khuyến mại ẩn đi nhưng chương trình vẫn giảm ở quầy, và không còn chỗ nào để tắt. Hóa đơn đã bán thì giữ nguyên.
- **Màn An ninh thôi báo nhầm lịch sử thao tác bị sửa hoặc xóa.** Lúc cửa hàng đang ghi phiếu, app đếm hai lần cách nhau một chút nên hai số khác nhau. Nay đếm một lần. Bị sửa thật thì vẫn báo như cũ.

**Nhanh hơn**

- Màn Đối soát sổ sách tính nhanh gấp khoảng ba lần, kết quả như cũ.
- Màn Bảo hành không còn chậm dần khi sổ dày lên: với sổ ba năm, từ 0,2 giây còn 0,02 giây.
- Những danh sách ít đổi như tài khoản quỹ, nhóm hàng, bảng giá, nhân viên được trình duyệt nhớ nửa phút, không hỏi lại máy chủ mỗi lần mở màn. Các danh sách này chiếm khoảng ba phần mười số lần hỏi máy chủ. Máy mình vừa sửa thì thấy ngay; máy khác vừa sửa thì chậm nhất nửa phút sau mới thấy.
- Sửa hóa đơn không còn phải đọc hết sổ để đếm hóa đơn đó đã sửa mấy lần, nên sổ dày lên cũng không chậm đi.
- Bảng kê thuế dài hơn 1.000 dòng thì chia trang, màn không còn đứng mấy giây. Xuất file vẫn đủ mọi dòng.

**Bớt thao tác, dễ thấy hơn**

- **Gõ hay quét đủ mã phiếu thì phiếu hiện ra ngay, dù lập từ tháng trước.** Trước đây danh sách Hóa đơn mở sẵn ở Tháng này, khách đến trả món mua cuối tháng trước thì gõ đúng mã vẫn không thấy, phải bấm thêm Tìm toàn thời gian. Hóa đơn đã sửa thì gõ mã trên giấy in lần đầu cũng ra. Mọi danh sách phiếu đều vậy.
- **Bấm vào nút đang mờ thì app nói còn thiếu gì.** Trước đây nút Lưu, Thanh toán, Nhận trả hàng mờ đi mà bấm vào thì im lặng, người dùng không biết phải làm gì. Nay app ghi tên ô còn thiếu và đưa con trỏ tới ô đó, giỏ trống thì nhắc thêm hàng trước. Có ở mọi hộp và mọi màn. Tắt câu báo xong thì con trỏ vẫn ở ô đang gõ.
- **Thêm người dùng thì chi nhánh đang đứng được chọn sẵn.** Trước đây bấm Thêm quá nhanh thì người mới không có chi nhánh nào, nút Lưu mờ mà không nói vì sao; chi nhánh mở đầu tiên đã ngừng thì người mới bị xếp vào chi nhánh đó mà hộp không hiện. Trong lúc thử, ô mật khẩu nhận 123456 như máy chủ vẫn nhận.
- **Tìm không ra thì có nút tìm rộng hơn.** Sổ quỹ đang xem một quỹ thì có nút Tìm ở mọi quỹ. Danh sách hàng, khách, nhà cung cấp, nhân viên đang ẩn phần đã ngừng thì có nút tìm cả phần đó.
- **Sửa hóa đơn làm tổng tiền tăng thì có nút Khách trả thêm đúng số còn thiếu**, bấm một lần thay vì tự gõ lại tổng. Nút nằm ngay trên nút Thanh toán, màn laptop thấp hay điện thoại đều thấy mà không phải cuộn.
- Mở một hóa đơn cũ để sửa, sao chép, đổi hàng mà mạng chậm thì màn bán hàng ghi "Đang mở phiếu, đợi một chút". Trước đây giỏ hàng trống trơn vài giây.
- Thêm hàng trùng tên với món đã có thì app nhắc mã món cũ ngay dưới ô tên. Vẫn lưu được.
- Lịch sử thao tác ghi mã phiếu thay cho chữ Xem phiếu, xuất file cũng có mã. Phiếu ở chi nhánh khác thì ghi cả mã.
- Bỏ chốt lương xong thì app báo đã bỏ chốt của ai. Bảng lương của tháng khác nói rõ vì sao không có nút Ứng tiền.

## 1.7.2 (chưa phát hành)

Đồng hồ chạy sai, ở máy bán hay ở máy chủ, không còn âm thầm làm sai số. Bấm đúp, chạm hai lần không còn chạy luôn việc kế tiếp. Không đổi cơ sở dữ liệu.

- **Khuyến mại, giờ bán lúc mất mạng, Hôm nay và mọi ô ngày ở danh sách, sổ quỹ, kết ca, báo cáo tính theo giờ máy chủ**, không theo đồng hồ của máy đang mở app. Trước đây máy chạy chậm 7 phút thì chương trình có khung giờ bắt đầu và kết thúc trễ 7 phút ở quầy đó: khách bị tính đủ tiền lúc đáng được giảm, hoặc vẫn được giảm khi đã hết giờ.
- Máy bán chạy nhanh hơn 5 phút, hay đặt nhầm múi giờ: hóa đơn bán lúc mất mạng có mạng lại là gửi được ngay. Trước đây máy chủ không nhận cho tới khi giờ thật đuổi kịp.
- **Máy chủ sai giờ thì mọi màn hiện dòng báo màu đỏ**, kể cả màn đăng nhập và màn bán hàng, nói sai bao lâu và phải làm gì. Máy chủ hay bị sau khi mất điện: phiếu lập lúc đó mang ngày sai mà trước đây không màn nào cho biết. Cách chỉnh nằm ở `docs/so-tay-su-co.md`. Dòng báo chỉ có khi vào app qua Cloudflare, vì app lấy giờ của Cloudflare để so.
- Có dòng báo nằm trên màn bán hàng thì nút Thanh toán vẫn nằm trọn trong màn hình.
- **Bấm đúp nút Thanh toán, bấm đúp hay giữ phím F9 chỉ ghi hóa đơn đang bán.** Trước đây, khi tắt In sau khi bán mà còn hóa đơn của khách khác đang chờ ở thẻ bên cạnh, lần bấm thứ hai ghi luôn hóa đơn đó.
- **Bán bằng điện thoại, chạm hai lần nút Dùng thông tin này ở hộp Giao hàng thì hộp chỉ đóng lại.** Trước đây lần chạm thứ hai rơi đúng vào nút Thanh toán nằm ngay bên dưới, hóa đơn vào sổ khi chưa chọn cách trả tiền. Hộp nào ở app cũng vậy: vừa đóng thì đúng chỗ vừa chạm nghỉ nhận bấm 0,4 giây.
- **Chạm hai lần vào tên hàng trong danh sách gợi ý chỉ thêm món đó.** Trước đây, trên điện thoại, lần chạm thứ hai có khi rơi vào nút tăng số lượng hay nút xóa của món khác trong giỏ mà không báo gì.
- **Bấm đúp nút xóa một món ở giỏ hàng, phiếu nhập, phiếu trả nhanh chỉ xóa món đó.** Trước đây món kế dồn lên đúng chỗ đó và bị xóa theo.
- Bấm đúp nút đổi tình trạng phiếu sửa chữa, nút Ngừng bán, Bán lại ở Hàng hóa: chỉ sang một bước. Trước đây bấm đúp Bắt đầu sửa là phiếu thành Sửa xong.
- **Mạng treo đúng lúc app tải hóa đơn vừa bán để in thì khách sau vẫn tính tiền được ngay.** Trước đây nút Thanh toán đứng ở "Đang ghi hóa đơn" tới 2 phút, bấm F9 không thấy gì, dù hóa đơn trước đã vào sổ. Quá 15 giây không tải được thì app in bản đang có trên máy, vẫn đúng số hóa đơn. Bán liền nhiều khách thì hóa đơn in ra theo thứ tự bán.
- Trang Phiên bản thôi ghi "chưa phát hành" ở bản đang chạy.

## 1.7.1 (29/12/2026)

Rà lại một lượt nữa mọi nút, mọi tên, mọi con số trên màn hình bằng năm loại tài khoản, nối nốt các chỗ còn là chữ thường. Có thay đổi cơ sở dữ liệu (0023, 0024): chỉ thêm bốn cột trống và một loại dòng công nợ, không sửa số liệu cũ.

**Sửa hóa đơn, gộp đơn không làm đứt liên kết**

- Sửa hóa đơn thì app ghi ra số mới và hủy số cũ. Từ bản này các thứ gắn với số cũ đi theo số mới: dấu sao, phiếu sửa máy của món đã bán, phiếu trả của lần đổi hàng. Hàng đang trên đường thì vẫn là **Đang giao**, trừ khi đổi bên giao hoặc người giao.
- Tiền chuyển khoản đã khớp tay cũng đi theo hóa đơn đã sửa, nếu số tiền chuyển khoản và tài khoản vẫn như cũ. Số tiền đã khác thì khoản đó về lại danh sách chờ để xem lại. Cảnh báo chưa thấy tiền mà đã xem rồi thì không báo lại.
- Gộp đơn đặt hàng thì dấu sao trên các đơn cũ chuyển sang đơn mới.

**Sửa chữa nối với công nợ và doanh thu**

- Khách lấy máy mà chưa trả đủ tiền sửa: gõ số khách trả ngay, phần còn thiếu tự vào công nợ của khách. Bấm vào dòng nợ là mở đúng phiếu sửa. Mở lại phiếu sửa thì phần tiền và phần nợ đều rút ra.
- Đang mở hộp trả máy mà máy khác vừa ghi lại tiền sửa thì app báo số mới để xem lại, không thu theo số cũ rồi tự ghi phần chênh thành nợ.
- Báo cáo tài chính có dòng **Cộng tiền sửa chữa**, gồm phần đã thu và phần khách còn nợ.

**Sang việc tiếp theo mà không phải tìm lại**

- Mở một khách: có nút **Bán hàng**, **Nhận sửa chữa**. Mở một nhà cung cấp: có nút **Nhập hàng**, **Đặt hàng nhập**. Mở một món hàng: có nút **Nhập hàng**, **Kiểm kho**, **Chuyển hàng**, **Xuất hủy**, in tem. Tên khách, tên hàng đã điền sẵn ở màn kế.
- Mở một hóa đơn: có nút **Thu nợ** điền sẵn phần hóa đơn đó còn thiếu, nút sang đơn giao, nút sang bảo hành. Mở một phiếu nhập: có nút **Trả nợ** và in tem đúng số vừa nhập.
- Bảng giá đã ngừng dùng thì bấm **Dùng lại** được, giá đã nhập vẫn còn.
- Bấm **Ngừng bán** mà món đó còn nằm trong combo, khuyến mại, đợt voucher đang chạy thì app nói rõ ở đâu.

**Tên, mã, con số đều bấm được**

- Tên người lập, người bán, người giao, nhân viên bấm vào là thấy đó là ai và đã lập những phiếu nào. Hai người trùng tên thì app cho chọn.
- Mã phiếu, mã khách, mã hàng nằm giữa một câu ghi chú, một dòng lịch sử hay một câu app vừa báo cũng bấm mở được. Ví dụ app báo phải hủy phiếu khác trước thì bấm thẳng vào mã trong câu đó.
- Tên quỹ, loại thu chi, nhóm hàng, nhóm khách, thương hiệu, bảng hoa hồng, vai trò bấm vào là ra danh sách của nó.
- Các con số ở Tổng quan, mọi báo cáo và trang Phân tích bấm vào là ra đúng những phiếu đã cộng thành số đó. Báo cáo Xuất nhập tồn và Công nợ cũng vậy. Riêng nợ nhà cung cấp thì phải được xem giá vốn hoặc được nhập hàng mới bấm mở được, vì trong đó có tiền của từng phiếu nhập.
- Trang Phân tích khách: bấm số khách mới, khách cũ, khách mua lại là ra danh sách những khách đó. Bấm số tiền của một độ tuổi, một giới tính, một tỉnh cũng vậy, nếu tài khoản được xem thông tin riêng của khách.
- Chỗ nào bấm được thì chữ màu xanh và có gạch chân, ở máy tính lẫn điện thoại.
- Hồ sơ khách và hóa đơn cho biết tin Zalo cảm ơn đã gửi chưa, chưa gửi thì vì sao.
- Từ một ca làm việc xem được ai làm ca đó. Từ danh sách người dùng xem được máy và báo động của từng người.
- Mở một phiếu thu, phiếu chi tiền mặt thì thấy tiền đó nằm trong ca của ai, bấm vào là sang đúng ca. Phiếu lương có hoa hồng thì bấm mở được các hóa đơn, các phiếu khách trả đã tính vào doanh thu của người đó.
- Danh sách chi nhánh: bấm số người dùng là thấy những ai vào được chi nhánh đó. Trang Zalo: bấm số khách đã đồng ý nhận tin là ra danh sách khách, và lọc khách theo ô **Tin Zalo cảm ơn** được.

**Thuế: hóa đơn phải điều chỉnh, thuế mua vào**

- Hóa đơn đã ghi số hóa đơn điện tử mà sau đó được sửa thì danh sách **Phải lập hóa đơn điều chỉnh** chỉ ra hóa đơn thay cho nó, và ghi số cho hóa đơn đó ngay tại dòng. Hủy hẳn thì ghi được số của hóa đơn điều chỉnh, số cũ vẫn giữ. Trước đây các dòng hóa đơn hủy cứ nằm mãi ở **Chưa lập**.
- Tổng quan nhắc còn bao nhiêu hóa đơn phải điều chỉnh mà chưa ghi số, bấm vào là tới đúng những dòng đó. Chỉ hiện khi bật Thuế GTGT.
- Số hóa đơn điện tử ghi trên hóa đơn, phiếu trả bấm vào là sang bảng kê thuế đúng ngày đó.
- Báo cáo **Thuế** (trước tên là Thuế bán ra) có thêm phần **Mua vào**: cộng tiền thuế đã ghi trên các phiếu nhập, trừ hàng trả nhà cung cấp, kèm mã số thuế và số hóa đơn của từng nhà cung cấp, xuất file được. Trước đây thuế gõ trên phiếu nhập chỉ nằm ở phiếu đó. Bấm tiền thuế trên một phiếu nhập hay một hóa đơn là sang đúng bảng kê ngày đó.
- Tiền sửa chữa và tiền mua dịch vụ không ghi thuế suất nên không có trong bảng kê. Báo cáo Thuế nay nói rõ trong kỳ còn bao nhiêu tiền như vậy, bấm vào là thấy từng phiếu, để kê thêm bằng tay khoản nào có hóa đơn thuế.

**Sửa sai**

- Báo cáo bán hàng theo ngày, theo tháng đếm thiếu hóa đơn bị hủy vào ngày khác, tháng khác. Tiền vẫn đúng, chỉ số hóa đơn bị thiếu.
- Trang Phân tích có chỗ lệch 1 đồng do làm tròn từng dòng.
- Đang nhập trong một hộp mà app hiện câu báo thì nút tắt câu báo bấm không ăn; trên điện thoại cú chạm đó còn trúng nút đóng hộp nằm ngay bên dưới, mất phần đang gõ. Nay tắt được ngay, và mã phiếu nằm trong câu báo đó cũng bấm mở được.

## 1.7.0 (chưa phát hành)

Nối các phần của app với nhau: đứng ở một khách, một món hàng, một phiếu hay một ca là bấm sang được mọi thứ liên quan. Có thay đổi cơ sở dữ liệu (0022): chỉ thêm ba cột trống và một loại phiếu thu chi, không sửa số liệu cũ.

**Khách hàng, nhà cung cấp, bên giao**

- Bấm vào một khách thấy đủ hóa đơn, đơn đặt, hàng đã mua, phiếu thu chi, đơn giao, máy đang bảo hành hoặc sửa, voucher của khách. Dòng **Đang có** ở đầu nhắc việc còn dở: đơn chưa giao xong, tiền cọc chưa dùng, máy đang sửa, voucher còn dùng được.
- Bấm vào một nhà cung cấp thấy đơn đã đặt, phiếu nhập, hàng đã nhập kèm giá lần gần nhất, phiếu trả, phiếu thu chi. Bấm vào một bên giao thấy các đơn đã giao và đang giao.
- Dòng nợ nào cũng mở được phiếu tạo ra nó, kể cả tiền thu hộ và phí giao.

**Hàng hóa, mua hàng**

- Bấm vào một món hàng thấy đơn đang chờ, khách đã mua, nhà cung cấp đã bán món đó, và nơi đang dùng nó: combo, khuyến mại, voucher, bảng hoa hồng. Số Khách đặt, Đặt nhà cung cấp ở danh sách bấm vào là ra đúng các đơn làm nên số đó.
- Đơn của khách thiếu hàng thì bấm **Đặt nhà cung cấp**: app điền sẵn số còn thiếu, sau khi trừ hàng đang có và hàng đang về. Hai đơn chỉ sang nhau.
- Lúc lập phiếu nhập, app cho biết giá nhập lần trước, số khách đang đặt, và đơn nào của nhà cung cấp đó còn chưa giao đủ.
- Hàng trong combo, mã voucher, chương trình khuyến mại, số lô, số máy trên hóa đơn đều bấm mở được. Phiếu còn nợ thì ghi thêm khách đang nợ, hoặc cửa hàng đang nợ nhà cung cấp, bao nhiêu lúc này.

**Kết ca, sổ quỹ**

- Màn mới **Sổ quỹ, Kết ca**: từng ca phải có bao nhiêu tiền, đếm được bao nhiêu, thừa hay thiếu. Người được lập phiếu thu chi bấm **Ghi vào sổ quỹ** thì phần thừa, thiếu thành một phiếu thu hoặc phiếu chi, để tiền mặt trên sổ bằng tiền trong két. Hủy phiếu đó thì ca trở lại chưa ghi, và chính người đã ghi tự hủy được.
- Ca lệch từ trước bản này cũng hiện ra để ghi, Tổng quan nhắc các ca trong 30 ngày gần đây. Khoản nào cửa hàng đã tự lập phiếu thu, phiếu chi rồi thì đừng bấm ghi, vì sẽ tính hai lần. App nhắc điều này trước khi ghi.
- Báo cáo Cuối ngày có thêm các ca trong ngày. Đối soát sổ sách kiểm thêm các phiếu ghi tiền thừa, thiếu.
- Phiếu thu chi chỉ rõ sinh ra từ đâu: hóa đơn, ca, phiếu sửa chữa, lương, voucher đã bán, tiền chuyển khoản đã về.

**Bảo hành, sửa chữa**

- Phiếu sửa chữa có nút **Xuất phụ tùng**: kho trừ ngay, phiếu sửa ghi món đã lấy và giá bán của món đó. Muốn hủy phiếu sửa thì hủy phiếu xuất trước để hàng về kho.
- Bấm vào số máy thấy cả đời của máy: nhập của ai, bán cho ai, đã sửa mấy lần.

**Tổng quan, nhân viên, khuyến mại, báo cáo**

- Tổng quan nhắc thêm: đơn của khách và đơn đặt nhà cung cấp quá hẹn, máy quá hẹn trả khách, khách nợ quá lâu, ca lệch chưa ghi sổ, ca quên kết, lương chưa trả. Bấm vào số nào là mở đúng danh sách của số đó.
- Bấm vào một nhân viên thấy hóa đơn đã bán, ca, máy đã sửa, đơn đã giao, khách phụ trách, lương và phiếu thu chi.
- Khuyến mại và voucher cho biết hóa đơn nào đã hưởng, đã giảm bao nhiêu. Nhóm khách, nhóm hàng, bảng giá, tài khoản ngân hàng, loại thu chi cũng mở được danh sách của mình. Tên hàng, tên khách trong báo cáo bấm vào là tới nơi.
- Chủ cửa hàng xem được ngay trên từng phiếu: ai đã lập, sửa, hủy phiếu đó và lúc nào.

**Chặn xóa nhầm**

- Hàng, đơn vị tính, nhóm hàng, nhóm khách, khách, nhân viên, người dùng, chi nhánh đang được nơi khác dùng thì app không cho xóa và nói rõ đang dùng ở đâu. Khuyến mại, voucher đã hết hạn hoặc đã dừng thì không cản.
- Đợt voucher cũ mà chi nhánh dùng nó đã bị xóa: muốn gia hạn thì phải chọn lại chi nhánh, app không tự cho dùng ở mọi nơi.
- Dấu sao trên phiếu tạm không còn bị mất khi lưu lại.

**Quyền xem không đổi:** ai không được mở một loại phiếu, hoặc phiếu thuộc chi nhánh khác, thì chỉ thấy chữ, không có chỗ bấm. Người chỉ xem được phiếu của mình thì các bảng ghi rõ là chỉ tính phiếu của họ, bấm vào phiếu người khác lập thì app nói vì sao không xem được. Phiếu thu chi mà tài khoản không hủy được thì không hiện nút Hủy phiếu.

## 1.6.7 (25/12/2026)

Rà lại toàn bộ mã, sửa các chỗ tính sai và các chỗ dễ mất việc đang làm. Có thay đổi cơ sở dữ liệu (0021): chỉ thêm chốt chặn, không sửa số liệu cũ.

**Quầy bán hàng khi mạng chậm**

- Bấm Thanh toán rồi quét luôn hàng của khách sau thì món đó không còn bị mất: app mở hóa đơn kế tiếp và đưa món vào đó. Hóa đơn đang ghi thì khóa lại cho tới khi ghi xong. Ghi không được thì app nói rõ hóa đơn nào.
- Bấm Thanh toán lúc giá của bảng giá vừa chọn hay khuyến mại chưa về: app đợi cho đủ số. Tiền không đổi thì app tự ghi tiếp, tiền đổi thì báo số mới để người bán xem lại. Mã vừa quét chưa hiện trong giỏ thì app bảo đợi, không ghi hóa đơn thiếu món.
- Đổi bảng giá đúng lúc mất mạng: vẫn bán được theo giá lưu trên máy, có mạng lại thì app tự lấy giá mới nhất và báo.
- Còn sóng mà máy chủ không trả lời quá 20 giây thì coi như mất mạng: hóa đơn giữ trên máy rồi tự gửi, không ghi hai lần. Trước đây màn hình đứng mãi ở Đang ghi hóa đơn.
- Mạng đứt lúc đang sửa hóa đơn, bán có giao hàng, dùng voucher hay điểm: app dặn bấm Thanh toán lại khi có mạng, và xem danh sách Hóa đơn trước nếu muốn lập lại từ đầu, vì hóa đơn có thể đã vào sổ.

**Giá và khuyến mại ở quầy**

- Quầy mở qua nửa đêm: chương trình hết hạn hôm qua không còn trừ tiền của hóa đơn hôm nay, chương trình bắt đầu hôm nay thì có ngay.
- Bỏ khách ra khỏi hóa đơn thì giá quay về bảng giá trước khi chọn khách. Trước đây giá riêng của nhóm khách vẫn nằm lại cho khách lẻ.
- Đổi qua lại các bảng giá thật nhanh: giá trong giỏ luôn là giá của bảng đang chọn.
- Giảm theo phần trăm hoặc gõ thẳng giá bán thì đổi số lượng, đơn giá là tiền giảm tự tính lại. Gõ số tiền giảm của cả dòng thì giữ đúng số đã gõ.
- Cửa hàng đổi giá lúc món đang nằm trong giỏ: dòng đó hiện nút "Giá bán nay là" để bấm lấy giá mới. Người không có quyền sửa giá được báo rõ hàng nào đổi giá.
- Không tải được danh sách khuyến mại thì app báo và có nút Tải lại.
- Đang bán nửa cân mà bấm nút Bớt thì giữ nửa cân, không nhảy lên một cân.

**Không mất việc đang làm**

- Đang lập phiếu dở mà bấm sang trang khác, đổi chi nhánh hay đăng xuất thì app hỏi trước.
- Hai người cùng sửa một món hàng hoặc một khách: app chỉ ghi ô mỗi người vừa đổi, nên người lưu sau không đè giá bán, hạn mức nợ người trước vừa sửa.
- Còn hóa đơn bán lúc mất mạng chưa gửi thì chưa cho đăng xuất, ở màn nào cũng vậy. Lúc kết ca app nhắc trước. Hóa đơn chờ gửi nằm ở chi nhánh khác cũng được nhắc.

**Tính đúng hơn**

- Chấm công vào sau giờ hết ca: làm thêm tính từ lúc vào, không tính quãng chưa có mặt.
- Hóa đơn bán lúc mất mạng xét khuyến mại, voucher, ngày sinh của khách theo lúc bán, không theo lúc gửi lên.
- Phiếu trả nhà cung cấp ghi kèm phần thuế của hàng trả lại. Tiền không đổi.
- In lại hóa đơn cũ mà khách đã trả bớt nợ: mã QR chỉ đòi đúng số khách còn nợ, dòng Còn nợ ghi rõ là số lúc mua.
- Báo cáo cuối ngày đang lọc theo bảng giá thì không đặt cạnh quỹ đầu kỳ và tồn quỹ của cả ngày.
- Bảng kê thuế quá 20.000 dòng thì báo rõ là mới hiện một phần. Phiếu trả đã lập hóa đơn điều chỉnh rồi bị hủy vẫn nằm trong danh sách phải lập lại.
- Đối soát hằng ngày xem thêm ba mục: điểm của khách, số lượng đã trả, tiền hàng đã trả.

**Chặn ghi nhầm**

- Tài khoản quỹ đã ngừng dùng thì không nhận khoản thu, chi mới. Hủy hay sửa phiếu cũ thì tiền vẫn về đúng tài khoản đó.
- Khách, nhà cung cấp, bên giao đã ngừng giao dịch thì không lập phiếu mới được, đơn đang giao cũng không chuyển sang bên giao đã ngừng. Trả hàng, thu nợ, sửa phiếu cũ vẫn làm được.
- Một phiếu trả không kê hai lần cùng một số serial. Phiếu sửa chữa chỉ chọn được thợ đang làm ở chi nhánh. Chấm công chỉ theo ca của chi nhánh mình. Hồ sơ nhân viên chỉ gắn được tài khoản đăng nhập làm cùng chi nhánh với người sửa.
- Nút Bỏ lọc ở Sổ quỹ xóa cả các ô ở phần Tìm theo từng ô.
- Chọn một mục mà người khác vừa xóa (nhóm hàng, bảng giá, loại thu chi) thì app nói đúng chuyện đó và nhắc tải lại trang, trước đây báo nhầm là không xóa được.
- Cơ sở dữ liệu tự chặn việc thêm, sửa, xóa dòng hàng, thành phần, khuyến mại và voucher của chứng từ đã ghi, kể cả khi mã chương trình có lỗi.

## 1.6.6 (24/12/2026)

Bốn cách tính chủ cửa hàng đã chọn. Có thay đổi cơ sở dữ liệu (0020): thêm một cột trống, không sửa số liệu cũ.

- **Sửa hóa đơn thì khuyến mại tính lại theo số lượng mới.** Trước đây app giữ số tiền giảm cũ và nhắc xem lại. Nay phần giảm nhờ chương trình và nhờ nhóm khách tự tính lại, kể cả khi chương trình đã hết hạn, miễn là vẫn khách đó. Mức giảm người bán tự gõ thì giữ nguyên. Mở hóa đơn cũ ra mà chưa sửa gì thì số tiền không đổi.
- **Tiền nhờ thu hộ không tính vào hạn mức nợ.** Khách gần hết hạn mức vẫn đặt giao thu hộ được, và các đơn đang giao không chiếm hạn mức của lần mua chịu sau. Hàng bị hoàn về thì khoản đó lại tính. Bớt tiền thu hộ của đơn đang giao mà làm khách nợ quá hạn mức thì cần người có quyền điều chỉnh công nợ. Hàng hoàn về mà vẫn giữ hóa đơn cũng vậy; lúc bấm Đang chuyển hoàn thì app vẫn ghi và báo ở An ninh. Khách trả bớt hàng thì phần không tính cũng bớt theo.
- **Nhập hàng trả nhiều hơn tiền trong quỹ thì app hỏi lại**, giống phiếu chi, gộp cả chi phí khác vào một lần hỏi. Người nhập hàng không được xem sổ quỹ thì chỉ được báo là không đủ, không thấy quỹ còn bao nhiêu.
- **Phiếu lương ghi số giờ làm thêm và cách tính**: một giờ thường là bao nhiêu, làm thêm mấy giờ, nhân hệ số nào, phần ngày lễ riêng. Có trên màn hình và trên bản in. Bảng lương đã chốt từ trước hiện như cũ.

## 1.6.5 (24/12/2026)

- Sửa lỗi: lập phiếu nhập, kiểm kho, xuất hủy, chuyển hàng xong mà mạng chậm thì phiếu vừa ghi còn nằm trên màn cho tới khi danh sách tải xong. Bấm lần nữa lúc đó là ghi thành hai phiếu, vào lại Lập phiếu thì phiếu mới còn nguyên các dòng cũ. Nay ghi xong là hai nút khóa lại, và vào lại luôn ra phiếu trắng.
- Lần cập nhật bị ngắt đúng lúc vừa dựng xong bản mới: mở app lên vẫn là bản cũ với sổ cũ, không tự nâng cấp sổ mà chưa kiểm.
- Mở quầy nhẹ hẳn khi có nhiều bảng giá. Trước đây mỗi bảng giá là một lần tải lại cả danh sách hàng để dành bán lúc mất mạng (53 bảng giá là 54 lần). Nay tải danh sách hàng một lần, kèm một lần cho giá riêng của mọi bảng giá.
- Trang Tổng quan đỡ tốn sức máy chủ hơn, nhất là khi xem dài ngày: xem cả năm nhanh gần gấp đôi. Số liệu giữ nguyên.
- Sửa lỗi: thỉnh thoảng bấm thanh toán, thu nợ hay hủy phiếu thì báo không kết nối được máy chủ, phải bấm lại, dù mạng và app đều bình thường. Lệnh lỗi không vào sổ nên không mất và không ghi trùng. Nguyên nhân là app đóng đường nối rảnh sớm hơn Cloudflare, nay giữ lâu hơn.
- Sửa lỗi: vài người cùng mở báo cáo nặng (Tổng quan, Cuối ngày, Phân tích kinh doanh) trên sổ lớn thì thỉnh thoảng có báo cáo báo lỗi, phải mở lại. Cơ sở dữ liệu hết bộ nhớ dùng chung vì mỗi báo cáo chia cho nhiều tiến trình đọc. Nay mỗi báo cáo một tiến trình, tốc độ không giảm.
- Sửa lỗi: rớt mạng đúng lúc phiếu vừa vào sổ, sửa số rồi bấm lại thì màn hình báo đã xong theo số mới, trong khi sổ giữ số cũ. Nay app nói rõ phiếu nào đã ghi từ lần bấm trước để mở ra chỉnh lại. Áp dụng cho phiếu kho, thu nợ, trả nhà cung cấp, sổ quỹ, chuyển quỹ, tạm ứng, trả lương, trả hàng.

## 1.6.4 (24/12/2026)

- Mỗi lần cập nhật, máy tự kiểm có mất dữ liệu không: giữ một bản sổ trước khi đổi, nâng cấp, rồi so từng dòng của mọi bảng cùng tổng tiền hóa đơn, tiền trong quỹ, công nợ, tồn kho từng chi nhánh. Thiếu hay sai dù một dòng thì tự trả sổ về đúng như trước và chạy lại bản cũ. Kết quả từng lần ghi trong tệp `nhat-ky-kiem-du-lieu.txt`.

## 1.6.3 (chưa phát hành)

- Mở lại trình duyệt khi đang có nhiều thẻ Bán hàng: mỗi thẻ về đúng giỏ của mình, không dồn giỏ về một thẻ. Nhiều thẻ mở cùng lúc thì giỏ của thẻ đã đóng chỉ về một thẻ. Giữ được giỏ riêng cho tới 60 thẻ.
- Sửa lỗi: ở các ô tìm có gợi ý, gõ lại đúng chữ vừa tìm thì kết quả cũ hiện ra ngay trong lúc đợi máy chủ. Bấm nhanh là lấy số tồn, giá của lần tìm trước, nên khi kiểm kho làm đúng câu app chỉ (bỏ dòng, thêm lại) vẫn có thể bị báo món vừa được kiểm. Nay luôn đợi kết quả mới.

## 1.6.2 (chưa phát hành)

- Danh sách sổ quỹ, danh sách phiếu, chi tiết phiếu và xuất chi tiết đỡ tốn sức máy chủ hơn hẳn khi nhiều người dùng cùng lúc. Trước đây mỗi lần mở, máy mất nhiều giờ để tính cách đọc các bảng tên người, tên chi nhánh hơn là đọc dữ liệu. Nội dung hiện ra giống hệt.

## 1.6.1 (chưa phát hành)

- Sửa lỗi: mở quầy bán hàng ở hai thẻ trình duyệt trên cùng một máy thì thẻ sau hiện luôn giỏ của khách bên thẻ trước, và hai giỏ ghi đè lên nhau. Bán xong ở thẻ này thì hóa đơn của khách bên thẻ kia bị báo "đã được ghi" mà không vào sổ. Nay mỗi thẻ giữ giỏ riêng. Đóng thẻ khi giỏ còn hàng thì lần mở quầy sau vẫn thấy lại giỏ đó.
- Hai người cùng kiểm một món, người gửi sau nay được chỉ đúng cách làm tiếp: bỏ riêng dòng đó, thêm lại rồi đếm lại. Câu cũ bảo mở lại phiếu, làm theo thì mất các dòng đã đếm mà vẫn không gửi được.

## 1.6.0 (chưa phát hành)

So lại từng danh sách với app đang dùng, viết thêm phần còn thiếu. Có thay đổi cơ sở dữ liệu (0019), chỉ thêm, không sửa số liệu cũ.

**Mọi danh sách**

- Nút **Chọn cột** chuyển từ cuối bảng lên góc trên bên phải, có ô tích cho từng cột, nút Hiện hết và nút Về như ban đầu.
- **Tìm theo từng ô**: tìm riêng theo ghi chú, tên hàng, khách, số lô, serial, mã vận đơn, mã phiếu liên quan, nội dung chuyển khoản. Gõ nhiều ô thì dòng phải khớp đủ các ô.
- **Dấu sao**: bấm ngôi sao ở đầu dòng hàng hóa, phiếu, sổ quỹ để nhớ dòng cần để ý, rồi lọc riêng các dòng đó. Mỗi người có dấu sao riêng.

**Hàng hóa**

- Thêm cột và ô lọc **Người tạo**, thêm cột **Hình ảnh** riêng. Hàng có từ trước lấy người tạo trong lịch sử thao tác, không tìm được thì để trống.
- Nút **Nhập hàng** và **Đặt hàng nhập** ngay ở từng món. Chọn nhiều món để nhập, đặt hoặc in tem một lần.

**Phiếu**

- **Xuất chi tiết**: file Excel mỗi dòng là một món hàng của phiếu, theo đúng các ô lọc đang chọn. Cần quyền xuất dữ liệu.
- Chọn nhiều phiếu để **in một lần**, mỗi phiếu một tờ, tối đa 50 phiếu.
- **Gộp đơn**: nhiều đơn đặt hàng của cùng một khách thành một đơn, giữ đủ hàng, giá, giảm giá và tiền cọc. Đơn cũ chuyển sang Đã hủy và ghi rõ gộp vào đơn nào. Đơn đã giao một phần, đơn khác nơi giao thì không gộp. Khách chuyển khoản ghi mã đơn cũ vẫn khớp vào đơn mới.
- **Đổi người bán** cho nhiều hóa đơn một lần.
- Thêm cột **Chi nhánh**.

**Khách hàng**

- **Đổi người phụ trách** cho nhiều khách một lần.

## 1.5.4 (chưa phát hành)

- Thêm chế độ thử, mặc định tắt. Lúc bật: đặt được mật khẩu 123456 và app không hỏi mã 6 số nào. Có hai mức: chỉ mở trong mạng nhà của chủ cửa hàng, hoặc mở cho cả internet để thử nối nhiều máy.
- Mở cho cả internet thì ai đoán ra 123456 cũng vào được, nên app tự sao lưu trước khi mở, không cho đổi mã hai bước, không cho nối Zalo hay đổi cài đặt đọc tin ngân hàng, không cho thêm, sửa tài khoản chủ. Khóa về mạng nhà là đăng xuất hết và gỡ mọi máy nhận trong lúc thử.
- Lúc thử vẫn giữ hạn số máy của mỗi tài khoản, vẫn báo cho chủ khi có máy mới, và có dòng nhắc trên mọi màn hình.
- Tắt chế độ thử thì phải đổi hết mật khẩu 123456 trước. Tắt xong mọi người đăng nhập lại, mã 6 số được hỏi như cũ.
- Mạng nhà đổi địa chỉ lúc đang khóa về mạng nhà thì bấm đúp tệp Mo-Lai-Mang-Nha ở màn hình chính của máy chủ.
- Bài thử sao lưu không còn báo đỏ ngẫu nhiên: đợi đúng đoạn nhật ký vừa đóng rồi mới kiểm.

## 1.5.3 (24/12/2026)

- Sửa lỗi: đang làm ở chi nhánh thứ hai mà bấm Thêm nhân viên thì hồ sơ mặc định thuộc chi nhánh đầu, thêm xong không thấy trong danh sách. Nay mặc định là chi nhánh đang làm.
- Sửa lỗi: hai người cùng mở một trang Thiết lập thì người lưu sau đè ô người trước vừa đổi. Nay chỉ lưu ô vừa sửa.
- Ra vào quầy bán hàng liên tục không còn tải lại toàn bộ danh mục hàng của từng bảng giá mỗi lần mở. Bản lưu để bán lúc mất mạng vẫn mới lại sau tối đa 10 phút.
- Sao lưu tới từng phút nhẹ đi nhiều: nhật ký ghi được nén trước khi mã hóa, và bản chép ra ngoài cũng được dọn sau khoảng hai đến ba tuần. Trước đây bản ngoài không bao giờ được dọn, để lâu sẽ đầy ổ.
- Phục hồi tới từng phút chỉ mở đoạn nhật ký nào cần tới, không bung hết ra ổ. Các đoạn đã cất trước bản này vẫn dùng được. Nhật ký dài, máy chậm thì lệnh đợi đọc hết rồi mới xuất, không bao giờ xuất bản còn thiếu.
- Sửa lỗi: mạng đứt đúng lúc đang nhận trả lời của máy chủ thì app coi dữ liệu là rỗng, làm màn hình báo lỗi. Nay app tự gọi lại; với lệnh ghi thì báo không kết nối được, bấm lại không bị ghi hai lần.
- Sửa lỗi: mạng chớp một cái đúng lúc quầy đang tìm hàng thì quầy lấy giá trong bản lưu trên máy, có thể đã cũ vài phút. Nay app gọi lại máy chủ một lần rồi mới dùng bản lưu, nên hàng vào giỏ đúng giá của bảng giá đang chọn.
- Một màn bị lỗi thì chỉ màn đó hiện báo lỗi, thanh menu vẫn dùng được và sang màn khác là làm tiếp, không phải tải lại. Lỗi gì, ở màn nào được ghi vào nhật ký máy chủ để tìm ra mà sửa; trước đây không ghi lại.
- Báo cáo bán hàng, màn Tổng quan và đối soát nhanh hơn nhiều khi sổ dài: chỉ đọc hóa đơn của chi nhánh và kỳ đang xem, không chép hết sổ ra ổ đĩa trước rồi mới lọc. Số liệu ra giống hệt.
- Có thay đổi cơ sở dữ liệu (0018), chỉ thêm chỉ mục và cách đọc, không đụng số liệu.

## 1.5.2 (24/12/2026)

- Tài khoản chủ cửa hàng dùng được trên tối đa 7 máy. Máy mới của chủ vẫn chỉ gõ mật khẩu và một mã trong ứng dụng xác thực. Các tài khoản khác vẫn 2 máy.
- Chủ đổi sang vai trò khác thì chỉ giữ 2 máy dùng gần nhất.
- Màn An ninh ghi đúng lần dùng gần nhất của máy đang giữ đăng nhập, để không gỡ nhầm máy đang dùng.
- Có thay đổi cơ sở dữ liệu (0017), chỉ nới số chỗ cho máy, không đụng số liệu.

## 1.5.1 (24/12/2026)

- Sửa lỗi: gõ đường dẫn không có thật (ví dụ mở dấu trang cũ) thì hiện "Không có trang này" thay vì trang báo lỗi.
- Sửa lỗi: mở In tem từ trang hàng hóa lúc mạng chậm rồi thêm món khác ngay thì món vừa thêm bị mất.

## 1.5.0 (24/12/2026)

Bổ sung ô nhập, cột và ô lọc còn thiếu, cùng hai màn mới: **Mua dịch vụ** và **Xuất dùng nội bộ**. Có thay đổi cơ sở dữ liệu (0016), chỉ thêm, không sửa số liệu cũ. Không dùng ô mới thì cách tính tiền, kho, nợ, quỹ ra đúng như bản 1.4.4. Danh sách đủ từng trường: `replica/truong.csv`.

**Mọi danh sách**

- Nút **Chọn cột**: bật thêm cột muốn xem, máy nhớ cho lần sau. Cột mới đa số tắt sẵn để bảng không bị chật.

**Bán hàng**

- **Thu khác** chọn được khoản có sẵn (tiền công, tiền giao), hóa đơn in ghi rõ tên từng khoản.
- Đưa hàng vào giỏ từ Excel, thêm hàng mới, lập phiếu thu, thu nợ khách ngay ở quầy.
- **In báo giá** cho khách xem trước, ở quầy và ở đơn đặt hàng. Mẫu báo giá chỉnh ở Thiết lập, Mẫu in.
- Chọn khách đang có nợ quá hạn thì quầy báo số ngày và số tiền. Chỉ báo, không chặn bán.
- Đơn đặt ghi kênh bán, nơi giao, bên giao, cân nặng, kích thước, khai giá; lúc giao tự điền lại. Tắt được việc nhận đặt hàng khi đã hết tồn.
- Giao hàng thêm tỉnh, phường, cân nặng, kích thước, khai giá, dịch vụ, người giao, giờ giao xong.
- Trả hàng, đổi hàng: nhắc món tặng và voucher đã tặng kèm hóa đơn. Hàng còn lại không đủ mức được tặng thì voucher tặng kèm hết dùng được, hủy phiếu trả thì dùng lại được.
- Trả hàng, đổi hàng: thêm ô **Thu khác hoàn lại** để trả lại khách tiền công, tiền giao đã thu. Không hoàn quá số đã thu, điểm và báo cáo trừ theo.
- Sửa lỗi: gõ tiếp trong lúc hóa đơn trước đang in có khi mất chữ vừa gõ.

**Hàng hóa, giá**

- Tới 5 ảnh, trọng lượng, thuộc tính, mẫu ghi chú, giá theo từng bảng giá ngay trong form. Nhóm hàng 3 cấp. Danh mục thuộc tính, đơn vị tính.
- Tắt được Bán trực tiếp, Tích điểm; chọn chi nhánh kinh doanh cho từng hàng.
- Đánh dấu nhiều hàng để đổi nhóm, ngừng bán, xóa. Lọc theo thuộc tính, nhà cung cấp, thời gian tạo, dự kiến hết hàng.
- Bảng giá: xem 5 bảng cạnh nhau, đổi giá hàng loạt theo công thức. File Excel nhận thêm 10 cột; ô để trống thì giữ số cũ.
- Sửa lỗi: bấm Sửa hàng lúc mạng chậm rồi nhập ngay thì phần vừa nhập có thể mất. Nay form đợi tải đủ mới cho nhập.

**Khách hàng, nhà cung cấp**

- Ngày sinh, giới tính, căn cước, ảnh, người phụ trách, thông tin xuất hóa đơn, nhiều nơi nhận hàng. Xóa dữ liệu cá nhân của khách thì xóa cả các ô này.
- Lọc theo nợ, số ngày nợ, tổng bán, sinh nhật, khu vực; có sẵn nhóm khách mới, mua gần đây, lâu chưa quay lại, sinh nhật tháng này.
- Nhập danh sách từ Excel (không nhập nợ và điểm). Nhóm nhà cung cấp. Cấn trừ nợ khi một người vừa mua vừa bán cho cửa hàng.
- Thiết lập chọn được ô nào bắt buộc khi thêm khách.

**Nhập hàng, kho**

- Người làm phiếu, thuế từng dòng, nhiều khoản chi phí nhập có tên, giá vốn và giá trị từng dòng.
- Kiểm kho từ file Excel, lọc hàng khớp, hàng lệch, hàng chưa kiểm.
- Nhận hàng chuyển thiếu: gõ số thực nhận, phần thiếu tự về lại kho gửi.
- Hóa đơn, phiếu nhập: xem các lần thanh toán, sửa ghi chú và người bán sau khi lập. Tháng đã chốt lương thì không đổi được người bán.

**Sổ quỹ**

- Loại thu chi, người nộp nhận, chuyển quỹ, in phiếu, lọc theo nhiều ô. Tài khoản ngân hàng chọn được chi nhánh nào dùng.

**Khuyến mại, voucher**

- Thêm tặng hàng, giảm giá hàng mua kèm, tặng voucher; nhiều mức; chạy theo giờ, thứ, ngày, tháng, sinh nhật; giới hạn số lần mỗi khách, nhóm khách, người bán.
- Chương trình và hoa hồng đặt cho một nhóm thì tính cả nhóm con. Hoa hồng tính theo món không tính cho hàng tặng.
- Voucher phát hành theo đợt, tặng hoặc bán, dùng nhiều voucher trên một hóa đơn.

**Nhân viên, báo cáo**

- Hồ sơ nhân viên đủ thông tin, mẫu lương, lương dự kiến theo lịch làm, nợ và tạm ứng. Căn cước, số tài khoản chỉ người được xem lương mới thấy.
- Báo cáo cuối ngày có Mối quan tâm và xuất file. Thêm báo cáo giảm giá, trả hàng, đặt hàng, giá trị kho, xuất nhập tồn chi tiết, ai bán, ai mua. Kết quả kinh doanh xem tới 12 kỳ cạnh nhau.
- Phân tích khách theo tuổi, giới tính, tỉnh và 10 khách nợ lâu nhất.

## 1.4.4 (23/12/2026)

Sửa những chỗ tìm được khi bấm thử từng màn trên cửa hàng thật. Không đổi cơ sở dữ liệu. Cách tính tiền hàng, nợ, quỹ và quyền giữ nguyên.

**Bán hàng**

- Sửa hoặc sao chép hóa đơn có voucher, có trả bằng điểm: phần giảm nào ra phần đó, không gộp thành giảm tay. Sửa hóa đơn thì giữ voucher cũ, sao chép thì không mang voucher theo.
- **Chia nhiều phương thức:** gõ số tiền của cách thứ nhất, cách thứ hai tự nhận phần còn lại.
- **Combo có công thợ:** combo nhận cả dịch vụ, ví dụ gói thay nhớt gồm nhớt, lọc và công. Kho chỉ trừ hàng thật, công thợ ghi tên trên hóa đơn.
- Món đang nằm trong combo hoặc công thức sản xuất thì không đổi loại được, app nói đang nằm trong gói nào.
- Tìm hàng: tên bắt đầu bằng chữ vừa gõ đứng trước. Dịch vụ không còn hiện Tồn 0.
- Laptop màn thấp: nút Thanh toán luôn thấy ở cuối cột tiền.
- Tìm khách, nhà cung cấp: gõ đủ tên, mã hay số điện thoại thì người đó đứng đầu gợi ý, kể cả khi đông khách.
- Bán xong gõ ngay tên khách cho hóa đơn sau thì gợi ý không biến mất, con trỏ không nhảy về ô tìm hàng.

**Hàng hóa, kho**

- **Lưu và thêm tiếp** đưa con trỏ về ô tên, giữ nhóm, đơn vị và loại. Bảng giá: gõ giá rồi Enter thì xuống dòng dưới.
- Mở phiếu kho là gõ tìm hàng được ngay. Còn nợ mà chưa chọn nhà cung cấp, thiếu số lô hay serial thì phiếu báo ngay và chưa cho bấm. Giá nhập bằng 0 thì hộp xác nhận nhắc lại.
- Trả nhà cung cấp: ô số lượng không vượt quá số còn trong kho.
- Chuyển hàng: chỉ có một chi nhánh khác thì tự chọn. Câu báo sau khi gửi đơn đặt và chuyển hàng nói rõ còn chờ gì.
- Phiếu đã hủy hiện lý do hủy.

**Giao hàng, báo cáo**

- Khách đã trả trước tiền thì số nhờ bên giao thu hộ tự trừ phần trả trước, màn bán ghi rõ dòng **Trừ vào tiền khách trả trước**. Trước đây app ghi thu hộ cả hóa đơn, đến lúc bấm Đã giao xong lại báo số thu hộ sai.
- Bấm vào đơn giao thấy người nhận, điện thoại, địa chỉ. Bấm **Đã giao xong** thì luôn hỏi lại.
- Báo cáo cuối ngày của ngày đông khách mở nhẹ hơn: hiện trước 100 phiếu, bấm **Hiện thêm** thì ra đủ, in ra giấy luôn đủ. Quá 1.000 phiếu thì có câu báo danh sách bị cắt, số tổng vẫn đúng.
- Phân tích theo kênh bán: hàng trả tính vào đúng kênh của hóa đơn, tổng các kênh không còn vượt 100%.

**Nhân viên**

- Lịch làm, bảng công tháng, bảng lương và hộp xếp lịch có ô tìm nhân viên. Đang tìm thì nút Chọn hết chỉ chọn những người đang hiện.

**Chung**

- Phiếu sửa chữa: ô tìm nằm ngay trên danh sách. Trước đây trên điện thoại hay cửa sổ hẹp phải mở Bộ lọc mới thấy.
- Có nhiều tài khoản ngân hàng mà mạng chậm, bấm thu hay trả tiền trước khi ô Tài khoản kịp hiện: tiền vào đúng tài khoản mà app vẫn chọn sẵn (tài khoản đã khai số để nhận mã QR), không vào tài khoản có tên xếp đầu.
- Mở app ở hai cửa sổ cùng làm việc thì không còn bị đưa ra màn đăng nhập trong khi phiên vẫn còn.
- Đổi trang nhẹ hơn: cửa hàng chưa bật khớp tiền chuyển khoản thì app không hỏi máy chủ số khoản chưa về mỗi lần đổi trang.
- Hộp xác nhận mà bị lỗi thì báo ngay trong hộp. Gõ số quá lớn thì có câu báo, không lặng lẽ đổi số. Enter lưu được các hộp ngắn.
- Bấm **Xem ngay** ở dải báo động an ninh thì báo động nằm trên cùng.
- Cập nhật bản mới xong, máy nào mở app cũng nhận đúng bản mới, không trắng màn hình vì tệp cũ.
- Google và các trang tìm kiếm không đưa trang đăng nhập của cửa hàng vào kết quả.

## 1.4.3 (23/12/2026)

- Chủ cửa hàng đăng nhập ở máy mới chỉ phải gõ một mã: mã 6 số trong ứng dụng xác thực. Trước đây gõ xong còn bị hỏi thêm mã duyệt máy. Nhân viên vẫn phải có mã chủ đọc, và mỗi tài khoản vẫn chỉ dùng 2 máy.
- Màn "Máy này chưa được duyệt" ghi rõ mã cần gõ không phải mã trong Microsoft Authenticator hay Google Authenticator.

## 1.4.2 (23/12/2026)

- Mở app từ internet bằng địa chỉ `http://` thì tự chuyển sang `https://`, để mật khẩu luôn được mã hóa trên đường đi. Gửi mật khẩu qua `http://` thì app từ chối.

## 1.4.1 (23/12/2026)

Ba chỗ tính tiền đổi theo lựa chọn của chủ cửa hàng. Bảng lương đã chốt và ca đã kết giữ nguyên số cũ.

- **Lương theo ca:** chấm chưa đủ công của ca thì trả đúng phần đã chấm, nửa công là nửa ca. Trước đây chấm nửa công vẫn trả đủ một ca. Ca đặt sẵn 0,5 công làm đủ vẫn là một ca. Chấm nhiều hơn công của ca vẫn trả một ca.
- **Làm thêm ngày lễ:** tiền làm thêm cũng nhân hệ số ngày lễ.
- **Kết ca:** người khác hủy hay sửa phiếu tiền mặt mà ca đã ghi phiếu đó còn mở thì tiền trừ hay cộng đúng ở ca đó. Ca đã kết rồi thì tính vào ca người hủy, như trước. Báo cáo cuối ngày của thu ngân tính theo cùng cách.
- Bật **Dùng ca làm việc**, bán ở máy này đúng lúc kết ca ở máy kia thì hóa đơn vào đúng ca đó, hoặc app nhắc mở ca. Trước đây hóa đơn có thể không vào ca nào.
- Khớp tay chuyển khoản đúng lúc hóa đơn vừa bị hủy thì báo rõ phiếu không còn, không báo lỗi máy chủ.

## 1.4.0 (23/12/2026)

Bản này sửa những chỗ tìm được khi dùng thử từng tính năng 50 lần, trên máy tính và điện thoại.

**Bán hàng**

- Quét mã liên tiếp thật nhanh không còn mất hàng. Mở nhiều hóa đơn cùng lúc trên điện thoại không còn đẩy nút ra ngoài màn.
- Trên điện thoại, số tiền phải trả và nút **Thanh toán** luôn nằm ở đáy màn. Danh sách hàng, hóa đơn, khách hiện thành thẻ, không phải vuốt ngang. Bộ lọc gập lại.
- Ô số lượng nhận cả dấu chấm lẫn dấu phẩy. Câu báo có nút tắt và không che nút.
- Quầy ghi rõ voucher giảm bao nhiêu tiền.

**Hàng hóa, kho**

- Phiếu nhập lưu tạm nhớ cách trả và tài khoản trả. Nhập một đơn đặt làm nhiều lần thì giảm giá chia theo số lượng thật nhận, trước đây lần nào cũng trừ đủ.
- Mã hàng chỉ khác chữ hoa, chữ thường không còn tạo được hai hàng. Xuất hàng ra Excel rồi nhập lại không bị từ chối vì giá vốn lẻ.
- Lọc và sắp theo tồn tính cả combo. Đổi ảnh thì mọi nơi hiện ảnh mới. Trả hàng lần hai chỉ còn lô, serial chưa trả.
- Xuất file lấy đủ mọi dòng, trước đây dừng ở 5.000.
- Phiếu tạm có nút **Làm tiếp** ở đầu. Nút lưu bị mờ thì ghi rõ còn thiếu gì.

**Khách, tiền, báo cáo**

- Hủy phiếu thu nợ, trả nợ thì phần chiết khấu trên phiếu cũng được hoàn, kể cả phiếu lập từ trước.
- Chi phí ở Phân tích kinh doanh không tính phiếu chi đã hủy. Phân tích hàng hóa đếm đủ, trước đây dừng ở 200.
- Dán tin chuyển khoản thì báo ngay khớp hóa đơn nào hoặc vì sao chưa khớp. Sổ quỹ tìm được theo nội dung, gõ không dấu.
- Kết ca: ô tiền đếm được để trống, kết xong có bản tóm tắt. Đổi kỳ báo cáo khi mạng chậm thì số cũ mờ đi cho tới khi có số mới.

**Nhân viên, lương**

- Một ngày chấm chung hoặc chấm theo ca, không cộng cả hai. Chấm hàng loạt bỏ qua ngày đã chấm và ghi rõ của ai. Ngày bị chấm trùng từ trước phải mở ra bấm thay.
- Người đã nghỉ việc còn lương chưa trả vẫn hiện trong bảng lương. Chốt cả bảng không hỏng vì một người, và để riêng người đã nghỉ đang hưởng lương tháng cho chủ xem lại.
- Chấm chung cả ngày ở hai chi nhánh: nửa ngày mỗi nơi được, quá 1 công thì app chặn.
- Ứng lương, trả lương làm quỹ âm thì app hỏi lại như phiếu chi.
- Phân quyền: thanh Lưu bám đáy màn, rời trang khi chưa lưu thì app hỏi. Lịch sử thao tác ghi tên tiếng Việt và ghi rõ quyền nào được thêm, bớt.

## 1.3.3 (22/12/2026)

- Tiền chuyển khoản: đọc tin ngân hàng chặt hơn. App chỉ lấy số tiền ở phần ngân hàng viết, và bỏ qua tin không chắc chắn thay vì đoán.
- Hai lần chuyển giống hệt nhau mà tin không ghi giờ nay được ghi đủ. Dán tay một tin app đã có thì app hỏi lại.
- Khách yêu cầu xóa dữ liệu: nội dung chuyển khoản chưa khớp nhưng có mã hóa đơn hoặc số điện thoại của khách cũng được xóa. Chủ cửa hàng xóa được nội dung của từng khoản.

## 1.3.2 (22/12/2026)

- Đổi số điện thoại của khách thì app hỏi lại khách có nhận tin Zalo không, không tự nhắn vào số mới.
- Chọn mẫu tin Zalo: mẫu chừa quá ít chỗ cho mã xem điểm thì app không nhận và nói rõ cách tạo lại, để khách không nhận đường dẫn hỏng.
- App từ chối địa chỉ viết kiểu đi lùi, như `/diem/../api`, để phần mở riêng ra internet không bị lách.

## 1.3.1 (22/12/2026)

- Trên điện thoại và cửa sổ hẹp, các màn Hàng hóa, Hóa đơn, Khách hàng, Sổ quỹ, Thiết lập, Nhân viên và phần dưới của Tổng quan bị trống. Nay hiện đủ. Dữ liệu không bị ảnh hưởng.
- Bộ kiểm tự động báo đỏ khi một màn có khối nội dung bị ẩn ở cỡ điện thoại.

## 1.3.0 (22/12/2026)

- Menu mới **Chuyển khoản**: tin báo tiền về của ngân hàng được đưa vào app và tự khớp với hóa đơn trả bằng chuyển khoản. Hóa đơn quá 15 phút chưa thấy tiền, hoặc tiền về thiếu, thì hiện trong mục **Chưa thấy tiền** và báo ở đầu trang.
- Trùng số tiền, chuyển thiếu, chuyển thừa, chuyển hai lần, vào tài khoản khác: app không đoán, ghi rõ lý do và gợi ý hóa đơn để người xem chọn.
- Tin nhắn lấy từ ứng dụng Tin nhắn trên máy Mac chạy Sổ Quầy, hoặc dán bằng tay. Tin có mã OTP bị bỏ, số dư không được lưu. Cách cài: `docs/tien-chuyen-khoan.md`.
- Mã QR ở quầy và trên phiếu tạm tính mang mã đối chiếu của hóa đơn thay cho tên khách.
- Hóa đơn mở ra cho biết ngân hàng đã báo tiền về hay chưa.
- Mặc định tính năng này tắt. Sổ quỹ, công nợ và cách ghi hóa đơn không thay đổi.

## 1.2.0 (22/12/2026)

- Nhắn Zalo cảm ơn khách sau khi mua, kèm điểm được cộng và điểm đang có. Mặc định tắt. Chủ cửa hàng nối Zalo và bật ở Thiết lập, mục **Nhắn Zalo cho khách**.
- Chỉ nhắn cho khách đã đồng ý. Người bán tích ô **Khách đồng ý nhận tin Zalo** ở màn bán hàng hoặc trong hồ sơ khách.
- Khách tự xem điểm bằng nút trong tin Zalo hoặc quét mã QR ở hồ sơ khách. Trang chỉ hiện tên viết tắt và điểm.
- Zalo hỏng hay chậm không ảnh hưởng việc bán hàng. Có mức tin tối đa mỗi ngày để không vượt chi phí.

## 1.1.1 (22/12/2026)

- Máy bị gỡ, bị đăng xuất từ xa hoặc tài khoản bị khóa thì danh sách khách, nợ và giá lưu trên máy đó bị xóa ngay khi máy có mạng. Hóa đơn chưa gửi vẫn giữ.
- Có người xin vào máy mới liên tục thì mục An ninh gộp lại, không bị ngập báo động.
- Dấu nhận máy được dùng từ loại máy khác thì báo chủ ngay. Rớt mạng đúng lúc đăng nhập, hay bấm Đăng nhập hai lần liền, thì máy vẫn vào được và không báo nhầm nữa.
- Phục hồi bản sao lưu thì máy đã duyệt được giữ nguyên, máy đã gỡ không sống lại. Sổ tay sự cố có thêm cách làm khi không giữ được.

## 1.1.0 (22/12/2026)

- Mỗi tài khoản vào được trên tối đa 2 máy đã duyệt, thường là một máy ở công ty và một điện thoại. Máy đã duyệt thì vào như thường.
- Đăng nhập ở máy mới: gõ đúng mật khẩu xong phải gõ thêm mã 6 số do chủ cửa hàng đọc cho. Mã dùng trong 15 phút.
- Chủ cửa hàng nhận mã ở đầu mọi trang trong app, và qua Zalo nếu đã nối Zalo Bot.
- **Thiết lập, An ninh** có thêm danh sách máy được dùng, nút **Gỡ máy**, nút **Từ chối** và phần nối Zalo.
- Chủ mất cả hai máy: chạy `van-hanh/duyet-may.sh` ngay trên máy chủ để xem mã hoặc gỡ máy cũ.
- Khi cập nhật, 2 máy dùng gần nhất của mỗi tài khoản được giữ lại, không phải xin mã.
- Hóa đơn bán lúc mất mạng còn nằm trên máy vừa bị gỡ: quản lý đăng nhập trên máy đó, mở **Bán hàng** là gửi được.

## 1.0.2 (22/12/2026)

- Hàng giao bị hoàn: bấm **Đã nhận lại hàng** thì app hỏi luôn. Hàng về đủ thì hủy hóa đơn, cộng lại kho và trừ nợ cho khách trong một lần bấm. Để xử lý sau thì Tổng quan nhắc cho tới khi làm xong.
- Chi quá số tiền đang có trong quỹ thì app hỏi lại trước khi ghi. Quỹ nào đang âm thì hiện ở Tổng quan.
- Bật **Dùng ca làm việc** thì phải mở ca rồi mới bán được. Cửa hàng đang bật sẵn mục này cần báo nhân viên trước khi cập nhật.
- Hủy hóa đơn hoặc phiếu trả hàng thì nhóm khách tự xếp được tính lại.
- Mọi báo cáo đếm số hóa đơn theo cùng một cách: hóa đơn đã hủy trong kỳ không được đếm.
- Hóa đơn chỉ ghi doanh số cho người đang làm ở chi nhánh.
- Quy đổi đơn vị và số lượng chỉ nhận tối đa 3 số lẻ; nhiều hơn thì báo, không tự làm tròn.
- Khai tồn kho ban đầu cần quyền kiểm kho hoặc nhập hàng.
- Đăng nhập: máy quen của cửa hàng có số đếm lần sai mật khẩu riêng.

## 1.0.1 (22/12/2026)

- Đổi hoặc đặt lại mật khẩu thì mã PIN cũ bị xóa trên mọi máy. Tài khoản bật xác thực hai bước vào bằng PIN cũng phải nhập mã.
- Hóa đơn bán lúc mất mạng có giá, tồn hoặc công nợ khác thường phải có người quản lý duyệt, và chủ được báo ở mục An ninh.
- Kiểm kho: nếu kho thay đổi trong lúc đếm thì hỏi lại từng món đã đếm trước hay sau, rồi mới ghi sổ.
- Thu hộ: tính lại số khách còn thiếu lúc bấm Đã giao.
- Mọi chỗ thu, chi tiền đều chọn được đúng tài khoản ngân hàng. Hoàn cọc mặc định ra khỏi tài khoản đã nhận cọc.
- Xếp khách vào nhóm giảm giá cần quyền giảm giá. Đổi hạn mức nợ cần quyền điều chỉnh công nợ.
- Báo cáo lãi tính thêm phần chênh giá vốn khi bán lúc kho âm.
- Mật khẩu của chính mình chỉ đổi ở mục Tài khoản của tôi, nơi có hỏi mật khẩu đang dùng.
- Chặt lại phân quyền ở phần người dùng, chi nhánh, hồ sơ nhân viên, phiếu của người khác và danh sách khách.

## 1.0.0 (22/12/2026)

- Viết lại từ đầu: bán hàng, nhập hàng, kho, trả hàng, công nợ, sổ quỹ, ca làm việc, nhân viên, lương, báo cáo, phân tích.
- Thuế theo từng mặt hàng, bảng kê thuế tháng và quý, danh sách hóa đơn điều chỉnh, tự đối soát hằng ngày, đối chiếu cuối tháng.
- Đăng nhập bằng PIN trên máy đã nhớ, xác thực hai bước, quên mật khẩu, báo việc lạ cho chủ, nhật ký chống sửa lén.
- Gói cài máy chủ: HTTPS, sao lưu có mã hóa 5 lần một ngày, phục hồi tới từng phút, cập nhật tự quay về bản cũ khi hỏng.
