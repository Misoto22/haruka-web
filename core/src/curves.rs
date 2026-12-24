pub fn clamp(v: f64) -> f64 { v.clamp(0.0, 1.0) }
pub fn mix(a: f64, b: f64, t: f64) -> f64 { a + (b - a) * t }
/// 0 before a, 1 after b, and a soft way between them.
pub fn smooth(a: f64, b: f64, v: f64) -> f64 { let t = clamp((v - a) / (b - a)); t * t * (3.0 - 2.0 * t) }
/// Sets off slowly and arrives slowly.
pub fn ease(t: f64) -> f64 { if t < 0.5 { 4.0 * t.powi(3) } else { 1.0 - (-2.0 * t + 2.0).powi(3) / 2.0 } }
