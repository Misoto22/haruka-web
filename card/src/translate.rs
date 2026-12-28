use naga::{ShaderStage, back::wgsl, front::glsl, valid::{Capabilities, ValidationFlags, Validator}};
use wasm_bindgen::prelude::*;

/// Vulkan's GLSL, as `src/card/glsl.ts` writes it, to WGSL.
#[wasm_bindgen]
pub fn translate(source: &str, vertex: bool) -> Result<String, JsError> {
    let stage = if vertex { ShaderStage::Vertex } else { ShaderStage::Fragment };
    let module = glsl::Frontend::default().parse(&glsl::Options::from(stage), source).map_err(|e| JsError::new(&e.emit_to_string(source)))?;
    let info = Validator::new(ValidationFlags::all(), Capabilities::empty()).validate(&module).map_err(|e| JsError::new(&e.emit_to_string(source)))?;
    wgsl::write_string(&module, &info, wgsl::WriterFlags::empty()).map_err(|e| JsError::new(&e.to_string()))
}
