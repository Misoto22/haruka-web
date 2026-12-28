//! Keeps buffers, pictures and shaders under numbers, notes what is to be drawn, and hands a whole frame to the card at once.
use crate::kinds::*;
use std::{collections::HashMap, hash::{BuildHasherDefault, Hasher}};
use wasm_bindgen::prelude::*;
use web_sys::{HtmlCanvasElement, HtmlImageElement, ImageBitmap};
use wgpu::{util::DeviceExt, *};

/// Each use of a block of uniforms begins at such a step.
const STEP: usize = 256;
/// What a card may be able to read packed.
const PACKED: Features = Features::TEXTURE_COMPRESSION_BC.union(Features::TEXTURE_COMPRESSION_ETC2).union(Features::TEXTURE_COMPRESSION_ASTC);
const DEPTH: TextureFormat = TextureFormat::Depth32Float;

/// `first` is its largest size alone, which can be drawn into; `smaller` how each of the others is made from the one before.
struct Picture { texture: Texture, view: TextureView, first: Option<TextureView>, smaller: Vec<(BindGroup, TextureView)>, age: u32 }

/// Quick, for keys that are a few of our own numbers.
#[derive(Default)]
struct Mix(u64);
impl Hasher for Mix {
    fn finish(&self) -> u64 { self.0 }
    fn write(&mut self, bytes: &[u8]) { for part in bytes.chunks(4) { self.write_u32(part.iter().fold(0, |sum, byte| sum << 8 | u32::from(*byte))) } }
    fn write_u32(&mut self, v: u32) { self.0 = (self.0.rotate_left(5) ^ u64::from(v)).wrapping_mul(0x517c_c1b7_2722_0a95) }
    fn write_usize(&mut self, v: usize) { self.write_u32(v as u32) }
}
type Quick<K, V> = HashMap<K, V, BuildHasherDefault<Mix>>;
/// A pipeline is asked for under a number, compiled beside the drawing, and fetched once it has arrived.
enum Made { Ready(RenderPipeline), Asked(u32), Arrived(u32) }
struct Program { vertex: ShaderModule, fragment: ShaderModule, layout: BindGroupLayout, wide: PipelineLayout, bytes: usize }

/// Where something is drawn: a picture of ours, several at once, one side of a cube in one of its sizes, or the page with (`Main`) or without (`Over`) smoothed edges.
#[derive(Clone, PartialEq)]
enum Place { Main, Over, Own(Vec<u32>, u32), Side { cube: u32, side: u32, level: u32, depth: u32 } }
struct Stroke { pipeline: RenderPipeline, bound: BindGroup, at: u32, buffers: Vec<(u32, u32)>, order: Option<(u32, bool)>, first: u32, count: u32, copies: u32, scissor: Option<[u32; 4]> }
enum Step { Stroke(Stroke), Depth, Blank([u32; 4]) }
enum Work {
    Pass { place: Place, clear: Option<Color>, depth: bool, steps: Vec<Step> },
    Halve(u32),
    Take { into: u32, corner: [u32; 2] },
}

#[wasm_bindgen]
pub struct Card {
    device: Device, queue: Queue, surface: Surface<'static>, how: SurfaceConfiguration,
    buffers: Quick<u32, Buffer>, pictures: Quick<u32, Picture>, programs: Vec<Program>,
    pipelines: Quick<Vec<u32>, Made>, asked: Quick<u32, Vec<u32>>, samplers: Quick<u32, Sampler>, bounds: Quick<Vec<u32>, BindGroup>,
    /// The sets of formats that were drawn into, for the keys of `pipelines`.
    mixes: Vec<Vec<TextureFormat>>, even: Sampler,
    /// The functions of `sheet.wgsl` as pipelines, by what they are drawn into; and what they look at.
    sheet: ShaderModule, tools: HashMap<Tool, Made>, looks: [BindGroupLayout; 2],
    /// Pictures whose smaller sizes wait for the shader that makes them.
    later: Vec<u32>, next: u32, dropped: Vec<u32>, uniforms: Vec<u8>, slots: Buffer, work: Vec<Work>,
    /// The picture with all its samples, how far away everything in it is, and the finished one.
    main: Option<[TextureView; 2]>, page: Option<SurfaceTexture>,
}

