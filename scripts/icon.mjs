// AdBan işareti: kırmızı yuvarlak karede beyaz A; yatay çizgisi yasak kesiği gibi eğik uzanır.
// 100 birimlik kutuda çizilir; küçük boyutlarda çizgiler kalınlaşır ki 16 px'te de okunsun.
export const RED = '#D3303A';

export function iconSvg(size, { pad = size >= 128 ? 16 : size >= 48 ? 2 : 0, bg = RED, fg = '#FFFFFF' } = {}) {
  const k = (size - pad * 2) / 100;
  const w = size <= 16 ? 15 : size <= 32 ? 13.5 : 12.5;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <g transform="translate(${pad} ${pad}) scale(${k})">
    <rect width="100" height="100" rx="23" fill="${bg}"/>
    <path d="M24 80 L50 20 L76 80" fill="none" stroke="${fg}" stroke-width="${w}" stroke-linejoin="miter" stroke-miterlimit="10"/>
    <line x1="25" y1="66" x2="77" y2="46" stroke="${fg}" stroke-width="${w * 0.75}"/>
  </g>
</svg>`;
}
