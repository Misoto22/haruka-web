//! Where things are.
use crate::space::{Quat, UP, Vec3, vec3};

pub const AU_KM: f64 = 149_597_870.7;
pub const PC_AU: f64 = 206_264.806;
pub const PC_LY: f64 = 3.261564;
const DAY: f64 = 86_400_000.0;
/// Degrees by which the equinox moves in a century.
const PRECESSION: f64 = 1.3969;
/// Radius of the Earth at the equator, from which the parallax of the Moon is counted.
const EQUATOR_KM: f64 = 6_378.14;
/// Degrees that the Moon goes in a century.
const MOON_RATE: f64 = 481_267.881;

/// a, e, i, mean longitude, perihelion, node, and degrees per century (JPL, J2000).
pub type Orbit = [f64; 7];

/// Julian centuries since J2000.
pub fn centuries(time: f64) -> f64 { (time / DAY + 2_440_587.5 - 2_451_545.0) / 36_525.0 }

/// Point of an orbit at an eccentric anomaly.
pub fn point(&[a, e, i, _, peri, node, _]: &Orbit, eccentric: f64) -> Vec3 {
    let (x, y) = (a * (eccentric.cos() - e), a * (1.0 - e * e).sqrt() * eccentric.sin());
    let ((sw, cw), (so, co), (si, ci)) = ((peri - node).to_radians().sin_cos(), node.to_radians().sin_cos(), i.to_radians().sin_cos());
    let ex = (cw * co - sw * so * ci) * x + (-sw * co - cw * so * ci) * y;
    let ey = (cw * so + sw * co * ci) * x + (-sw * so + cw * co * ci) * y;
    vec3(ex, sw * si * x + cw * si * y, -ey)
}

pub fn anomaly(&[_, e, _, longitude, peri, _, rate]: &Orbit, time: f64) -> f64 {
    let mean = ((longitude + rate * centuries(time) - peri) % 360.0).to_radians();
    (0..8).fold(mean, |at, _| at - (at - e * at.sin() - mean) / (1.0 - e * at.cos()))
}

pub fn place(orbit: &Orbit, time: f64) -> Vec3 { point(orbit, anomaly(orbit, time)) }

/// The Moon's place around the Earth after the Astronomical Almanac's short series, good to about 0.3 degrees and 0.3 percent.
pub fn moon(time: f64) -> Vec3 {
    let t = centuries(time);
    let s = |a: f64, b: f64| (a + b * t).to_radians().sin();
    let c = |a: f64, b: f64| s(a + 90.0, b);
    let parallax = 0.9508 + 0.0518 * c(135.0, 477198.87) + 0.0095 * c(259.3, -413335.36) + 0.0078 * c(235.7, 890534.22) + 0.0028 * c(269.9, 954397.74);
    let lon = 218.32 + MOON_RATE * t + 6.29 * s(135.0, 477198.87) - 1.27 * s(259.3, -413335.36) + 0.66 * s(235.7, 890534.22)
        + 0.21 * s(269.9, 954397.74) - 0.19 * s(357.5, 35999.05) - 0.11 * s(186.5, 966404.03);
    let lat = 5.13 * s(93.3, 483202.02) + 0.28 * s(228.2, 960400.89) - 0.28 * s(318.3, 6003.15) - 0.17 * s(217.6, -407332.21);
    let ((sl, cl), (sb, cb)) = ((lon.rem_euclid(360.0) - PRECESSION * t).to_radians().sin_cos(), lat.to_radians().sin_cos());
    vec3(cb * cl, sb, -cb * sl) * (EQUATOR_KM / parallax.to_radians().sin() / AU_KM)
}

/// Degrees by which the equator leans on the ecliptic.
const TILT: f64 = 23.4393;

/// A circle low above the Earth's equator, whose node the flattened Earth turns; in kilometres, degrees, and days since J2000.
#[derive(Clone, Copy, Debug)]
#[repr(C)]
pub struct Low { pub km: f64, pub i: f64, pub node: f64, pub node_rate: f64, pub along: f64, pub rate: f64, pub epoch: f64 }
impl Low {
    /// Around the Earth.
    pub fn at(&self, time: f64) -> Vec3 {
        let days = centuries(time) * 36_525.0 - self.epoch;
        let ((su, cu), (so, co)) = (((self.along + self.rate * days) % 360.0).to_radians().sin_cos(), (self.node + self.node_rate * days).to_radians().sin_cos());
        let ((si, ci), (st, ct)) = (self.i.to_radians().sin_cos(), TILT.to_radians().sin_cos());
        let (x, y, z) = (co * cu - so * su * ci, so * cu + co * su * ci, su * si);
        vec3(x, z * ct - y * st, -(y * ct + z * st)) * (self.km / AU_KM)
    }
}

/// The direction of something among the stars, from its J2000 degrees.
pub fn toward(ra: f64, dec: f64) -> Vec3 {
    let ((sr, cr), (sd, cd), (st, ct)) = (ra.to_radians().sin_cos(), dec.to_radians().sin_cos(), 23.439_291_1_f64.to_radians().sin_cos());
    let (x, y, z) = (cd * cr, cd * sr, sd);
    vec3(x, z * ct - y * st, -(y * ct + z * st))
}

/// How the Earth stands among the stars: its north, and the side that it turns to them at this moment.
pub fn earth(time: f64) -> Quat {
    let turned = (280.460_618_37 + 360.985_647_366_29 * (centuries(time) * 36_525.0)) % 360.0;
    Quat::about(vec3(1.0, 0.0, 0.0), -TILT.to_radians()).after(Quat::about(UP, turned.to_radians()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bodies::{BODIES, STATION, find};
    /// Degrees north and east of what stands above in a direction from the Earth.
    fn over(time: f64, way: Vec3) -> [f64; 2] { let v = earth(time).back().turn(way.unit()); [v.y.asin().to_degrees(), (-v.z).atan2(v.x).to_degrees()] }

    /// The Sun stands above the tropics at the solstices, above the equator at the equinoxes, and in the south at noon in Greenwich.
    #[test]
    fn lights_the_earth_by_season_and_hour() {
        // The equinox of J2000, from which all is measured, has moved on a little: that is 0.15 degrees.
        // 2026: March 20 14:46, June 21 08:24, September 23 00:05, December 21 20:50, all in UTC.
        for (time, north) in [(1_774_017_960e3, 0.0), (1_782_030_240e3, TILT), (1_790_121_900e3, 0.0), (1_797_886_200e3, -TILT)] {
            let [lat, lon] = over(time, -BODIES[find("earth").unwrap()].place(time));
            // By a sundial noon is up to 17 minutes off.
            let noon = 180.0 - (time / 86_400_000.0).fract() * 360.0;
            assert!((lat - north).abs() < 0.2, "the Sun stands above {lat} degrees north, not {north}");
            assert!(((lon - noon + 180.0).rem_euclid(360.0) - 180.0).abs() < 4.3, "the Sun stands above {lon} degrees east, not {noon}");
        }
    }

    /// Its way leans on the equator by 51.6 degrees: it never gets further north or south.
    #[test]
    fn keeps_the_station_between_its_latitudes() {
        let highest = (0..5600).map(|s| { let time = 1.798e12 + f64::from(s) * 1000.0; over(time, STATION.at(time))[0].abs() }).fold(0.0, f64::max);
        assert!((highest - STATION.i).abs() < 0.1, "the station gets {highest} degrees from the equator");
    }
}
