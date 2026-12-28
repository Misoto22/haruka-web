//! The numbers by which the page names formats and settings; `src/card/kinds.ts` has the same.
use wgpu::*;

pub const COLOR_FORMATS: [TextureFormat; 25] = [
    TextureFormat::Rgba8Unorm, TextureFormat::Rgba8UnormSrgb, TextureFormat::R8Unorm, TextureFormat::Rgba16Float, TextureFormat::Rgba32Float, TextureFormat::Depth32Float,
    TextureFormat::Rg8Unorm, TextureFormat::R16Float, TextureFormat::Rg16Float, TextureFormat::R32Float, TextureFormat::Bgra8Unorm,
    // Packed ones: each kind as it is, and as colours.
    TextureFormat::Bc7RgbaUnorm, TextureFormat::Bc7RgbaUnormSrgb, TextureFormat::Astc { block: AstcBlock::B4x4, channel: AstcChannel::Unorm }, TextureFormat::Astc { block: AstcBlock::B4x4, channel: AstcChannel::UnormSrgb },
    TextureFormat::Etc2Rgba8Unorm, TextureFormat::Etc2Rgba8UnormSrgb, TextureFormat::Etc2Rgb8Unorm, TextureFormat::Etc2Rgb8UnormSrgb,
    TextureFormat::Bc3RgbaUnorm, TextureFormat::Bc3RgbaUnormSrgb, TextureFormat::Bc1RgbaUnorm, TextureFormat::Bc1RgbaUnormSrgb,
    TextureFormat::Bc5RgUnorm, TextureFormat::Bc4RUnorm,
];
pub const VERTEX_FORMATS: [VertexFormat; 9] = [
    VertexFormat::Float32, VertexFormat::Float32x2, VertexFormat::Float32x3, VertexFormat::Float32x4, VertexFormat::Unorm8x4, VertexFormat::Snorm8x4, VertexFormat::Snorm16x2, VertexFormat::Snorm16x4, VertexFormat::Unorm16x2,
];
pub const TOPOLOGIES: [PrimitiveTopology; 5] = [PrimitiveTopology::TriangleList, PrimitiveTopology::TriangleStrip, PrimitiveTopology::LineList, PrimitiveTopology::LineStrip, PrimitiveTopology::PointList];
pub const FACTORS: [BlendFactor; 10] = [
    BlendFactor::Zero, BlendFactor::One, BlendFactor::Src, BlendFactor::OneMinusSrc, BlendFactor::SrcAlpha, BlendFactor::OneMinusSrcAlpha, BlendFactor::Dst, BlendFactor::OneMinusDst, BlendFactor::DstAlpha, BlendFactor::OneMinusDstAlpha,
];
pub const COMPARES: [CompareFunction; 8] = [
    CompareFunction::Never, CompareFunction::Always, CompareFunction::Less, CompareFunction::LessEqual, CompareFunction::Equal, CompareFunction::GreaterEqual, CompareFunction::Greater, CompareFunction::NotEqual,
];
const WRAPS: [AddressMode; 3] = [AddressMode::ClampToEdge, AddressMode::Repeat, AddressMode::MirrorRepeat];

/// Bits from the lowest: across, down and through (two each), large, small and between sizes blended (one each), compared, and from the eighth of these the anisotropy.
pub fn sampler(device: &Device, bits: u32) -> Sampler {
    let wrap = |at: u32| WRAPS[(bits >> at & 3) as usize];
    let soft = |at: u32| if bits >> at & 1 == 1 { FilterMode::Linear } else { FilterMode::Nearest };
    let all = bits >> 6 & 7 == 7;
    device.create_sampler(&SamplerDescriptor {
        address_mode_u: wrap(0), address_mode_v: wrap(2), address_mode_w: wrap(4), mag_filter: soft(6), min_filter: soft(7),
        mipmap_filter: if bits >> 8 & 1 == 1 { MipmapFilterMode::Linear } else { MipmapFilterMode::Nearest },
        lod_max_clamp: if bits >> 10 & 1 == 1 { 32.0 } else { 0.0 },
        compare: (bits >> 9 & 1 == 1).then_some(CompareFunction::LessEqual),
        anisotropy_clamp: if all { (bits >> 16).clamp(1, 16) as u16 } else { 1 }, ..Default::default()
    })
}
