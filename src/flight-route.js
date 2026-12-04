// Approximate airport positions and schematic great-circle legs.
export const flightAirports = [
  { code: 'SIN', name: 'Singapore Changi Airport', position: [1.36, 103.99] },
  { code: 'FRA', name: 'Frankfurt Airport · stopover', position: [50.0333, 8.5706] },
  { code: 'KEF', name: 'Keflavík International Airport', position: [63.99, -22.62] },
];
const radians = Math.PI / 180;
const vectors = flightAirports.map(({ position: [lat, lng] }) => {
  const latitude = lat * radians, longitude = lng * radians;
  return [Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude)];
});

export const flightLegs = vectors.slice(0, -1).map((start, leg) => {
  const end = vectors[leg + 1];
  return Array.from({ length: 65 }, (_, index) => {
    const fraction = index / 64;
    const [x, y, z] = start.map((component, axis) => component * (1 - fraction) + end[axis] * fraction);
    return [Math.atan2(z, Math.hypot(x, y)) / radians, Math.atan2(y, x) / radians];
  });
});
