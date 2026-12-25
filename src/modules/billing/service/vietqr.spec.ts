import { crc16, orderCodesIn, vietQrText } from './vietqr';

test('CRC theo véc-tơ chuẩn CRC-16/CCITT-FALSE', () => {
  expect(crc16('123456789')).toBe('29B1');
});
test('mã VietQR đúng cấu trúc', () => {
  const text = vietQrText({
    bankBin: '970436',
    accountNumber: '0123456789',
    amount: 99000,
    content: 'LA4M9X',
  });
  expect(text.startsWith('00020101021238')).toBe(true);
  expect(text).toContain('0010A000000727');
  expect(text).toContain('540599000');
  expect(crc16(text.slice(0, -4))).toBe(text.slice(-4));
});
test('đọc mã đơn trong nội dung ngân hàng', () => {
  expect(orderCodesIn('MBVCB.123.la4m9x.CT tu 0123')).toEqual(['LA4M9X']);
  expect(orderCodesIn('chuyen tien an trua')).toEqual([]);
});
