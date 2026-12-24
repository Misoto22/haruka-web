//! The whole journey is one number: 0 is a planet filling the screen, 1 the galaxy, and 1.5 the galaxies around it.
use crate::orbit::{PC_AU, PC_LY};

const LY_AU: f64 = PC_AU / PC_LY;
/// How far away the camera is at each quarter of the journey: the solar system, the nearest stars, all stars of the catalogue,
/// the whole galaxy, its large neighbour as well, and the nearest cluster of galaxies.
pub const STOPS: [f64; 6] = [90.0, 60.0 * LY_AU, 3_400.0 * LY_AU, 128_000.0 * LY_AU, 4_200_000.0 * LY_AU, 92_000_000.0 * LY_AU];
const STEP: f64 = 0.25;
pub const END: f64 = STOPS.len() as f64 * STEP;

/// Distance for a place on the journey, given the distance of a close-up.
pub fn distance_at(s: f64, closest: f64) -> f64 {
    let y: [f64; 7] = std::array::from_fn(|i| if i == 0 { closest.ln() } else { STOPS[i - 1].ln() });
    let slope = |i: usize| y[i + 1] - y[i];
    let tangent = |i: usize| match i { 0 => slope(0), 6 => slope(5), _ => 2.0 * slope(i - 1) * slope(i) / (slope(i - 1) + slope(i)) };
    let i = ((s / STEP).floor().max(0.0) as usize).min(STOPS.len() - 1);
    let t = s / STEP - i as f64;
    if t < 0.0 { return (y[0] + t * slope(0)).exp() }
    let (t2, t3) = (t * t, t * t * t);
    ((2.0 * t3 - 3.0 * t2 + 1.0) * y[i] + (t3 - 2.0 * t2 + t) * tangent(i) + (3.0 * t2 - 2.0 * t3) * y[i + 1] + (t3 - t2) * tangent(i + 1)).exp()
}

/// Steps of the journey that bring a close-up nearer by a factor.
pub fn closer_by(factor: f64, closest: f64) -> f64 { STEP * factor.ln() / (STOPS[0] / closest).ln() }

pub fn place_of(distance: f64, closest: f64) -> f64 {
    let (mut low, mut high) = (0.0, END);
    for _ in 0..40 {
        let middle = (low + high) / 2.0;
        if distance_at(middle, closest) < distance { low = middle } else { high = middle }
    }
    low
}
