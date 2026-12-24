//! What can be visited. The tables come from `data/bodies.json` and `src/crafts.json`.
use crate::orbit::{self, AU_KM, Low, Orbit};
use crate::space::Vec3;

pub struct Body {
    pub key: &'static str,
    /// The planet that it goes around, or nothing for one that goes around the Sun.
    pub planet: &'static str,
    pub radius_km: f64,
    pub tilt: f64,
    pub glow: u32,
    pub halo: f64,
    pub grain: f64,
    pub tone: f64,
    pub day_hours: f64,
    /// Where the best known side lies on its map, from 0 to 1 eastwards.
    pub front: Option<f64>,
    pub orbit: Option<Orbit>,
    pub rings: Option<[f64; 2]>,
}
include!(concat!(env!("OUT_DIR"), "/bodies.rs"));

pub fn find(key: &str) -> Option<usize> { BODIES.iter().position(|body| body.key == key) }

impl Body {
    pub fn radius(&self) -> f64 { self.radius_km / AU_KM }
    /// Around the Sun, or around its planet.
    fn beside(&self, time: f64) -> Vec3 { if self.key == "moon" { orbit::moon(time) } else { self.orbit.as_ref().map_or(Vec3::default(), |o| orbit::place(o, time)) } }
    /// Around the Sun.
    pub fn place(&self, time: f64) -> Vec3 { self.beside(time) + find(self.planet).map_or(Vec3::default(), |planet| BODIES[planet].place(time)) }
}
