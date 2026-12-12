// Décodage des tracés HERE (flexible polyline) — copie de here-route, partagée.
// Decode HERE flexible polyline (https://github.com/heremaps/flexible-polyline)
const DECODING_TABLE = [
  62, -1, -1, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, -1, -1, -1, -1, -1, -1,
  -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
  20, 21, 22, 23, 24, 25, -1, -1, -1, -1, 63, -1, 26, 27, 28, 29, 30, 31, 32,
  33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51,
];

export function decodeHerePolyline(encoded: string): [number, number][] {
  const decoder = decodeUnsignedValues(encoded);
  const header = decodeHeader(decoder[0], decoder[1]);
  const factorLat = Math.pow(10, header.precision);
  const factorLng = Math.pow(10, header.precision);
  const thirdDimPrecision = header.thirdDimPrecision ?? 0;
  const factorZ = Math.pow(10, thirdDimPrecision);
  const thirdDim = header.thirdDim;

  let lastLat = 0, lastLng = 0, lastZ = 0;
  const res: [number, number][] = [];
  let i = 2;
  for (; i < decoder.length;) {
    const deltaLat = toSigned(decoder[i]) / factorLat;
    const deltaLng = toSigned(decoder[i + 1]) / factorLng;
    lastLat += deltaLat;
    lastLng += deltaLng;
    if (thirdDim) {
      lastZ += toSigned(decoder[i + 2]) / factorZ;
      i += 3;
    } else {
      i += 2;
    }
    res.push([lastLat, lastLng]);
  }
  return res;
}
function decodeChar(char: string): number {
  const c = char.charCodeAt(0) - 45;
  return DECODING_TABLE[c];
}
function decodeUnsignedValues(encoded: string): number[] {
  let result = 0n; let shift = 0n;
  const out: number[] = [];
  for (const ch of encoded) {
    const v = decodeChar(ch);
    if (v < 0) throw new Error('Invalid encoding');
    result |= (BigInt(v) & 0x1Fn) << shift;
    if ((v & 0x20) === 0) {
      out.push(Number(result));
      result = 0n; shift = 0n;
    } else {
      shift += 5n;
    }
  }
  return out;
}
function decodeHeader(version: number, encodedHeader: number) {
  if (version !== 1) throw new Error('Unsupported version');
  const precision = encodedHeader & 15;
  const thirdDim = (encodedHeader >> 4) & 7;
  const thirdDimPrecision = (encodedHeader >> 7) & 15;
  return { precision, thirdDim, thirdDimPrecision };
}
function toSigned(val: number): number {
  let res = val;
  if (res & 1) res = ~res;
  res >>= 1;
  return res;
}
