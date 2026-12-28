//! The graphics card for the website. `drawing` is the part that every visitor gets; `translator` turns shaders that were not translated
//! when the page was built.
#[cfg(feature = "drawing")]
mod drawing;
#[cfg(feature = "drawing")]
mod kinds;
#[cfg(feature = "translator")]
mod translate;
