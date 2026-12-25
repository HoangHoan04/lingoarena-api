const field = (id: string, value: string) =>
  `${id}${String(value.length).padStart(2, '0')}${value}`;

/** CRC-16/CCITT-FALSE theo chuẩn EMVCo. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (const char of text) {
    crc ^= char.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    crc &= 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Nội dung mã VietQR (EMVCo, NAPAS 247, chuyển tới số tài khoản). */
export function vietQrText(input: {
  bankBin: string;
  accountNumber: string;
  amount: number;
  content: string;
}): string {
  const account = field('00', input.bankBin) + field('01', input.accountNumber);
  const merchant = field('00', 'A000000727') + field('01', account) + field('02', 'QRIBFTTA');
  const body =
    field('00', '01') +
    field('01', '12') +
    field('38', merchant) +
    field('53', '704') +
    field('54', String(input.amount)) +
    field('58', 'VN') +
    field('62', field('08', input.content)) +
    '6304';
  return body + crc16(body);
}

export const ORDER_CODE = /LA[2-9A-HJ-NP-Z]{4}/g;

/** Tìm mã đơn trong nội dung chuyển khoản; ngân hàng hay chèn chữ hoặc bỏ dấu cách. */
export function orderCodesIn(content: string): string[] {
  const upper = String(content || '').toUpperCase();
  const words = upper.match(ORDER_CODE) || [];
  const joined = upper.replace(/[^A-Z0-9]/g, '').match(ORDER_CODE) || [];
  return [...new Set([...words, ...joined])];
}