/// Which function, into which formats, and with how many samples.
type Tool = (&'static str, Vec<TextureFormat>, u32);

fn fail(e: impl ToString) -> JsError { JsError::new(&e.to_string()) }

#[wasm_bindgen]
impl Card {
    pub async fn open(canvas: HtmlCanvasElement) -> Result<Card, JsError> {
        let mut how = InstanceDescriptor::new_without_display_handle();
        how.backends = Backends::BROWSER_WEBGPU;
        let instance = Instance::new(how);
        let size = [canvas.width().max(1), canvas.height().max(1)];
        let surface = instance.create_surface(SurfaceTarget::Canvas(canvas)).map_err(fail)?;
        let adapter = instance.request_adapter(&RequestAdapterOptions { power_preference: PowerPreference::HighPerformance, compatible_surface: Some(&surface), ..Default::default() }).await.map_err(fail)?;
        let limits = Limits { max_texture_dimension_2d: adapter.limits().max_texture_dimension_2d, ..Limits::default() };
        let (device, queue) = adapter.request_device(&DeviceDescriptor { required_features: adapter.features() & PACKED, required_limits: limits, ..Default::default() }).await.map_err(fail)?;
        let mut how = surface.get_default_config(&adapter, size[0], size[1]).ok_or(JsError::new("no way to draw to the page"))?;
        // The shaders write display values, so nothing may convert them.
        how.format = surface.get_capabilities(&adapter).formats.into_iter().find(|f| matches!(f, TextureFormat::Bgra8Unorm | TextureFormat::Rgba8Unorm)).ok_or(JsError::new("no plain format"))?;
        how.usage = TextureUsages::RENDER_ATTACHMENT | TextureUsages::TEXTURE_BINDING | TextureUsages::COPY_SRC;
        surface.configure(&device, &how);
        let sheet = device.create_shader_module(ShaderModuleDescriptor { label: Some("sheet"), source: ShaderSource::Wgsl(include_str!("sheet.wgsl").into()) });
        let entry = |binding, ty| BindGroupLayoutEntry { binding, visibility: ShaderStages::FRAGMENT, ty, count: None };
        let picture = entry(0, BindingType::Texture { sample_type: TextureSampleType::Float { filterable: true }, view_dimension: TextureViewDimension::D2, multisampled: false });
        let looks = [&[picture][..], &[picture, entry(1, BindingType::Sampler(SamplerBindingType::Filtering))]].map(|entries| device.create_bind_group_layout(&BindGroupLayoutDescriptor { label: None, entries }));
        let even = device.create_sampler(&SamplerDescriptor { mag_filter: FilterMode::Linear, min_filter: FilterMode::Linear, ..Default::default() });
        let slots = room(&device, 1 << 16);
        Ok(Card {
            device, queue, surface, how, buffers: Quick::default(), pictures: Quick::default(), programs: vec![], pipelines: Quick::default(), asked: Quick::default(), samplers: Quick::default(), bounds: Quick::default(), mixes: vec![], even,
            sheet, tools: HashMap::new(), looks, later: vec![], next: 1, dropped: vec![], uniforms: vec![], slots, work: vec![], main: None, page: None,
        })
    }
    pub fn anisotropy(&self) -> u32 { 16 }
    /// Which packed pictures it can read, as bits: BC, ETC2 and ASTC.
    pub fn packed(&self) -> u32 { [Features::TEXTURE_COMPRESSION_BC, Features::TEXTURE_COMPRESSION_ETC2, Features::TEXTURE_COMPRESSION_ASTC].iter().enumerate().map(|(n, one)| u32::from(self.device.features().contains(*one)) << n).sum() }
    pub fn largest(&self) -> u32 { self.device.limits().max_texture_dimension_2d }

    pub fn fit(&mut self, width: u32, height: u32) {
        let most = self.largest();
        (self.how.width, self.how.height) = (width.clamp(1, most), height.clamp(1, most));
        self.page = None;
        self.surface.configure(&self.device, &self.how);
        self.main = None;
    }

    fn number(&mut self) -> u32 { self.next += 1; self.next }

    pub fn buffer(&mut self, bytes: &[u8], order: bool) -> u32 {
        let id = self.number();
        let mut contents = bytes.to_vec();
        contents.resize(bytes.len().next_multiple_of(4).max(16), 0);
        let usage = if order { BufferUsages::INDEX } else { BufferUsages::VERTEX } | BufferUsages::COPY_DST;
        self.buffers.insert(id, self.device.create_buffer_init(&util::BufferInitDescriptor { label: None, contents: &contents, usage }));
        id
    }
    /// The length must be a multiple of four.
    pub fn refill(&self, id: u32, bytes: &[u8]) { if let Some(buffer) = self.buffers.get(&id) { self.queue.write_buffer(buffer, 0, bytes) } }
    pub fn drop_buffer(&mut self, id: u32) { self.dropped.push(id); self.tidy() }
    /// What the frame that is being noted still needs stays until it is sent.
    fn tidy(&mut self) {
        if !self.work.is_empty() { return }
        for id in std::mem::take(&mut self.dropped) { if self.buffers.remove(&id).is_none() { self.forget(id); self.pictures.remove(&id); } }
    }

    /// A picture with nothing in it yet; `deep` above 1 makes it a solid, `sizes` all its smaller sizes as well.
    pub fn picture(&mut self, width: u32, height: u32, deep: u32, format: usize, sizes: bool) -> u32 {
        let id = self.number();
        self.make(id, [width, height, deep], COLOR_FORMATS[format], if sizes { width.max(height).ilog2() + 1 } else { 1 }, false);
        id
    }
    /// The six sides of a cube, with so many sizes.
    pub fn cube(&mut self, size: u32, format: usize, levels: u32) -> u32 {
        let id = self.number();
        self.make(id, [size, size, 6], COLOR_FORMATS[format], levels, true);
        id
    }
    /// One that comes packed and with all its sizes, for `fill_size`.
    pub fn packed_picture(&mut self, width: u32, height: u32, format: usize, levels: u32) -> u32 {
        let id = self.number();
        self.make(id, [width, height, 1], COLOR_FORMATS[format], levels, false);
        id
    }
    pub fn fill_size(&self, id: u32, level: u32, bytes: &[u8]) {
        let Some(Picture { texture, .. }) = self.pictures.get(&id) else { return };
        let (format, size) = (texture.format(), texture.size().mip_level_size(level, TextureDimension::D2));
        let (across, _) = format.block_dimensions();
        let row = size.width.div_ceil(across) * format.block_copy_size(None).unwrap_or(4);
        self.queue.write_texture(TexelCopyTextureInfo { mip_level: level, ..texture.as_image_copy() }, bytes, TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(row), rows_per_image: None }, size.physical_size(format));
    }
    fn make(&mut self, id: u32, [width, height, deep]: [u32; 3], format: TextureFormat, levels: u32, cube: bool) {
        let solid = deep > 1 && !cube;
        let usage = TextureUsages::TEXTURE_BINDING | TextureUsages::COPY_DST | if solid || format.is_compressed() { TextureUsages::empty() } else { TextureUsages::RENDER_ATTACHMENT };
        let texture = self.device.create_texture(&TextureDescriptor {
            label: None, size: Extent3d { width, height, depth_or_array_layers: deep }, mip_level_count: levels, sample_count: 1,
            dimension: if solid { TextureDimension::D3 } else { TextureDimension::D2 }, format, usage, view_formats: &[],
        });
        let view = texture.create_view(&TextureViewDescriptor { dimension: cube.then_some(TextureViewDimension::Cube), ..Default::default() });
        let first = usage.contains(TextureUsages::RENDER_ATTACHMENT).then(|| one_size(&texture, 0, 0));
        let age = self.next;
        self.next += 1;
        self.pictures.insert(id, Picture { texture, view, first, smaller: vec![], age });
    }
    /// Gives a picture another size; what was in it is lost.
    pub fn resize(&mut self, id: u32, width: u32, height: u32) {
        let Some(old) = self.pictures.get(&id) else { return };
        let (size, format, sizes) = (old.texture.size(), old.texture.format(), old.texture.mip_level_count() > 1);
        let levels = if sizes { width.max(height).ilog2() + 1 } else { 1 };
        if [size.width, size.height] != [width, height] { self.forget(id); self.make(id, [width, height, 1], format, levels, false) }
    }
    pub fn fill(&self, id: u32, bytes: &[u8]) {
        let Some(Picture { texture, .. }) = self.pictures.get(&id) else { return };
        let Extent3d { width, height, .. } = texture.size();
        let row = width * texture.format().block_copy_size(None).unwrap_or(4);
        self.queue.write_texture(texture.as_image_copy(), bytes, TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(row), rows_per_image: Some(height) }, texture.size());
    }
    /// Puts a decoded picture, or a strip of one, into the rows from `row` on.
    pub fn paste(&self, id: u32, from: ImageBitmap, row: u32) { self.copy(id, ExternalImageSource::ImageBitmap(from), row, false) }
    /// A whole picture of the page; its last row comes first where it is `turned`.
    pub fn paste_image(&self, id: u32, from: HtmlImageElement, turned: bool) { self.copy(id, ExternalImageSource::HTMLImageElement(from), 0, turned) }
    pub fn paste_canvas(&self, id: u32, from: HtmlCanvasElement, turned: bool) { self.copy(id, ExternalImageSource::HTMLCanvasElement(from), 0, turned) }
    fn copy(&self, id: u32, source: ExternalImageSource, row: u32, flip_y: bool) {
        let Some(Picture { texture, .. }) = self.pictures.get(&id) else { return };
        let size = Extent3d { width: source.width(), height: source.height(), depth_or_array_layers: 1 };
        let to = TexelCopyTextureInfo { origin: Origin3d { x: 0, y: row, z: 0 }, ..texture.as_image_copy() }.to_tagged(PredefinedColorSpace::Srgb, false);
        self.queue.copy_external_image_to_texture(&CopyExternalImageSourceInfo { source, origin: Origin2d::ZERO, flip_y }, to, size);
    }
    /// Makes all smaller sizes, with the next frame, or as soon as there is a shader for it; says whether there is.
    pub fn halve(&mut self, id: u32) -> bool {
        let there = self.halver(id).is_some();
        if there { self.work.push(Work::Halve(id)) } else if !self.later.contains(&id) { self.later.push(id) }
        there
    }
    pub fn drop_picture(&mut self, id: u32) { self.dropped.push(id); self.tidy() }
    fn forget(&mut self, id: u32) { if let Some(old) = self.pictures.get(&id) { let age = old.age; self.bounds.retain(|key, _| !key[1..].chunks(2).any(|pair| pair[0] == age)) } }

    /// `kinds` has a letter for each picture: f, s or c for a flat one, a solid or a cube, d for one of depths, and a capital if the corners look at it as well; `bytes` is the length of the block of uniforms.
    pub fn program(&mut self, vertex: &str, fragment: &str, kinds: &str, bytes: usize) -> usize {
        let module = |source: &str| self.device.create_shader_module(ShaderModuleDescriptor { label: None, source: ShaderSource::Wgsl(source.into()) });
        let entry = |binding, visibility, ty| BindGroupLayoutEntry { binding, visibility, ty, count: None };
        let mut entries = vec![entry(0, ShaderStages::VERTEX_FRAGMENT, BindingType::Buffer { ty: BufferBindingType::Uniform, has_dynamic_offset: true, min_binding_size: None })];
        for (n, kind) in kinds.chars().enumerate() {
            let n = n as u32 * 2 + 1;
            let seen = if kind.is_ascii_uppercase() { ShaderStages::VERTEX_FRAGMENT } else { ShaderStages::FRAGMENT };
            let kind = kind.to_ascii_lowercase();
            let view_dimension = match kind { 's' => TextureViewDimension::D3, 'c' => TextureViewDimension::Cube, _ => TextureViewDimension::D2 };
            let (sample_type, sampler) = if kind == 'd' { (TextureSampleType::Depth, SamplerBindingType::Comparison) } else { (TextureSampleType::Float { filterable: true }, SamplerBindingType::Filtering) };
            entries.push(entry(n, seen, BindingType::Texture { sample_type, view_dimension, multisampled: false }));
            entries.push(entry(n + 1, seen, BindingType::Sampler(sampler)));
        }
        let layout = self.device.create_bind_group_layout(&BindGroupLayoutDescriptor { label: None, entries: &entries });
        let wide = self.device.create_pipeline_layout(&PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&layout)], immediate_size: 0 });
        self.programs.push(Program { vertex: module(vertex), fragment: module(fragment), layout, wide, bytes });
        self.programs.len() - 1
    }

    fn place(&self) -> Place { self.work.iter().rev().find_map(|work| if let Work::Pass { place, .. } = work { Some(place.clone()) } else { None }).unwrap_or(Place::Main) }
    fn begin(&mut self, place: Place, clear: Option<Color>, depth: bool) { self.work.push(Work::Pass { place, clear, depth, steps: vec![] }) }
    /// What follows is drawn to the page, whose edges are smooth until `finish`.
    pub fn onto_page(&mut self, finished: bool) { let place = if finished { Place::Over } else { Place::Main }; if self.place() != place || !matches!(self.work.last(), Some(Work::Pass { .. })) { self.begin(place, None, false) } }
    /// What follows is drawn into these pictures at once; `depth` is one of depths, or 0.
    pub fn onto(&mut self, pictures: &[u32], depth: u32) { let place = Place::Own(pictures.to_vec(), depth); if self.place() != place || !matches!(self.work.last(), Some(Work::Pass { .. })) { self.begin(place, None, false) } }
    /// What follows is drawn into one side of a cube, in one of its sizes.
    pub fn onto_side(&mut self, cube: u32, side: u32, level: u32, depth: u32) { let place = Place::Side { cube, side, level, depth }; if self.place() != place || !matches!(self.work.last(), Some(Work::Pass { .. })) { self.begin(place, None, false) } }
    pub fn clear(&mut self, r: f64, g: f64, b: f64, a: f64) {
        let color = Color { r, g, b, a };
        if let Some(Work::Pass { clear, depth, steps, .. }) = self.work.last_mut() && steps.is_empty() { *clear = Some(color); *depth = true; return }
        let place = self.place();
        self.begin(place, Some(color), true);
    }
    /// Empties a part of the pictures that are drawn into: from where across and down, how wide and how high. Like `draw` it says whether it could.
    pub fn clear_part(&mut self, x: u32, y: u32, width: u32, height: u32) -> bool {
        let (formats, samples, _) = self.formats(&self.place());
        if self.tool(("blank", formats, samples)).is_none() { return false }
        if let Some(Work::Pass { steps, .. }) = self.work.last_mut() { steps.push(Step::Blank([x, y, width, height])) }
        true
    }
    /// Within a pass, or everything drawn so far would have to be written to memory and read back.
    pub fn clear_depth(&mut self) -> bool {
        let (formats, samples, depth) = self.formats(&self.place());
        if depth && self.tool(("nothing", formats, samples)).is_none() { return false }
        if let Some(Work::Pass { steps, .. }) = self.work.last_mut() { steps.push(Step::Depth) }
        true
    }
    /// Keeps a piece of the finished picture, counted from its upper left corner, with all smaller sizes.
    pub fn take(&mut self, into: u32, x: u32, y: u32) {
        let ready = self.taker().is_some();
        if self.halver(into).is_some() && ready { self.work.push(Work::Take { into, corner: [x, y] }); self.work.push(Work::Halve(into)) }
    }

    fn formats(&self, place: &Place) -> (Vec<TextureFormat>, u32, bool) {
        match place {
            Place::Main => (vec![self.how.format], 4, true),
            Place::Over => (vec![self.how.format], 1, false),
            Place::Own(all, depth) => (all.iter().filter_map(|id| self.pictures.get(id)).map(|p| p.texture.format()).collect(), 1, *depth != 0),
            Place::Side { cube, depth, .. } => (self.pictures.get(cube).map(|p| p.texture.format()).into_iter().collect(), 1, *depth != 0),
        }
    }

    /// `words`: the program; the first corner, how many, and how many copies; the number of the index buffer or 0, and whether its numbers are long; whether only a part is drawn on, and
    /// which: across, down, wide, high; then the state: topology; side that is not drawn (0 none, 1 front, 2 back); whether the picture stands on its head; depth compare, or -1 for none;
    /// whether depth is written; whether colour is; whether it is mixed; and how: four factors. Then how many attributes there are, and for each its buffer, where it begins, its step,
    /// format, and whether it goes by copies. The rest is for each picture its number and its sampler.
    /// Gives back whether it is drawn: it is left out until its shaders are compiled.
    pub fn draw(&mut self, words: &[u32], uniforms: &[u8]) -> bool {
        if !matches!(self.work.last(), Some(Work::Pass { .. })) { let place = self.place(); self.begin(place, None, false) }
        let Ok(pipeline) = self.brush(words) else { return false };
        let ([program, first, count, copies, order, long, cut], rest) = words.split_first_chunk().expect("a stroke");
        let (scissor, rest) = rest.split_first_chunk::<4>().expect("a part");
        let (buffers, pictures) = rest[12..].split_at(rest[11] as usize * 5);
        let mut name = Vec::with_capacity(1 + pictures.len());
        name.push(*program);
        for pair in pictures.chunks(2) {
            let Some(picture) = self.pictures.get(&pair[0]) else { return false };
            name.extend([picture.age, pair[1]]);
            if !self.samplers.contains_key(&pair[1]) { self.samplers.insert(pair[1], sampler(&self.device, pair[1])); }
        }
        let mut at = self.uniforms.len();
        if (at + uniforms.len()).next_multiple_of(STEP) as u64 > self.slots.size() {
            // Those already noted keep the smaller one, which is filled before the frame is sent.
            self.flush_uniforms();
            self.uniforms.clear();
            self.slots = room(&self.device, self.slots.size() * 2);
            self.bounds.clear();
            at = 0;
        }
        self.uniforms.extend_from_slice(uniforms);
        self.uniforms.resize(self.uniforms.len().next_multiple_of(STEP), 0);
        let bound = match self.bounds.get(&name) {
            Some(made) => made.clone(),
            None => {
                let Program { layout, bytes, .. } = &self.programs[*program as usize];
                let mut entries = vec![BindGroupEntry { binding: 0, resource: BindingResource::Buffer(BufferBinding { buffer: &self.slots, offset: 0, size: BufferSize::new(*bytes as u64) }) }];
                for (n, pair) in pictures.chunks(2).enumerate() {
                    entries.push(BindGroupEntry { binding: n as u32 * 2 + 1, resource: BindingResource::TextureView(&self.pictures[&pair[0]].view) });
                    entries.push(BindGroupEntry { binding: n as u32 * 2 + 2, resource: BindingResource::Sampler(&self.samplers[&pair[1]]) });
                }
                let made = self.device.create_bind_group(&BindGroupDescriptor { label: None, layout, entries: &entries });
                self.bounds.insert(name, made.clone());
                made
            }
        };
        let stroke = Stroke {
            pipeline, bound, at: at as u32, buffers: buffers.chunks(5).map(|b| (b[0], b[1])).collect(), order: (*order != 0).then_some((*order, *long != 0)), first: *first, count: *count, copies: *copies,
            scissor: (*cut != 0).then_some(*scissor),
        };
        if let Some(Work::Pass { steps, .. }) = self.work.last_mut() { steps.push(Step::Stroke(stroke)) }
        true
    }
    /// Has the pipeline made that `draw` would need for the same words here; the number under which it will arrive, or 0 if it is there.
    pub fn ask(&mut self, words: &[u32]) -> u32 { self.brush(words).map_or_else(|number| number, |_| 0) }
    pub fn arrived(&mut self, number: u32) {
        for made in self.tools.values_mut() { if matches!(made, Made::Asked(one) if *one == number) { *made = Made::Arrived(number) } }
        if let Some(key) = self.asked.remove(&number) { let made = self.pipelines.entry(key).or_insert(Made::Asked(number)); if matches!(made, Made::Asked(_)) { *made = Made::Arrived(number) } }
    }
    /// The browser's own device, for the page to compile beside the drawing.
    pub fn device(&self) -> JsValue { self.device.as_webgpu().map_or(JsValue::NULL, |device| device.clone().into()) }

    /// Hands everything to the card. Nothing may be drawn to the page after it, until the next frame.
    /// Says whether all pictures have their smaller sizes.
    pub fn send(&mut self) -> bool {
        self.flush_uniforms();
        self.uniforms.clear();
        let mut pen = self.device.create_command_encoder(&Default::default());
        for id in std::mem::take(&mut self.later) { if self.pictures.contains_key(&id) { if self.halver(id).is_some() { self.work.insert(0, Work::Halve(id)) } else { self.later.push(id) } } }
        let work = std::mem::take(&mut self.work);
        let shown = work.iter().any(|w| matches!(w, Work::Pass { place: Place::Main | Place::Over, .. } | Work::Take { .. }));
        if shown && self.page.is_none() {
            match self.surface.get_current_texture() {
                CurrentSurfaceTexture::Success(page) | CurrentSurfaceTexture::Suboptimal(page) => self.page = Some(page),
                _ => { self.surface.configure(&self.device, &self.how); return false }
            }
        }
        let page = self.page.as_ref().map(|page| page.texture.create_view(&Default::default()));
        // All pieces of the page are taken from the same one.
        let taken = page.as_ref().filter(|_| work.iter().any(|w| matches!(w, Work::Take { .. }))).map(|page| self.device.create_bind_group(&BindGroupDescriptor {
            label: None, layout: &self.looks[0], entries: &[BindGroupEntry { binding: 0, resource: BindingResource::TextureView(page) }],
        }));
        let last = work.iter().rposition(|w| matches!(w, Work::Pass { place: Place::Main, .. }));
        for (n, one) in work.into_iter().enumerate() {
            match one {
                Work::Halve(id) => self.make_sizes(&mut pen, id),
                Work::Take { into, corner: [x, y] } => if let (Some(page), Some(taker), Some(Picture { texture, first: Some(first), .. })) = (&taken, self.taker(), self.pictures.get(&into)) { sheet_pass(&mut pen, &taker, page, first, x << 16 | (y + texture.height())) },
                Work::Pass { place, clear, depth, steps } => self.pass(&mut pen, page.as_ref(), place, clear, depth, steps, last == Some(n)),
            }
        }
        self.queue.submit([pen.finish()]);
        self.tidy();
        if let Some(page) = self.page.take() { self.queue.present(page) }
        self.later.is_empty()
    }
}

