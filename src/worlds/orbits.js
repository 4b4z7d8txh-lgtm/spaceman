// Where everything is. Planet positions are real for the current date (JPL approximate elements, valid 1800-2050);
// sizes and distances are then squeezed by one rule each so the whole system fits a playable space.
import * as THREE from 'three';
import { data } from '../app/data.js';

const RAD = Math.PI / 180;

// a (AU), e, inclination, mean longitude, longitude of perihelion, longitude of node; then rates per century.
const EL = {
  mercury: [
    0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749,
    149472.67411175, 0.16047689, -0.12534081
  ],
  venus: [
    0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889,
    58517.81538729, 0.00268329, -0.27769418
  ],
  earth: [
    1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981,
    0.32327364, 0
  ],
  mars: [
    1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131,
    19140.30268499, 0.44441088, -0.29257343
  ],
  jupiter: [
    5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714,
    3034.74612775, 0.21252668, 0.20469106
  ],
  saturn: [
    9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609,
    1222.49362201, -0.41897216, -0.28867794
  ],
  uranus: [
    19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503, -0.00196176, -0.00004397, -0.00242939,
    428.48202785, 0.40805281, 0.04240589
  ],
  neptune: [
    30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 0.00005105, 0.00035372,
    218.45945325, -0.32241464, -0.00508664
  ],
  pluto: [
    39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684, -0.00031596, 0.0000517, 0.00004818,
    145.20780515, -0.04062942, -0.01183482
  ]
};
// North poles: right ascension and declination in degrees (IAU). Moons share their planet's equator.
const POLE = {
  sun: [286.13, 63.87],
  mercury: [281.01, 61.42],
  venus: [272.76, 67.16],
  earth: [0, 90],
  moon: [269.99, 66.54],
  mars: [317.68, 52.89],
  jupiter: [268.06, 64.5],
  saturn: [40.59, 83.54],
  uranus: [257.31, -15.18],
  neptune: [299.36, 43.46],
  pluto: [132.99, -6.16]
};

/** Heliocentric ecliptic position in AU for a Date. */
export function helio(id, date = new Date()) {
  const e0 = EL[id];
  if (!e0) return { x: 0, y: 0, z: 0, r: 0 };
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545) / 36525,
    v = (i) => e0[i] + e0[i + 6] * T;
  const a = v(0),
    e = v(1),
    I = v(2) * RAD,
    L = v(3),
    w = v(4),
    O = v(5);
  let M = ((L - w) % 360) * RAD,
    E = M + e * Math.sin(M);
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e),
    yp = a * Math.sqrt(1 - e * e) * Math.sin(E),
    o = O * RAD,
    p = (w - O) * RAD;
  const c1 = Math.cos(p),
    s1 = Math.sin(p),
    c2 = Math.cos(o),
    s2 = Math.sin(o),
    ci = Math.cos(I),
    si = Math.sin(I);
  const x = (c1 * c2 - s1 * s2 * ci) * xp + (-s1 * c2 - c1 * s2 * ci) * yp,
    y = (c1 * s2 + s1 * c2 * ci) * xp + (-s1 * s2 + c1 * c2 * ci) * yp,
    z = s1 * si * xp + c1 * si * yp;
  return { x, y, z, r: Math.hypot(x, y, z), lon: Math.atan2(y, x), a };
}

export const D0 = 1300; // display distance of 1 AU
export const EARTH_KM = 6371;
/** Drawn radius: the square root of the true size compared with Earth. */
export const drawRadius = (id) => Math.sqrt(data.worlds[id].facts.radius / EARTH_KM);
/** Drawn distance of a moon in its planet's drawn radii. */
const moonDistance = (km, parentKm) => Math.pow(km / parentKm, 0.7);

