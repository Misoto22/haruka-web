//! Just as much geometry as the camera needs.
use std::ops::{Add, Mul, Neg, Sub};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
#[repr(C)]
pub struct Vec3 { pub x: f64, pub y: f64, pub z: f64 }
pub const fn vec3(x: f64, y: f64, z: f64) -> Vec3 { Vec3 { x, y, z } }
pub const UP: Vec3 = vec3(0.0, 1.0, 0.0);

impl Vec3 {
    pub fn dot(self, o: Vec3) -> f64 { self.x * o.x + self.y * o.y + self.z * o.z }
    pub fn cross(self, o: Vec3) -> Vec3 { vec3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x) }
    pub fn length(self) -> f64 { self.dot(self).sqrt() }
    pub fn unit(self) -> Vec3 { let l = self.length(); if l == 0.0 { self } else { self * (1.0 / l) } }
    pub fn lerp(self, to: Vec3, t: f64) -> Vec3 { self + (to - self) * t }
}
impl Add for Vec3 { type Output = Vec3; fn add(self, o: Vec3) -> Vec3 { vec3(self.x + o.x, self.y + o.y, self.z + o.z) } }
impl Sub for Vec3 { type Output = Vec3; fn sub(self, o: Vec3) -> Vec3 { vec3(self.x - o.x, self.y - o.y, self.z - o.z) } }
impl Mul<f64> for Vec3 { type Output = Vec3; fn mul(self, s: f64) -> Vec3 { vec3(self.x * s, self.y * s, self.z * s) } }
impl Neg for Vec3 { type Output = Vec3; fn neg(self) -> Vec3 { self * -1.0 } }

#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(C)]
pub struct Quat { pub x: f64, pub y: f64, pub z: f64, pub w: f64 }

impl Quat {
    pub const NONE: Quat = Quat { x: 0.0, y: 0.0, z: 0.0, w: 1.0 };
    fn unit(self) -> Quat {
        let l = (self.x * self.x + self.y * self.y + self.z * self.z + self.w * self.w).sqrt();
        if l == 0.0 { Quat::NONE } else { Quat { x: self.x / l, y: self.y / l, z: self.z / l, w: self.w / l } }
    }
    pub fn about(axis: Vec3, angle: f64) -> Quat { let (s, c) = (angle / 2.0).sin_cos(); Quat { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: c } }
    /// The turn that brings one direction onto another.
    pub fn between(from: Vec3, to: Vec3) -> Quat {
        let r = from.dot(to) + 1.0;
        if r < f64::EPSILON {
            let q = if from.x.abs() > from.z.abs() { Quat { x: -from.y, y: from.x, z: 0.0, w: 0.0 } } else { Quat { x: 0.0, y: -from.z, z: from.y, w: 0.0 } };
            return q.unit();
        }
        let c = from.cross(to);
        Quat { x: c.x, y: c.y, z: c.z, w: r }.unit()
    }
    /// The same with something else than the pole of the ecliptic above; that must not be the direction itself.
    pub fn facing_under(toward: Vec3, up: Vec3) -> Quat {
        let z = toward.unit();
        let x = up.cross(z).unit();
        Quat::from_axes(x, z.cross(x), z)
    }
    /// How a camera is turned that stands in a direction from what it looks at.
    pub fn facing(toward: Vec3) -> Quat {
        let mut z = if toward.length() == 0.0 { vec3(0.0, 0.0, 1.0) } else { toward.unit() };
        let mut x = UP.cross(z);
        if x.length() == 0.0 { z.z += 0.0001; z = z.unit(); x = UP.cross(z); }
        let x = x.unit();
        Quat::from_axes(x, z.cross(x), z)
    }
    pub fn from_axes(x: Vec3, y: Vec3, z: Vec3) -> Quat {
        let trace = x.x + y.y + z.z;
        if trace > 0.0 {
            let s = 0.5 / (trace + 1.0).sqrt();
            Quat { w: 0.25 / s, x: (y.z - z.y) * s, y: (z.x - x.z) * s, z: (x.y - y.x) * s }
        } else if x.x > y.y && x.x > z.z {
            let s = 2.0 * (1.0 + x.x - y.y - z.z).sqrt();
            Quat { w: (y.z - z.y) / s, x: 0.25 * s, y: (y.x + x.y) / s, z: (z.x + x.z) / s }
        } else if y.y > z.z {
            let s = 2.0 * (1.0 + y.y - x.x - z.z).sqrt();
            Quat { w: (z.x - x.z) / s, x: (y.x + x.y) / s, y: 0.25 * s, z: (z.y + y.z) / s }
        } else {
            let s = 2.0 * (1.0 + z.z - x.x - y.y).sqrt();
            Quat { w: (x.y - y.x) / s, x: (z.x + x.z) / s, y: (z.y + y.z) / s, z: 0.25 * s }
        }
    }
    pub fn slerp(self, to: Quat, t: f64) -> Quat {
        if t <= 0.0 { return self }
        if t >= 1.0 { return to }
        let mut dot = self.x * to.x + self.y * to.y + self.z * to.z + self.w * to.w;
        let sign = if dot < 0.0 { dot = -dot; -1.0 } else { 1.0 };
        let (a, b) = if dot < 0.9995 {
            let angle = dot.acos();
            (((1.0 - t) * angle).sin() / angle.sin(), sign * (t * angle).sin() / angle.sin())
        } else { (1.0 - t, sign * t) };
        Quat { x: self.x * a + to.x * b, y: self.y * a + to.y * b, z: self.z * a + to.z * b, w: self.w * a + to.w * b }.unit()
    }
    /// First the other turn, and then this one.
    pub fn after(self, o: Quat) -> Quat {
        let (a, b) = (vec3(self.x, self.y, self.z), vec3(o.x, o.y, o.z));
        let v = b * self.w + a * o.w + a.cross(b);
        Quat { x: v.x, y: v.y, z: v.z, w: self.w * o.w - a.dot(b) }
    }
    pub fn back(self) -> Quat { Quat { x: -self.x, y: -self.y, z: -self.z, w: self.w } }
    pub fn turn(self, v: Vec3) -> Vec3 {
        let q = vec3(self.x, self.y, self.z);
        let t = q.cross(v) * 2.0;
        v + t * self.w + q.cross(t)
    }
}
