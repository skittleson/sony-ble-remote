// Web Bluetooth geotagging for Sony a6400 via the DD00 GATT service.
//
// Byte layout of the 91-byte payload written to CHAR_DD11
// (reverse-engineered from Sony's Imaging Edge Mobile app,
// BluetoothLeUtil.setLocationAndTime, verified against a live camera):
//   bytes  0..10: zero padding
//   bytes 11..14: latitude  * 1e7, rounded, int32 little-endian
//   bytes 15..18: longitude * 1e7, rounded, int32 little-endian
//   bytes 19..20: year (UTC), uint16 little-endian
//   byte  21: month (1-12, UTC)
//   byte  22: day of month (UTC)
//   byte  23: hours (UTC)
//   byte  24: minutes (UTC)
//   byte  25: seconds (UTC)
//   bytes 26..90: zero padding
//
// A rejected write (writeValueWithResponse) throws GATT error 0x91
// when location transfer is disabled on the camera.

export const SVC_LOCATION = '8000dd00-dd00-ffff-ffff-ffffffffffff';
export const CHAR_DD11 = '0000dd11-0000-1000-8000-00805f9b34fb';
export const CHAR_DD01 = '0000dd01-0000-1000-8000-00805f9b34fb';
export const CHAR_DD21 = '0000dd21-0000-1000-8000-00805f9b34fb';

export function buildGeoPayload(lat, lon) {
  const payload = new Uint8Array(91);
  const view = new DataView(payload.buffer);

  view.setInt32(11, Math.round(lat * 1e7), true);
  view.setInt32(15, Math.round(lon * 1e7), true);

  const now = new Date();
  view.setUint16(19, now.getUTCFullYear(), true);
  payload[21] = now.getUTCMonth() + 1;
  payload[22] = now.getUTCDate();
  payload[23] = now.getUTCHours();
  payload[24] = now.getUTCMinutes();
  payload[25] = now.getUTCSeconds();

  return payload;
}

export async function sendLocation(server, lat, lon) {
  const service = await server.getPrimaryService(SVC_LOCATION);
  const char = await service.getCharacteristic(CHAR_DD11);
  await char.writeValueWithResponse(buildGeoPayload(lat, lon));
}

export async function readLocationStatus(server) {
  const service = await server.getPrimaryService(SVC_LOCATION);
  const char = await service.getCharacteristic(CHAR_DD21);
  const value = await char.readValue();
  const bytes = new Uint8Array(value.buffer ?? value);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join('');
}
