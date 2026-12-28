//! Turns `data/bodies.json` and `data/worlds.json`, which the website reads as well, into tables.
use std::{env, fmt::Write, fs, path::Path};

fn main() {
    let source = "../data/bodies.json";
    println!("cargo:rerun-if-changed={source}");
    let mut bodies: Vec<serde_json::Value> = serde_json::from_str(&fs::read_to_string(source).expect("data/bodies.json")).expect("valid JSON");
    let source = "../data/worlds.json";
    println!("cargo:rerun-if-changed={source}");
    let worlds: serde_json::Value = serde_json::from_str(&fs::read_to_string(source).expect("data/worlds.json")).expect("valid JSON");
    bodies.extend(worlds_of(&worlds));
    let mut table = String::from("pub static BODIES: &[Body] = &[\n");
    for body in &bodies {
        let number = |key: &str, or: f64| body[key].as_f64().unwrap_or(or);
        let word = |key: &str| body[key].as_str().unwrap_or_default();
        let list = |key: &str| body[key].as_array().map(|all| all.iter().map(|v| format!("{:?}", v.as_f64().unwrap())).collect::<Vec<_>>().join(", "));
        writeln!(
            table,
            "Body {{ key: {:?}, planet: {:?}, radius_km: {:?}, tilt: {:?}, pole: {}, glow: 0x{}, halo: {:?}, grain: {:?}, tone: {:?}, day_hours: {:?}, front: {}, near: {}, flat: {:?}, orbit: {}, rings: {}, round: {}, light: {:?} }},",
            word("key"), word("planet"), body["reachKm"].as_f64().unwrap_or(number("radiusKm", 1.0)), number("tilt", 0.0), list("pole").map_or("None".into(), |l| format!("Some([{l}])")), word("glow").trim_start_matches('#'), number("halo", 0.0), number("grain", 0.0),
            number("tone", 1.0), number("dayHours", 0.0), body["front"].as_f64().map_or("None".into(), |f| format!("Some({f:?})")),
            body["near"].as_f64().map_or("None".into(), |f| format!("Some({f:?})")), number("flat", 0.0),
            list("orbit").map_or("None".into(), |l| format!("Some([{l}])")), list("rings").map_or("None".into(), |l| format!("Some([{l}])")),
            list("round").map_or("None".into(), |l| format!("Some([{l}])")), if word("key") == "sun" { 1.0 } else { number("light", 0.0) },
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

/// The other star and its planets, in the words of the first table.
fn worlds_of(worlds: &serde_json::Value) -> Vec<serde_json::Value> {
    const SUN_KM: f64 = 695_700.0;
    const EARTH_KM: f64 = 6_371.0;
    let number = |value: &serde_json::Value| value.as_f64().unwrap_or_else(|| panic!("{value} is not a number"));
    let star = &worlds["star"];
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("worlds.rs"), format!("/// J2000 degrees and parsecs.\nconst HOST: [f64; 3] = {:?};\n", [0, 1, 2].map(|n| number(&star["at"][n])))).unwrap();
    let host = serde_json::json!({ "key": star["key"], "radiusKm": number(&star["size"]) * SUN_KM, "glow": star["color"], "halo": 1.5, "light": star["light"] });
    let planets = worlds["planets"].as_array().expect("planets").iter().map(|world| serde_json::json!({
        "key": world["key"], "planet": star["key"], "radiusKm": number(&world["size"]) * EARTH_KM, "glow": world["glow"], "halo": world["halo"], "grain": world["grain"], "tone": world["tone"],
        "round": [world["days"], world["passed"], world["far"]],
    }));
    std::iter::once(host).chain(planets).collect()
}

