const match = (value: string, rules: [RegExp, string][]) =>
  rules.find(([pattern]) => pattern.test(value))?.[1] || null;

/** Đọc thiết bị từ User-Agent, đủ để người dùng nhận ra phiên của mình; không rõ thì null. */
export function describeUserAgent(userAgent?: string | null) {
  const value = userAgent || '';
  const os = match(value, [
    [/iPhone|iPod/, 'iOS'],
    [/iPad/, 'iPadOS'],
    [/Android/, 'Android'],
    [/Windows/, 'Windows'],
    [/CrOS/, 'ChromeOS'],
    [/Mac OS X|Macintosh/, 'macOS'],
    [/Linux/, 'Linux'],
  ]);
  const browser = match(value, [
    [/Edg(e|A|iOS)?\//, 'Edge'],
    [/OPR\/|Opera/, 'Opera'],
    [/coc_coc_browser/, 'Cốc Cốc'],
    [/SamsungBrowser/, 'Samsung Internet'],
    [/Firefox|FxiOS/, 'Firefox'],
    [/Chrome|CriOS/, 'Chrome'],
    [/Safari/, 'Safari'],
  ]);
  const isTablet = /iPad|Tablet/.test(value) || (os === 'Android' && !/Mobile/.test(value));
  const isPhone = !isTablet && /iPhone|iPod|Mobile/.test(value);
  const device = isTablet ? 'tablet' : isPhone ? 'mobile' : os ? 'desktop' : null;
  return { device, os, browser };
}
