//! Turns `data/bodies.json`, which the website reads as well, into a table.
use std::{env, fmt::Write, fs, path::Path};

fn main() {
    let source = "../data/bodies.json";
    println!("cargo:rerun-if-changed={source}");
    let bodies: Vec<serde_json::Value> = serde_json::from_str(&fs::read_to_string(source).expect("data/bodies.json")).expect("valid JSON");
    let mut table = String::from("pub static BODIES: &[Body] = &[\n");
    for body in &bodies {
        let number = |key: &str, or: f64| body[key].as_f64().unwrap_or(or);
        let word = |key: &str| body[key].as_str().unwrap_or_default();
        let list = |key: &str| body[key].as_array().map(|all| all.iter().map(|v| format!("{:?}", v.as_f64().unwrap())).collect::<Vec<_>>().join(", "));
        writeln!(
            table,
            "Body {{ key: {:?}, planet: {:?}, radius_km: {:?}, tilt: {:?}, glow: 0x{}, halo: {:?}, grain: {:?}, tone: {:?}, day_hours: {:?}, front: {}, orbit: {}, rings: {} }},",
            word("key"), word("planet"), number("radiusKm", 1.0), number("tilt", 0.0), word("glow").trim_start_matches('#'), number("halo", 0.0), number("grain", 0.0),
            number("tone", 1.0), number("dayHours", 0.0), body["front"].as_f64().map_or("None".into(), |f| format!("Some({f:?})")),
            list("orbit").map_or("None".into(), |l| format!("Some([{l}])")), list("rings").map_or("None".into(), |l| format!("Some([{l}])")),
        ).unwrap();
    }
    table.push_str("];\n");
    let source = "../src/crafts.json";
    println!("cargo:rerun-if-changed={source}");
    let crafts: serde_json::Value = serde_json::from_str(&fs::read_to_string(source).expect("src/crafts.json")).expect("valid JSON");
    let low = |key: &str| crafts["low"]["iss"][key].as_f64().unwrap_or_else(|| panic!("no {key} for the station"));
    writeln!(
        table,
        "pub const STATION: Low = Low {{ km: {:?}, i: {:?}, node: {:?}, node_rate: {:?}, along: {:?}, rate: {:?}, epoch: {:?} }};",
        low("km"), low("i"), low("node"), low("nodeRate"), low("along"), low("rate"), low("epoch"),
    ).unwrap();
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("bodies.rs"), table).unwrap();
}
