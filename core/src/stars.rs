//! The packed star catalogue; `pack` in `scripts/prepare.py` describes how it is written.

/// One star takes so many bytes, each in a column of its own.
pub const PACKED: usize = 12;

pub struct Stars<'a> { pub places: &'a mut [f32], pub magnitudes: &'a mut [f32], pub numbers: &'a mut [u32], pub shades: &'a mut [u8] }

/// Places in parsecs. `reach` holds the logarithms of the shortest and the longest distance.
pub fn unpack(blob: &[u8], (low, high): (f64, f64), into: Stars) {
    let n = blob.len() / PACKED;
    let column = |k: usize, i: usize| blob[k * n + i];
    let two = |k: usize, i: usize| f64::from(u16::from_le_bytes([column(k, i), column(k + 1, i)])) / 65_535.0;
    for i in 0..n {
        // A direction folded onto the faces of an octahedron.
        let (a, b) = (two(0, i) * 2.0 - 1.0, two(2, i) * 2.0 - 1.0);
        let y = 1.0 - a.abs() - b.abs();
        let sign = |v: f64| if v < 0.0 { -1.0 } else { 1.0 };
        let (x, z) = if y < 0.0 { ((1.0 - b.abs()) * sign(a), (1.0 - a.abs()) * sign(b)) } else { (a, b) };
        let scale = (low + (high - low) * two(4, i)).exp() / (x * x + y * y + z * z).sqrt();
        for (to, from) in into.places[i * 3..i * 3 + 3].iter_mut().zip([x, y, z]) { *to = (from * scale) as f32 }
        into.numbers[i] = u32::from_le_bytes([column(6, i), column(7, i), column(8, i), column(9, i)]);
        into.magnitudes[i] = (f64::from(column(10, i)) / 6.0 - 17.0) as f32;
        into.shades[i] = column(11, i);
    }
}

/// Display values of the colour index: the sky is drawn without colour conversion.
const RAMP: [(f64, u32); 7] = [(-0.4, 0x5f8dff), (0.0, 0x94b6ff), (0.3, 0xd6e2ff), (0.6, 0xfff0d8), (0.9, 0xffcb8c), (1.4, 0xff9350), (2.2, 0xff5a30)];

/// Colour of one of the 256 steps in which the files hold the colour index.
pub fn shade(step: u8) -> [f32; 3] {
    let bv = f64::from(step) / 98.0 - 0.4;
    let i = (1..RAMP.len() - 1).find(|&i| RAMP[i].0 >= bv).unwrap_or(RAMP.len() - 1);
    let ((a, from), (b, to)) = (RAMP[i - 1], RAMP[i]);
    let t = crate::curves::clamp((bv - a) / (b - a));
    [16, 8, 0].map(|bits| (crate::curves::mix(f64::from(from >> bits & 255), f64::from(to >> bits & 255), t) / 255.0) as f32)
}
