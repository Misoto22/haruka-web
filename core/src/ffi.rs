//! The one door for all three: plain C, which Swift reads through `include/lightyears.h` and the browser as WebAssembly.
//! Every pointer must lead to as many values as are named beside it; places are written as x, y, z.
use crate::{bodies, glide, orbit, scale, space::Vec3, stars};
use std::{alloc, slice};

/// Room for so many bytes, for the browser, which has no memory of its own in here. Aligned for every kind of number.
#[unsafe(no_mangle)]
pub extern "C" fn ly_room(bytes: usize) -> *mut u8 { unsafe { alloc::alloc_zeroed(alloc::Layout::from_size_align(bytes.max(1), 8).unwrap()) } }
/// # Safety
/// `room` must come from `ly_room` with the same number of bytes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_leave(room: *mut u8, bytes: usize) { unsafe { alloc::dealloc(room, alloc::Layout::from_size_align(bytes.max(1), 8).unwrap()) } }

#[unsafe(no_mangle)]
pub extern "C" fn ly_distance_at(place: f64, closest: f64) -> f64 { scale::distance_at(place, closest) }
#[unsafe(no_mangle)]
pub extern "C" fn ly_place_of(distance: f64, closest: f64) -> f64 { scale::place_of(distance, closest) }

#[unsafe(no_mangle)]
pub extern "C" fn ly_closer_by(factor: f64, closest: f64) -> f64 { scale::closer_by(factor, closest) }
/// How far away the camera is at each quarter of the journey, and nothing beyond its end.
#[unsafe(no_mangle)]
pub extern "C" fn ly_stop(quarter: u32) -> f64 { scale::STOPS.get(quarter as usize).copied().unwrap_or(0.0) }
#[unsafe(no_mangle)]
pub extern "C" fn ly_end() -> f64 { scale::END }

/// # Safety
/// `elements` holds the seven numbers of an orbit.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_orbit_anomaly(elements: *const f64, time: f64) -> f64 { orbit::anomaly(unsafe { &*elements.cast() }, time) }
/// # Safety
/// `elements` holds the seven numbers of an orbit, `out` has room for three.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_orbit_point(elements: *const f64, eccentric: f64, out: *mut Vec3) { unsafe { *out = orbit::point(&*elements.cast(), eccentric) } }
/// # Safety
/// `out` has room for three numbers.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_moon(time: f64, out: *mut Vec3) { unsafe { *out = orbit::moon(time) } }

/// # Safety
/// `blob` holds `bytes`; the others have room for each of the `bytes / 12` stars, `places` for three numbers of each.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_stars(blob: *const u8, bytes: usize, low: f64, high: f64, places: *mut f32, magnitudes: *mut f32, numbers: *mut u32, shades: *mut u8) {
    let n = bytes / stars::PACKED;
    unsafe {
        stars::unpack(slice::from_raw_parts(blob, bytes), (low, high), stars::Stars {
            places: slice::from_raw_parts_mut(places, n * 3), magnitudes: slice::from_raw_parts_mut(magnitudes, n), numbers: slice::from_raw_parts_mut(numbers, n), shades: slice::from_raw_parts_mut(shades, n),
        });
    }
}
/// # Safety
/// `out` has room for three numbers.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_shade(step: u8, out: *mut [f32; 3]) { unsafe { *out = stars::shade(step) } }

/// # Safety
/// `from` and `to` hold eleven numbers each, `hub` three or is null.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_glide_new(from: *const glide::End, to: *const glide::End, hub: *const Vec3) -> *mut glide::Glide {
    unsafe { Box::into_raw(Box::new(glide::Glide::new(*from, *to, hub.as_ref().copied()))) }
}
/// # Safety
/// `glide` comes from `ly_glide_new`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_glide_seconds(glide: *const glide::Glide) -> f64 { unsafe { (*glide).seconds } }
/// # Safety
/// `glide` comes from `ly_glide_new`, `out` has room for nine numbers.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_glide_at(glide: *const glide::Glide, t: f64, out: *mut glide::Sight) { unsafe { *out = (*glide).at(t) } }
/// # Safety
/// `glide` comes from `ly_glide_new` and is not used again.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_glide_free(glide: *mut glide::Glide) { drop(unsafe { Box::from_raw(glide) }) }

/// What a drawing needs to know of a body.
#[repr(C)]
pub struct Look { pub at: Vec3, pub radius: f64, pub tilt: f64, pub halo: f64, pub grain: f64, pub tone: f64, pub day_hours: f64, pub ring_inner: f64, pub ring_outer: f64, pub glow: u32 }

#[unsafe(no_mangle)]
pub extern "C" fn ly_body_count() -> u32 { bodies::BODIES.len() as u32 }
/// The key of a body, as so many bytes without a zero at the end.
/// # Safety
/// `length` can be written.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_body_key(body: u32, length: *mut usize) -> *const u8 {
    let key = bodies::BODIES[body as usize].key;
    unsafe { *length = key.len() }
    key.as_ptr()
}
/// # Safety
/// `out` can be written.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ly_body_look(body: u32, time: f64, out: *mut Look) {
    let b = &bodies::BODIES[body as usize];
    let [ring_inner, ring_outer] = b.rings.unwrap_or_default();
    unsafe { *out = Look { at: b.place(time), radius: b.radius(), tilt: b.tilt, halo: b.halo, grain: b.grain, tone: b.tone, day_hours: b.day_hours, ring_inner, ring_outer, glow: b.glow } }
}

