// Approximate airport positions and a schematic great-circle connection.
const airports = [[1.36, 103.99], [63.99, -22.62]];
const radians = Math.PI / 180;
const [start, end] = airports.map(([lat, lng]) => {
  const latitude = lat * radians, longitude = lng * radians;
  return [Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude)];
});

export const flightRoute = Array.from({ length: 65 }, (_, index) => {
  const fraction = index / 64;
  const [x, y, z] = start.map((component, axis) => component * (1 - fraction) + end[axis] * fraction);
  return [Math.atan2(z, Math.hypot(x, y)) / radians, Math.atan2(y, x) / radians];
});