impl Card {
    fn flush_uniforms(&self) { if !self.uniforms.is_empty() { self.queue.write_buffer(&self.slots, 0, &self.uniforms) } }

    /// A pipeline that fills a picture, or only its depth; asked for and fetched as those in `brush` are.
    fn tool(&mut self, tool: Tool) -> Option<RenderPipeline> {
        let name = match self.tools.get(&tool) {
            Some(Made::Ready(made)) => return Some(made.clone()),
            Some(Made::Asked(_)) => return None,
            Some(Made::Arrived(number)) => format!("fetch {number}"),
            None => format!("ask {}", self.number()),
        };
        let (what, formats, samples) = &tool;
        let deep = *what == "nothing";
        let look = match *what { "take" => Some(&self.looks[0]), "halve" => Some(&self.looks[1]), _ => None };
        let layout = self.device.create_pipeline_layout(&PipelineLayoutDescriptor { label: None, bind_group_layouts: look.map(Some).as_slice(), immediate_size: 0 });
        let made = whole(&self.device, &self.sheet, &name, &layout, what, formats, *samples, deep);
        if name.starts_with("ask") { self.tools.insert(tool, Made::Asked(self.next)); return None }
        self.tools.insert(tool, Made::Ready(made.clone()));
        Some(made)
    }
    fn taker(&mut self) -> Option<RenderPipeline> { self.tool(("take", vec![TextureFormat::Bgra8Unorm], 1)) }
    fn halver(&mut self, id: u32) -> Option<RenderPipeline> { let format = self.pictures.get(&id)?.texture.format(); self.tool(("halve", vec![format], 1)) }

