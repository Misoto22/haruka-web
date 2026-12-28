//! What can be visited. The tables come from `data/bodies.json`, `data/worlds.json` and `src/crafts.json`.
use crate::orbit::{self, AU_KM, Low, Orbit};
use crate::space::{Quat, UP, Vec3, vec3};
use crate::worlds::{self, Round};

pub struct Body {
    pub key: &'static str,
    /// The planet, or the other star, that it goes around, or nothing for one that goes around the Sun.
    pub planet: &'static str,
    /// Of what is not round, half its length.
    pub radius_km: f64,
    pub tilt: f64,
    /// Where its north pole points, in ecliptic longitude and latitude (IAU, J2000). Without one it leans by `tilt` to a side that suits the picture.
    pub pole: Option<[f64; 2]>,
    pub glow: u32,
    pub halo: f64,
    pub grain: f64,
    pub tone: f64,
    pub day_hours: f64,
    /// Where the best known side lies on its map, from 0 to 1 eastwards.
    pub front: Option<f64>,
    /// Of a moon that always turns the same side to its planet: where the middle of that side lies on the map.
    pub near: Option<f64>,
    /// By which share it is shorter from pole to pole than across, where that can be seen.
    pub flat: f64,
    pub orbit: Option<Orbit>,
    /// Its way around another star, to which it always turns the same side.
    pub round: Option<Round>,
    /// How much light it gives, in Suns; nothing for what is only lit.
    pub light: f64,
    pub rings: Option<[f64; 2]>,
}
include!(concat!(env!("OUT_DIR"), "/bodies.rs"));

pub fn find(key: &str) -> Option<usize> { BODIES.iter().position(|body| body.key == key) }

/// The axis around which bodies without a pole lean, as on the website.
const AXIS: Vec3 = vec3(-0.35, 0.0, -1.0);

impl Body {
    /// How its axis stands: brings the north of the ecliptic onto its north pole.
    pub fn lean(&self) -> Quat {
        if self.round.is_some() { return Quat::between(UP, worlds::axis()) }
        let Some([lon, lat]) = self.pole else { return Quat::about(AXIS.unit(), self.tilt.to_radians()) };
        let ((sl, cl), (sb, cb)) = (lon.to_radians().sin_cos(), lat.to_radians().sin_cos());
        Quat::between(UP, vec3(cb * cl, sb, -cb * sl))
    }
    /// Which way it turns around that pole: Venus and Uranus the other way.
    pub fn way(&self) -> f64 { if self.pole.is_some() && self.tilt > 90.0 { -1.0 } else { 1.0 } }
    /// How wide it is at the equator and how high at the poles, in its mean radius.
    pub fn shape(&self) -> [f64; 2] { let wide = (1.0 - self.flat).powf(-1.0 / 3.0); [wide, wide * (1.0 - self.flat)] }
    pub fn radius(&self) -> f64 { self.radius_km / AU_KM }
    /// Around the Sun, or around its planet or star.
    fn beside(&self, time: f64) -> Vec3 {
        match (self.key, &self.round, &self.orbit) {
            ("moon", ..) => orbit::moon(time),
            ("trappist1", ..) => worlds::host(),
            (_, Some(round), _) => worlds::beside(round, time),
            (_, _, Some(orbit)) => orbit::place(orbit, time),
            _ => Vec3::default(),
        }
    }
    /// The star that lights it, or itself if it is one.
    pub fn sun(&self) -> usize {
        if self.light > 0.0 { find(self.key).expect("it is in the table") } else { find(self.planet).map_or_else(|| find("sun").expect("the Sun is a body"), |planet| BODIES[planet].sun()) }
    }
    /// Around the Sun.
    pub fn place(&self, time: f64) -> Vec3 { self.beside(time) + find(self.planet).map_or(Vec3::default(), |planet| BODIES[planet].place(time)) }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// The tilt is measured from the way around the Sun, the pole from the stars: with the same axis both must agree.
    #[test]
    fn leans_as_much_as_it_should() {
        let mut seen = 0;
        for body in BODIES.iter().filter(|body| body.pole.is_some() && body.planet.is_empty()) {
            let Some(orbit) = &body.orbit else { continue };
            // Two places a hundredth of a round apart span the plane of its orbit, its north on the side that it goes around.
            let step = 0.01 * 360.0 / orbit[6] * 36_525.0 * 86_400_000.0;
            let north = body.place(1.798e12).cross(body.place(1.798e12 + step)).unit();
            let leans = body.lean().turn(UP).dot(north).acos().to_degrees();
            let tilt = if body.way() < 0.0 { 180.0 - body.tilt } else { body.tilt };
            assert!((leans - tilt).abs() < 0.6, "{} leans by {leans} degrees, not {tilt}", body.key);
            seen += 1;
        }
        assert!(seen >= 9, "only {seen} bodies have a pole");
    }
}
