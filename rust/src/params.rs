use crate::color;
// Rust parity implementation of the Blood parameter module.

pub const PARAM_BASE: usize = 3344;
pub const PARAM_COUNT: usize = 21;

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn param_index(id: usize) -> usize {
    if id == 9 { return 2742 }
    PARAM_BASE + id
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn param_min(id: usize) -> f32 {
    if id == 0 { return 0.25 }
    if id == 1 { return 0.5 }
    if id == 2 { return 0.2 }
    if id == 3 { return 0.0 }
    if id == 4 { return 0.0 }
    if id == 5 { return 0.0 }
    if id == 6 { return 0.0 }
    if id == 7 { return 8.0 }
    if id == 8 { return 0.0 }
    if id == 9 { return 0.0 }
    if id == 10 { return 0.0 }
    if id == 11 { return 0.0 }
    if id == 12 { return 3.0 }
    if id == 13 { return 0.0 }
    if id == 14 { return 0.0 }
    if id == 15 { return 0.0 }
    if id == 16 { return 0.0 }
    if id == 17 { return 0.5 }
    if id == 18 { return 0.0 }
    if id == 19 { return 0.1 }
    if id == 20 { return -1.0 }
    return 0.0
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn param_max(id: usize) -> f32 {
    if id == 0 { return 3.0 }
    if id == 1 { return 2.0 }
    if id == 2 { return 2.0 }
    if id == 3 { return 5.0 }
    if id == 4 { return 3.0 }
    if id == 5 { return 96.0 }
    if id == 6 { return 8.0 }
    if id == 7 { return 128.0 }
    if id == 8 { return 1.0 }
    if id == 9 { return 2.0 }
    if id == 10 { return 2.0 }
    if id == 11 { return 5.0 }
    if id == 12 { return 12.0 }
    if id == 13 { return 16777215.0 }
    if id == 14 { return 16777215.0 }
    if id == 15 { return 16777215.0 }
    if id == 16 { return 20000.0 }
    if id == 17 { return 3.0 }
    if id == 18 { return 1.0 }
    if id == 19 { return 3.0 }
    if id == 20 { return 3.0 }
    return 0.0
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn param_default(id: usize) -> f32 {
    if id == 0 { return 1.0 }
    if id == 1 { return 1.0 }
    if id == 2 { return 1.0 }
    if id == 3 { return 0.0 }
    if id == 4 { return 1.0 }
    if id == 5 { return 96.0 }
    if id == 6 { return 4.0 }
    if id == 7 { return 64.0 }
    if id == 8 { return 1.0 }
    if id == 9 { return 0.0 }
    if id == 10 { return 0.0 }
    if id == 11 { return 0.0 }
    if id == 12 { return 5.0 }
    if id == 13 { return 16711740.0 }
    if id == 14 { return 62975.0 }
    if id == 15 { return 16716980.0 }
    if id == 16 { return 1200.0 }
    if id == 17 { return 1.0 }
    if id == 18 { return 0.6 }
    if id == 19 { return 1.0 }
    if id == 20 { return 1.0 }
    return 0.0
}

/// Validate a parameter. NaN falls back to its default; infinities and out-of-range values clamp.
#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn sanitize(id: usize, value: f32) -> f32 {
    if id >= PARAM_COUNT { return 0.0 }
    if (value).is_nan() { return param_default(id) }
    let mut lo = param_min(id);
    let mut hi = param_max(id);
    let mut bounded = (value).clamp(lo, hi);
    if id == 3 || id == 5 || id == 6 || id == 7 || id == 8 || id == 9 || id == 10 || id == 11 || id == 12 || id == 13 || id == 14 || id == 15 || id == 16 { return (bounded).round() }
    return bounded
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn reset(state: &mut [f32]) {
    if state.len() < 3392 { return }
    for id in 0..PARAM_COUNT {
        state[param_index(id)] = param_default(id);
    }
}

/// Set one parameter and return its stored, clamped value. Unknown IDs return NaN.
#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn set(state: &mut [f32], id: u32, value: f32) -> f32 {
    let mut key = (id as usize);
    if state.len() < 3392 || key >= PARAM_COUNT { return f32::NAN }
    let mut clean = sanitize(key, value);
    state[param_index(key)] = clean;
    return clean
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn get(state: &[f32], id: u32) -> f32 {
    let mut key = (id as usize);
    if state.len() < 3392 || key >= PARAM_COUNT { return f32::NAN }
    return state[param_index(key)]
}

/// Apply a complete parameter buffer atomically; each value is validated.
#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn apply(state: &mut [f32], values: &[f32]) -> u32 {
    if state.len() < 3392 || values.len() != PARAM_COUNT { return 0 }
    for id in 0..PARAM_COUNT {
        state[param_index(id)] = sanitize(id, values[id]);
    }
    return 1
}

#[derive(Clone, Copy)]
pub struct Style {
    pub custom: bool,
    pub glow: f32,
    pub ar: f32,
    pub ag: f32,
    pub ab: f32,
    pub br: f32,
    pub bg: f32,
    pub bb: f32,
    pub cr: f32,
    pub cg: f32,
    pub cb: f32,
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn channel(value: f32, divisor: f32) -> f32 {
    return ((value / divisor).floor() / 256.0).fract() * 256.0
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn make_style(custom: bool, glow: f32, a: f32, b: f32, c: f32) -> Style {
    return Style {
        custom: custom,
        glow: glow,
        ar: channel(a, 65536.0),
        ag: channel(a, 256.0),
        ab: channel(a, 1.0),
        br: channel(b, 65536.0),
        bg: channel(b, 256.0),
        bb: channel(b, 1.0),
        cr: channel(c, 65536.0),
        cg: channel(c, 256.0),
        cb: channel(c, 1.0),
    }
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn style(state: &[f32]) -> Style {
    let mut p = (state[PARAM_BASE + 3] as usize);
    let mut glow = state[PARAM_BASE + 2];
    if p == 1 { return make_style(true, glow, 10944256.0, 16711910.0, 65510.0) }
    if p == 2 { return make_style(true, glow, 10289407.0, 16770560.0, 16711850.0) }
    if p == 3 { return make_style(true, glow, 16732160.0, 26367.0, 16711884.0) }
    if p == 4 { return make_style(true, glow, 65382.0, 2647295.0, 62975.0) }
    if p == 5 { return make_style(true, glow, state[PARAM_BASE + 13], state[PARAM_BASE + 14], state[PARAM_BASE + 15]) }
    return make_style(false, glow, 16711740.0, 62975.0, 16716980.0)
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn palette(s: Style, t: f32, intensity: f32) -> color::Rgba {
    if !s.custom && s.glow == 1.0 {
        return color::neon_palette(t, intensity);
    }
    let mut u = (t).clamp(0.0, 1.0);
    let mut g = s.glow;
    if !s.custom {
        let mut base = color::neon_palette(u, intensity);
        return color::Rgba {
            r: color::clamp_u8((base.r as f32) * g),
            g: color::clamp_u8((base.g as f32) * g),
            b: color::clamp_u8((base.b as f32) * g),
            a: 255,
        }
    }
    let mut r: f32 = 0.0;
    let mut gr: f32 = 0.0;
    let mut b: f32 = 0.0;
    if u < 0.5 {
        let mut v = u * 2.0;
        r = ((s.ar) + ((s.cr) - (s.ar)) * (v));
        gr = ((s.ag) + ((s.cg) - (s.ag)) * (v));
        b = ((s.ab) + ((s.cb) - (s.ab)) * (v));
    } else {
        let mut v = (u - 0.5) * 2.0;
        r = ((s.cr) + ((s.br) - (s.cr)) * (v));
        gr = ((s.cg) + ((s.bg) - (s.cg)) * (v));
        b = ((s.cb) + ((s.bb) - (s.cb)) * (v));
    }
    let mut k = (intensity).clamp(0.0, 2.0);
    let mut m = (k).min(1.0);
    let mut hot = (k - 1.0).max(0.0) * 100.0;
    return color::Rgba {
        r: color::clamp_u8((r * m + hot) * g),
        g: color::clamp_u8((gr * m + hot) * g),
        b: color::clamp_u8((b * m + hot) * g),
        a: 255,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parameter_setters_clamp_every_control() {
        let mut state = vec![0.0f32; 3392];
        reset(&mut state);
        for id in 0..PARAM_COUNT {
            let k = id as u32;
            assert_eq!(get(&state, k), param_default(id));
            assert_eq!(set(&mut state, k, -100.0), param_min(id));
            assert_eq!(set(&mut state, k, 20000000.0), param_max(id));
            assert_eq!(set(&mut state, k, f32::NAN), param_default(id));
            assert_eq!(set(&mut state, k, f32::INFINITY), param_max(id));
            assert_eq!(set(&mut state, k, f32::NEG_INFINITY), param_min(id));
        }
    }

    #[test]
    fn parameter_buffer_rejects_wrong_sizes_and_rounds_discrete_controls() {
        let mut state = vec![0.0f32; 3392];
        reset(&mut state);
        let mut values: Vec<f32> = (0..PARAM_COUNT).map(param_default).collect();
        values[6] = 2.6;
        values[0] = 99.0;
        assert_eq!(apply(&mut state, &values), 1);
        assert_eq!(get(&state, 6), 3.0);
        assert_eq!(get(&state, 0), 3.0);
        assert_eq!(apply(&mut state, &values[0..2]), 0);
        assert_eq!(get(&state, 0), 3.0);
        assert!(set(&mut state, 999, 1.0).is_nan());
        assert!(set(&mut state[0..10], 0, 1.0).is_nan());
        reset(&mut state);
        assert_eq!(get(&state, 0), 1.0);
    }

    #[test]
    fn preset_palettes_produce_distinct_saturated_colors() {
        let mut state = vec![0.0f32; 3392];
        reset(&mut state);
        let original = palette(style(&state), 0.0, 1.0);
        assert_eq!(original.r, 255);
        set(&mut state, 3, 1.0);
        let lime = palette(style(&state), 0.0, 1.0);
        assert_eq!((lime.r, lime.g, lime.b), (166, 255, 0));
        let magenta = palette(style(&state), 1.0, 1.0);
        assert_eq!((magenta.r, magenta.g, magenta.b), (255, 0, 230));
    }
}