    /// The pipeline for a stroke, or the number under which it will arrive.
    fn brush(&mut self, words: &[u32]) -> Result<RenderPipeline, u32> {
        let (program, long) = (words[0], words[5]);
        let (state, rest) = words[11..].split_first_chunk::<11>().expect("a state");
        let buffers = &rest[1..1 + rest[0] as usize * 5];
        let (formats, samples, depth) = self.formats(&self.place());
        let mix = self.mixes.iter().position(|one| *one == formats).unwrap_or_else(|| { self.mixes.push(formats.clone()); self.mixes.len() - 1 });
        let mut key = Vec::with_capacity(16 + buffers.len());
        key.extend([program, long, mix as u32, samples << 1 | u32::from(depth)]);
        key.extend(state);
        for b in buffers.chunks(5) { key.extend([b[2], b[3], b[4]]) }
        let name = match self.pipelines.get(&key) {
            Some(Made::Ready(made)) => return Ok(made.clone()),
            Some(Made::Asked(number)) => return Err(*number),
            Some(Made::Arrived(number)) => format!("fetch {number}"),
            None => format!("ask {}", self.number()),
        };
        // `src/card/card.ts` answers to these names.
        let made = self.pipeline(&name, &self.programs[program as usize], &state.map(|v| v as i32), buffers, &formats, samples, depth, long != 0);
        if name.starts_with("ask") {
            self.asked.insert(self.next, key.clone());
            self.pipelines.insert(key, Made::Asked(self.next));
            return Err(self.next);
        }
        self.pipelines.insert(key, Made::Ready(made.clone()));
        Ok(made)
    }
    #[allow(clippy::too_many_arguments)]
    fn pipeline(&self, label: &str, program: &Program, state: &[i32], buffers: &[u32], formats: &[TextureFormat], samples: u32, depth: bool, long: bool) -> RenderPipeline {
        let &[topology, hidden, turned, compare, solid, colored, mixed, from, onto, from_alpha, onto_alpha] = state else { panic!("a state has eleven numbers") };
        let attributes: Vec<[VertexAttribute; 1]> = buffers.chunks(5).enumerate().map(|(n, b)| [VertexAttribute { format: VERTEX_FORMATS[b[3] as usize], offset: 0, shader_location: n as u32 }]).collect();
        let layouts: Vec<_> = buffers.chunks(5).zip(&attributes).map(|(b, attributes)| Some(VertexBufferLayout { array_stride: b[2] as u64, step_mode: if b[4] != 0 { VertexStepMode::Instance } else { VertexStepMode::Vertex }, attributes })).collect();
        let factor = |n: i32| FACTORS[n as usize];
        let mix = |from, onto| BlendComponent { src_factor: factor(from), dst_factor: factor(onto), operation: BlendOperation::Add };
        let blend = (mixed != 0).then(|| BlendState { color: mix(from, onto), alpha: mix(from_alpha, onto_alpha) });
        let targets: Vec<_> = formats.iter().map(|format| Some(ColorTargetState { format: *format, blend, write_mask: if colored != 0 { ColorWrites::ALL } else { ColorWrites::empty() } })).collect();
        let topology = TOPOLOGIES[topology as usize];
        self.device.create_render_pipeline(&RenderPipelineDescriptor {
            label: Some(label), layout: Some(&program.wide),
            vertex: VertexState { module: &program.vertex, entry_point: None, compilation_options: Default::default(), buffers: &layouts },
            fragment: Some(FragmentState { module: &program.fragment, entry_point: None, compilation_options: Default::default(), targets: &targets }),
            primitive: PrimitiveState {
                topology, strip_index_format: matches!(topology, PrimitiveTopology::TriangleStrip | PrimitiveTopology::LineStrip).then_some(if long { IndexFormat::Uint32 } else { IndexFormat::Uint16 }),
                front_face: if turned != 0 { FrontFace::Cw } else { FrontFace::Ccw }, cull_mode: match hidden { 1 => Some(Face::Front), 2 => Some(Face::Back), _ => None }, ..Default::default()
            },
            depth_stencil: depth.then(|| DepthStencilState { format: DEPTH, depth_write_enabled: Some(solid != 0), depth_compare: Some(COMPARES[if compare < 0 { 1 } else { compare as usize }]), stencil: Default::default(), bias: Default::default() }),
            multisample: MultisampleState { count: samples, ..Default::default() }, multiview_mask: None, cache: None,
        })
    }

