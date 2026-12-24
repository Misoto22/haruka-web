//! One movement of the camera from one body to another.
use crate::curves::{clamp, ease, mix, smooth};
use crate::space::{Quat, Vec3, vec3};

/// One end of a glide: what stands there, how large it is, where the camera is as seen from it, and how the camera is turned.
#[derive(Clone, Copy, Debug)]
#[repr(C)]
pub struct End { pub at: Vec3, pub eye: Vec3, pub turn: Quat, pub size: f64 }

#[derive(Clone, Copy, Debug)]
#[repr(C)]
pub struct Sight {
    pub eye: Vec3,
    pub turn: Quat,
    /// Share of the turn of the head from the one to the other.
    pub heed: f64,
    /// Distance of the camera from the nearer end.
    pub away: f64,
}

/// In an arc around their planet, or straight ahead where they do not belong together; it never draws back first to show both.
/// It leaves one body in the direction in which it stood before it, and comes down on the other in the direction from
/// which it will be seen. In between it only turns its head from the one to the other, so that one of them is always
/// in view: small things are seen from afar and grow in their place.
/// It leaves and arrives at a pace that fits the size of what is there: near a spacecraft that is metres in a second,
/// in between thousands of kilometres.
#[derive(Clone, Copy, Debug)]
pub struct Glide {
    pub seconds: f64,
    from: End,
    to: End,
    hub: Option<Vec3>,
    far: f64,
    near: [f64; 2],
    bend: f64,
    /// When the head turns: early on the way to something small, late on the way from it.
    middle: f64,
    /// What it leaves may stand in its way: then it goes around it instead of through it.
    aside: Vec3,
    passes: f64,
}

/// Share of the way at a moment: the pace fits the distance from the nearer end, which is `a` at the start and `b` at the goal.
pub fn share(far: f64, a: f64, b: f64, t: f64) -> f64 {
    let e = mix((a / (far + b)).ln(), ((far + a) / b).ln(), ease(t)).exp();
    if t >= 1.0 { 1.0 } else { clamp((e * (far + b) - a) / (1.0 + e) / far) }
}

impl Glide {
    pub fn new(from: End, to: End, hub: Option<Vec3>) -> Glide {
        let far = ((from.at + from.eye) - (to.at + to.eye)).length().max(1e-30);
        let near = [from.eye.length(), to.eye.length()];
        // Beside the smaller end the camera must not swing any more, so the arc belongs to the larger one.
        let sizes = (near[0] / near[1]).ln();
        let bend = if sizes == 0.0 { 0.0 } else { sizes.signum() * (1.0 + sizes.abs() / 6.0).clamp(1.0, 3.0) };
        let base = if hub.is_some() { 2.6 } else { 3.0 };
        let seconds = (base + 0.17 * (((far + near[0]) * (far + near[1])) / (near[0] * near[1])).ln()).clamp(2.6, 7.0);
        let mut glide = Glide { seconds, from, to, hub, far, near, bend, middle: 0.5 - (sizes / 40.0).clamp(-0.2, 0.2), aside: Vec3::default(), passes: 0.0 };
        if hub.is_none() { glide.pass_by() }
        glide
    }

    fn pass_by(&mut self) {
        let (from, to) = (self.from, self.to);
        let way = (to.at + to.eye - from.at - from.eye).unit();
        let along = -from.eye.dot(way);
        if along <= 0.0 { return }
        let past = from.eye + way * along;
        let room = from.size * 2.2 - past.length();
        if room <= 0.0 { return }
        let side = if past.length() > from.size * 0.05 { past } else { way.cross(from.turn.turn(vec3(1.0, 0.0, 0.0))) };
        self.aside = side.unit() * room;
        self.passes = along / self.far;
    }

    pub fn at(&self, t: f64) -> Sight {
        let Glide { from, to, far, near: [a, b], bend, middle, .. } = *self;
        let way = share(far, a, b, t);
        let (start, end) = (from.at + from.eye, to.at + to.eye);
        let (eye, turn, heed);
        if let Some(hub) = self.hub {
            let round = if bend > 0.0 { 1.0 - (1.0 - way).powf(bend) } else if bend < 0.0 { way.powf(-bend) } else { way };
            let (out, goal) = (start - hub, end - hub);
            let arc = Quat::NONE.slerp(Quat::between(out.unit(), goal.unit()), round);
            let mut at = arc.turn(out.unit()) * mix(out.length(), goal.length(), way) + hub;
            let left = lined(&mut at, from, hub, start, way);
            let met = lined(&mut at, to, hub, end, 1.0 - way);
            heed = smooth(middle - 0.3, middle + 0.3, t);
            turn = left.slerp(met, heed);
            eye = at;
        } else {
            // What is metres away needs all the digits, so nothing is measured from elsewhere.
            let past = if self.passes > 0.0 { smooth(0.0, self.passes * 0.8, way) * (1.0 - way) } else { 0.0 };
            eye = start.lerp(end, way) + self.aside * past;
            heed = smooth(0.04, 0.6, t);
            turn = from.turn.slerp(to.turn, heed);
        }
        let away = ((eye - from.at).length().powi(-4) + (eye - to.at).length().powi(-4)).powf(-0.25);
        Sight { eye, turn, heed, away }
    }
}

/// Brings the camera onto the line on which one end is seen, the closer the more, and tells how it looks at that end from there.
fn lined(eye: &mut Vec3, end: End, hub: Vec3, view: Vec3, left: f64) -> Quat {
    let (reach, near) = ((end.at - hub).length(), end.eye.length());
    if reach > 0.0 {
        let away = if left <= 0.0 { near } else { near.max((*eye - end.at).length()) };
        let line = 1.0 - smooth((reach * 0.03).ln(), (reach * 0.6).ln(), away.ln());
        *eye = if line == 1.0 && left <= 0.0 { view } else { eye.lerp(end.at + end.eye * (away / near), line) };
    }
    Quat::facing(*eye - end.at)
}