export function poleVector(id, out = new THREE.Vector3()) {
  const [ra, dec] = POLE[id] || POLE[data.worlds[id]?.parent] || [0, 90],
    eps = 23.4393 * RAD,
    a = ra * RAD,
    d = dec * RAD;
  const x = Math.cos(d) * Math.cos(a),
    y = Math.cos(d) * Math.sin(a),
    z = Math.sin(d);
  // Equatorial to ecliptic, then to scene axes (x, north, -y).
  return out.set(x, -y * Math.sin(eps) + z * Math.cos(eps), -(y * Math.cos(eps) + z * Math.sin(eps)));
}

// Longitude to show in daylight where the landing site is not the best choice.
const FACE = { moon: 22, phobos: -40, deimos: 93, io: 51, enceladus: 0, miranda: 0, triton: 10 };
// Uranus lies on its side, and the halves of these moons that Voyager 2 photographed are in a long polar night now.
// They are lit as they were during that visit in January 1986: the Sun stands this many degrees north of the equator.
const SUN_LAT = { titania: -24, miranda: -26 };

/** Quaternion that stands a body on its real axis. */
export function poleQuaternion(id) {
  return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), poleVector(id));
}

/** Whether body a could block the Sun for a ship in orbit around body b. */
function shades(a, b, toSun) {
  const d = a.pos.clone().sub(b.pos),
    along = d.dot(toSun);
  return along > 0 && d.addScaledVector(toSun, -along).length() < a.radius * 1.05 + b.radius * 4.2;
}

/** Snapshot of the system for today: position, radius and axis for every world, in display units. */
export function layout(date = new Date()) {
  const out = {};
  for (const id of data.order) {
    const w = data.worlds[id],
      f = w.facts;
    const b = { id, radius: drawRadius(id), axis: poleQuaternion(id), parent: w.parent || null };
    if (id === 'sun') {
      b.pos = new THREE.Vector3();
      b.au = 0;
    } else if (!w.parent) {
      const h = helio(id, date),
        k = (D0 * Math.sqrt(h.r)) / h.r;
      b.pos = new THREE.Vector3(h.x * k, h.z * k, -h.y * k);
      b.au = h.r;
      b.lon = h.lon;
    } else {
      const p = out[w.parent];
      b.au = p.au;
      b.orbitR = moonDistance(f.parentKm, data.worlds[w.parent].facts.radius) * p.radius;
      // Moon phases are illustrative: each moon stands where its landing site, or the face turned to its planet, is in morning light.
      const plane = POLE[id] ? b.axis.clone() : p.axis,
        s = p.pos.clone().negate().normalize().applyQuaternion(plane.clone().invert());
      if (id in SUN_LAT)
        b.axis.multiply(
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3().crossVectors(s, new THREE.Vector3(0, 1, 0)).normalize(),
            Math.asin(s.y) - SUN_LAT[id] * RAD
          )
        );
      const sun = Math.atan2(-s.z, s.x),
        lon = (FACE[id] ?? w.sites?.[0]?.lon ?? 0) * RAD,
        toSun = p.pos.clone().negate().normalize(),
        near = Object.values(out).filter((o) => o.id === w.parent || o.parent === w.parent);
      // Try morning and afternoon positions until neither this moon nor a neighbour stands in the other's shadow.
      for (const phase of [46, -46, 34, -34, 58, -58, 46]) {
        b.angle = sun + phase * RAD - Math.PI - lon;
        b.pos = new THREE.Vector3(Math.cos(b.angle) * b.orbitR, 0, -Math.sin(b.angle) * b.orbitR)
          .applyQuaternion(plane)
          .add(p.pos);
        if (near.every((o) => !shades(o, b, toSun) && !shades(b, o, toSun))) break;
      }
    }
    out[id] = b;
  }
  return out;
}

/** True distance in km between two worlds today, for read-outs. */
export function realDistance(a, b, date = new Date()) {
  const wa = data.worlds[a],
    wb = data.worlds[b],
    ra = wa.parent || a,
    rb = wb.parent || b;
  if (ra === rb)
    return Math.abs((wa.facts.parentKm || 0) - (wb.facts.parentKm || 0)) || wa.facts.parentKm || wb.facts.parentKm || 0;
  const p = helio(ra, date),
    q = helio(rb, date);
  return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) * 149597870.7;
}