    #[allow(clippy::too_many_arguments)]
    fn pass(&mut self, pen: &mut CommandEncoder, page: Option<&TextureView>, place: Place, clear: Option<Color>, clean: bool, steps: Vec<Step>, last: bool) {
        if clear.is_none() && steps.is_empty() && !(place == Place::Main && last) { return }
        let (formats, samples, depth) = self.formats(&place);
        if place == Place::Main && self.main.is_none() {
            let view = |format| self.device.create_texture(&TextureDescriptor {
                label: None, size: Extent3d { width: self.how.width, height: self.how.height, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: 4, dimension: TextureDimension::D2, format, usage: TextureUsages::RENDER_ATTACHMENT, view_formats: &[],
            }).create_view(&Default::default());
            self.main = Some([view(self.how.format), view(DEPTH)]);
        }
        let wiper = if depth && steps.iter().any(|step| matches!(step, Step::Depth)) { self.tool(("nothing", formats.clone(), samples)) } else { None };
        let blanker = if steps.iter().any(|step| matches!(step, Step::Blank(_))) { self.tool(("blank", formats, samples)) } else { None };
        let load = clear.map_or(LoadOp::Load, LoadOp::Clear);
        let color = |view, resolve_target, store| Some(RenderPassColorAttachment { view, depth_slice: None, resolve_target, ops: Operations { load, store } });
        let side = if let Place::Side { cube, side, level, .. } = &place { self.pictures.get(cube).map(|p| one_size(&p.texture, *level, *side)) } else { None };
        let (mut colors, mut far) = (vec![], None);
        match &place {
            Place::Main => {
                let (Some([picture, deep]), Some(page)) = (&self.main, page) else { return };
                colors.push(color(picture, last.then_some(page), if last { StoreOp::Discard } else { StoreOp::Store }));
                far = Some((deep, if last { StoreOp::Discard } else { StoreOp::Store }));
            }
            Place::Over => { let Some(page) = page else { return }; colors.push(color(page, None, StoreOp::Store)) }
            Place::Own(all, deep) => {
                for id in all { if let Some(Picture { first: Some(first), .. }) = self.pictures.get(id) { colors.push(color(first, None, StoreOp::Store)) } }
                far = self.pictures.get(deep).map(|picture| (&picture.view, StoreOp::Store));
            }
            Place::Side { depth, .. } => {
                if let Some(side) = &side { colors.push(color(side, None, StoreOp::Store)) }
                far = self.pictures.get(depth).map(|picture| (&picture.view, StoreOp::Store));
            }
        }
        let mut pass = pen.begin_render_pass(&RenderPassDescriptor {
            label: None, color_attachments: &colors,
            depth_stencil_attachment: far.map(|(view, store)| RenderPassDepthStencilAttachment { view, depth_ops: Some(Operations { load: if clean { LoadOp::Clear(1.0) } else { LoadOp::Load }, store }), stencil_ops: None }), ..Default::default()
        });
        let whole = match &place {
            Place::Main | Place::Over => [self.how.width, self.how.height],
            Place::Own(all, deep) => all.first().or(Some(deep)).and_then(|id| self.pictures.get(id)).map_or([1, 1], |p| [p.texture.width(), p.texture.height()]),
            Place::Side { cube, level, .. } => self.pictures.get(cube).map_or([1, 1], |p| [p.texture.width() >> level; 2]),
        };
        let whole = [0, 0, whole[0], whole[1]];
        let mut room = whole;
        // What is set stays set from one stroke to the next.
        let (mut brush, mut held_order): (Option<RenderPipeline>, _) = (None, None);
        let mut held: Vec<Option<(u32, u32)>> = vec![];
        for step in steps {
            let now = match &step { Step::Blank(part) => *part, Step::Stroke(Stroke { scissor: Some(part), .. }) => *part, _ => whole };
            if now != room { room = now; pass.set_scissor_rect(now[0], now[1], now[2], now[3]) }
            match step {
                Step::Depth => if let Some(wiper) = &wiper { brush = None; pass.set_pipeline(wiper); pass.draw(0..3, 0..1) },
                Step::Blank(_) => if let Some(blanker) = &blanker { brush = None; pass.set_pipeline(blanker); pass.draw(0..3, 0..1) },
                Step::Stroke(stroke) => {
                    if !stroke.buffers.iter().all(|(id, _)| self.buffers.contains_key(id)) { continue }
                    if brush.as_ref() != Some(&stroke.pipeline) { pass.set_pipeline(&stroke.pipeline); brush = Some(stroke.pipeline) }
                    pass.set_bind_group(0, &stroke.bound, &[stroke.at]);
                    held.resize(held.len().max(stroke.buffers.len()), None);
                    for (n, one @ (id, from)) in stroke.buffers.iter().enumerate() { if held[n] != Some(*one) { held[n] = Some(*one); pass.set_vertex_buffer(n as u32, self.buffers[id].slice(*from as u64..)) } }
                    let range = stroke.first..stroke.first + stroke.count;
                    match stroke.order {
                        Some((id, long)) => if let Some(order) = self.buffers.get(&id) {
                            if held_order != Some(id) { held_order = Some(id); pass.set_index_buffer(order.slice(..), if long { IndexFormat::Uint32 } else { IndexFormat::Uint16 }) }
                            pass.draw_indexed(range, 0, 0..stroke.copies)
                        },
                        None => pass.draw(range, 0..stroke.copies),
                    }
                }
            }
        }
    }

    fn make_sizes(&mut self, pen: &mut CommandEncoder, id: u32) {
        let Some(halver) = self.halver(id) else { return };
        let Some(Picture { texture, smaller, .. }) = self.pictures.get_mut(&id) else { return };
        if smaller.is_empty() {
            let sides = texture.depth_or_array_layers();
            *smaller = (0..sides).flat_map(|side| (1..texture.mip_level_count()).map(move |level| (side, level))).map(|(side, level)| (self.device.create_bind_group(&BindGroupDescriptor { label: None, layout: &self.looks[1], entries: &[
                BindGroupEntry { binding: 0, resource: BindingResource::TextureView(&one_size(texture, level - 1, side)) }, BindGroupEntry { binding: 1, resource: BindingResource::Sampler(&self.even) },
            ] }), one_size(texture, level, side))).collect();
        }
        for (bound, view) in smaller.iter() { sheet_pass(pen, &halver, bound, view, 0) }
    }
}

/// One size of one side of a picture; only such a one can be drawn into.
fn one_size(texture: &Texture, level: u32, side: u32) -> TextureView {
    texture.create_view(&TextureViewDescriptor { dimension: Some(TextureViewDimension::D2), base_mip_level: level, mip_level_count: Some(1), base_array_layer: side, array_layer_count: Some(1), ..Default::default() })
}
fn room(device: &Device, size: u64) -> Buffer { device.create_buffer(&BufferDescriptor { label: Some("uniforms"), size, usage: BufferUsages::UNIFORM | BufferUsages::COPY_DST, mapped_at_creation: false }) }

#[allow(clippy::too_many_arguments)]
fn whole(device: &Device, sheet: &ShaderModule, label: &str, layout: &PipelineLayout, fragment: &str, formats: &[TextureFormat], samples: u32, deep: bool) -> RenderPipeline {
    let targets: Vec<_> = formats.iter().map(|format| Some(ColorTargetState { format: *format, blend: None, write_mask: if deep { ColorWrites::empty() } else { ColorWrites::ALL } })).collect();
    device.create_render_pipeline(&RenderPipelineDescriptor {
        label: Some(label), layout: Some(layout), vertex: VertexState { module: sheet, entry_point: Some("sheet"), compilation_options: Default::default(), buffers: &[] },
        fragment: Some(FragmentState { module: sheet, entry_point: Some(fragment), compilation_options: Default::default(), targets: &targets }), primitive: Default::default(),
        depth_stencil: deep.then(|| DepthStencilState { format: DEPTH, depth_write_enabled: Some(true), depth_compare: Some(CompareFunction::Always), stencil: Default::default(), bias: Default::default() }),
        multisample: MultisampleState { count: samples, ..Default::default() }, multiview_mask: None, cache: None,
    })
}
fn sheet_pass(pen: &mut CommandEncoder, pipeline: &RenderPipeline, bound: &BindGroup, to: &TextureView, copy: u32) {
    let mut pass = pen.begin_render_pass(&RenderPassDescriptor {
        color_attachments: &[Some(RenderPassColorAttachment { view: to, depth_slice: None, resolve_target: None, ops: Operations { load: LoadOp::DontCare(unsafe { LoadOpDontCare::enabled() }), store: StoreOp::Store } })], ..Default::default()
    });
    pass.set_pipeline(pipeline);
    pass.set_bind_group(0, bound, &[]);
    pass.draw(0..3, copy..copy + 1);
}
