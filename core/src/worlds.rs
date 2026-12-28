//! Another star with its planets, from `data/worlds.json`; the website places them in the same way (`src/worlds.ts`).
use crate::orbit::{self, PC_AU};
use crate::space::{UP, Vec3};
use std::f64::consts::TAU;

/// Days for one round, a day on which it stood in front of its star as seen from here (Julian date less 2,450,000), and how far from the star, in AU.
pub type Round = [f64; 3];
include!(concat!(env!("OUT_DIR"), "/worlds.rs"));

/// Around the Sun.
pub fn host() -> Vec3 { let [ra, dec, parsecs] = HOST; orbit::toward(ra, dec) * (parsecs * PC_AU) }
fn out() -> Vec3 { let [ra, dec, _] = HOST; orbit::toward(ra, dec) }
/// The north of all their ways. Which way they lie on the sky is not known; here they lie as level as they can.
pub fn axis() -> Vec3 { let out = out(); (UP - out * out.y).unit() }

/// Around the star.
pub fn beside(&[days, passed, far]: &Round, time: f64) -> Vec3 {
    let day = orbit::centuries(time) * 36_525.0 + 1_545.0;
    let (sin, cos) = (((day - passed) / days % 1.0) * TAU).sin_cos();
    out() * (-far * cos) - axis().cross(out()) * (far * sin)
}

#[cfg(test)]
mod tests {
    use crate::bodies::{BODIES, find};
    /// Milliseconds since 1970 of a day as the table counts them.
    fn moment(day: f64) -> f64 { (day + 2_450_000.0 - 2_440_587.5) * 86_400_000.0 }

    /// Each passes in front of the star when it was seen to, stands behind it half a round later, and keeps its distance.
    #[test]
    fn passes_in_front_of_its_star() {
        let star = find("trappist1").expect("the star");
        let mut seen = 0;
        for body in BODIES {
            let Some([days, passed, far]) = body.round else { continue };
            // A thousand rounds later the times must still hold.
            for (rounds, side) in [(0.0, 1.0), (1000.0, 1.0), (1000.5, -1.0)] {
                let time = moment(passed + days * rounds);
                let (at, sun) = (body.place(time), BODIES[star].place(time));
                assert!((at - sun).dot(-sun.unit()) * side > far * 0.999_99, "{} is not where it was seen", body.key);
                assert!(((at - sun).length() / far - 1.0).abs() < 1e-6, "{} is at another distance", body.key);
            }
            seen += 1;
        }
        assert_eq!(seen, 7);
    }
}
