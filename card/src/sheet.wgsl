// Whole pictures: the next smaller size of one, a piece of the finished picture for the glass, and a clean depth.
struct Sheet { @builtin(position) at: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat, either) corner: vec2u }
/// The number of the copy says which corner of the page `take` begins at: 16 bits across and 16 down.
@vertex fn sheet(@builtin(vertex_index) n: u32, @builtin(instance_index) copy: u32) -> Sheet {
    let uv = vec2f(f32((n << 1u) & 2u), f32(n & 2u));
    return Sheet(vec4f(uv * 2. - 1., 1., 1.), vec2f(uv.x, 1. - uv.y), vec2u(copy >> 16u, copy & 0xffffu));
}
@group(0) @binding(0) var from_: texture_2d<f32>;
@group(0) @binding(1) var even: sampler;
@fragment fn halve(in: Sheet) -> @location(0) vec4f { return textureSampleLevel(from_, even, in.uv, 0.); }
/// The page counts its rows downwards, the shaders theirs upwards; so the corner is the lower left one.
@fragment fn take(in: Sheet) -> @location(0) vec4f {
    return textureLoad(from_, vec2i(i32(in.corner.x) + i32(in.at.x), i32(in.corner.y) - 1 - i32(in.at.y)), 0);
}
@fragment fn nothing(in: Sheet) {}
struct Blank { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f }
@fragment fn blank(in: Sheet) -> Blank { return Blank(vec4f(), vec4f(), vec4f()); }
