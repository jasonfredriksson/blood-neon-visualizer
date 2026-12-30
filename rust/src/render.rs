use core::f32::consts::{FRAC_PI_2, TAU};
use crate::{beat, color, fft, params};

pub const OFF_MAGS: usize = 2048;
pub const OFF_BANDS: usize = 2560;
pub const OFF_PREV_BANDS: usize = 2624;
pub const OFF_HISTORY: usize = 2688;
pub const OFF_HIST_IDX: usize = 2731;
pub const OFF_COOLDOWN: usize = 2732;
pub const OFF_FLASH: usize = 2733;
pub const OFF_PULSE: usize = 2734;
pub const OFF_BEAT_COUNT: usize = 2735;
pub const OFF_SUB_BASS: usize = 2736;
pub const OFF_BASS: usize = 2737;
pub const OFF_MIDS: usize = 2738;
pub const OFF_HIGHS: usize = 2739;
pub const OFF_FLUX: usize = 2740;
pub const OFF_RNG: usize = 2741;
pub const OFF_TITLE_MODE: usize = 2742;
pub const OFF_RINGS: usize = 2744;
pub const RING_COUNT: usize = 6;
pub const OFF_PARTICLES: usize = 2768;
pub const PARTICLE_COUNT: usize = 96;
pub const STATE_LEN: usize = 123392;
pub const PB: usize = 3344;
pub const OFF_CLOCK: usize = 3376;
pub const OFF_CLOCK_MODE: usize = 3377;

fn next_rand(state: &mut [f32]) -> f32 {
    let x = state[OFF_RNG];
    let next = ((x * 12.9898 + 78.233).sin() * 43758.5453).fract();
    let pos = if next < 0.0 { next + 1.0 } else { next };
    state[OFF_RNG] = x + 1.0;
    pos
}

pub fn init(state: &mut [f32]) {
    for v in state.iter_mut() {
        *v = 0.0;
    }
    if state.len() >= STATE_LEN {
        params::reset(state);
        state[OFF_RNG] = 1.0;
        for p in 0..PARTICLE_COUNT {
            let base = OFF_PARTICLES + p * 6;
            let angle = (p as f32 / PARTICLE_COUNT as f32) * TAU;
            let (sa, ca) = angle.sin_cos();
            let rad = 0.12 + 0.55 * next_rand(state);
            state[base] = ca * rad;
            state[base + 1] = sa * rad;
            state[base + 2] = ca * (0.10 + 0.25 * next_rand(state));
            state[base + 3] = sa * (0.10 + 0.25 * next_rand(state));
            state[base + 4] = 0.3 + 0.7 * next_rand(state);
            state[base + 5] = next_rand(state);
        }
    }
}

pub fn step_audio(samples: &[f32], state: &mut [f32], dt_s: f32) -> u32 {
    if state.len() < STATE_LEN {
        return 0;
    }
    let dt = dt_s.clamp(0.001, 0.1);

    let mut re = [0.0f32; 1024];
    let mut im = [0.0f32; 1024];
    let mut mags = [0.0f32; 512];
    fft::compute_fft_1024(samples, &mut re, &mut im, &mut mags);
    state[OFF_MAGS..OFF_BANDS].copy_from_slice(&mags);

    let sensitivity = state[PB];
    if sensitivity != 1.0 {
        for k in 0..28 {
            mags[k] *= sensitivity;
            state[OFF_MAGS + k] = mags[k];
        }
    }

    fft::map_log_bands(&mags, &mut state[OFF_BANDS..OFF_PREV_BANDS], 0.74);

    let mut bands_copy = [0.0f32; 64];
    let mut prev_copy = [0.0f32; 64];
    let mut hist_copy = [0.0f32; 43];
    bands_copy.copy_from_slice(&state[OFF_BANDS..OFF_PREV_BANDS]);
    prev_copy.copy_from_slice(&state[OFF_PREV_BANDS..OFF_HISTORY]);
    hist_copy.copy_from_slice(&state[OFF_HISTORY..OFF_HIST_IDX]);

    let hist_idx = state[OFF_HIST_IDX] as usize;
    let (metrics, next_idx, next_cd) = beat::update_beat_threshold(
        &bands_copy,
        &mut prev_copy,
        &mut hist_copy,
        hist_idx,
        state[OFF_FLASH],
        state[OFF_PULSE],
        state[OFF_COOLDOWN],
        dt,
        state[PB + 1],
    );
    state[OFF_PREV_BANDS..OFF_HISTORY].copy_from_slice(&prev_copy);
    state[OFF_HISTORY..OFF_HIST_IDX].copy_from_slice(&hist_copy);

    state[OFF_HIST_IDX] = next_idx as f32;
    state[OFF_COOLDOWN] = next_cd;
    state[OFF_FLASH] = metrics.flash;
    state[OFF_PULSE] = metrics.pulse;
    state[OFF_SUB_BASS] = metrics.sub_bass;
    state[OFF_BASS] = metrics.bass;
    state[OFF_MIDS] = metrics.mids;
    state[OFF_HIGHS] = metrics.highs;
    state[OFF_FLUX] = metrics.flux;

    if metrics.beat_triggered {
        let count = (state[OFF_BEAT_COUNT] as usize) + 1;
        state[OFF_BEAT_COUNT] = count as f32;
        let base = OFF_RINGS + (count % RING_COUNT) * 4;
        state[base] = 0.14;
        state[base + 1] = 1.0;
        state[base + 2] = if count % 2 == 0 { 0.05 } else { 0.92 };
        state[base + 3] = 0.85 + metrics.bass * 0.45;

        let burst_start = (count * 16) % PARTICLE_COUNT;
        for k in 0..16 {
            let p = (burst_start + k) % PARTICLE_COUNT;
            let pb = OFF_PARTICLES + p * 6;
            let angle = next_rand(state) * TAU;
            let (sa, ca) = angle.sin_cos();
            let speed = 0.42 + next_rand(state) * 0.95 + metrics.bass * 0.4;
            state[pb] = ca * 0.12;
            state[pb + 1] = sa * 0.12;
            state[pb + 2] = ca * speed;
            state[pb + 3] = sa * speed;
            state[pb + 4] = 1.0;
            state[pb + 5] = match k % 3 {
                0 => 0.95,
                1 => 0.05,
                _ => 0.48,
            };
        }
    }

    let motion_dt = dt * state[PB + 4];
    for r in 0..RING_COUNT {
        let base = OFF_RINGS + r * 4;
        let life = state[base + 1];
        if life > 0.0 {
            state[base] += motion_dt * (0.95 + metrics.pulse * 0.45);
            state[base + 1] = (life - motion_dt * 1.15).max(0.0);
        }
    }

    let drag = (-motion_dt * 1.25).exp();
    for p in 0..PARTICLE_COUNT {
        let pb = OFF_PARTICLES + p * 6;
        let vx = state[pb + 2] * drag;
        let vy = state[pb + 3] * drag;
        let nx = state[pb] + vx * motion_dt * (1.0 + metrics.pulse * 0.6);
        let ny = state[pb + 1] + vy * motion_dt * (1.0 + metrics.pulse * 0.6);
        let nlife = state[pb + 4] - motion_dt * 0.42;
        if nlife <= 0.0 || !(-1.35..=1.35).contains(&nx) || !(-1.35..=1.35).contains(&ny) {
            let angle = next_rand(state) * TAU;
            let (sa, ca) = angle.sin_cos();
            let speed = 0.18 + next_rand(state) * 0.45;
            state[pb] = ca * 0.14;
            state[pb + 1] = sa * 0.14;
            state[pb + 2] = ca * speed;
            state[pb + 3] = sa * speed;
            state[pb + 4] = 0.65 + 0.35 * next_rand(state);
            state[pb + 5] = next_rand(state);
        } else {
            state[pb] = nx;
            state[pb + 1] = ny;
            state[pb + 2] = vx;
            state[pb + 3] = vy;
            state[pb + 4] = nlife;
        }
    }

    if metrics.beat_triggered { 1 } else { 0 }
}

#[allow(clippy::too_many_arguments)]
fn draw_glow_dot(
    pixels: &mut [u8],
    w: i32,
    h: i32,
    cx: i32,
    cy: i32,
    rad: i32,
    r: f32,
    g: f32,
    b: f32,
) {
    let x0 = (cx - rad).max(0);
    let x1 = (cx + rad).min(w - 1);
    let y0 = (cy - rad).max(0);
    let y1 = (cy + rad).min(h - 1);
    let inv_r2 = 1.0 / ((rad * rad + 1) as f32);

    for y in y0..=y1 {
        let dy = (y - cy) as f32;
        let dy2 = dy * dy;
        let row_off = (y * w) as usize;
        for x in x0..=x1 {
            let dx = (x - cx) as f32;
            let falloff = 1.0 - (dx * dx + dy2) * inv_r2;
            if falloff > 0.0 {
                let k = falloff * falloff;
                let off = (row_off + x as usize) * 4;
                color::add_pixel(pixels, off, r * k, g * k, b * k);
            }
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn draw_neon_ring(
    pixels: &mut [u8],
    w: i32,
    h: i32,
    cx: f32,
    cy: f32,
    radius: f32,
    rot: f32,
    segments: usize,
    duty: f32,
    hue_t: f32,
    intensity: f32,
    dot_rad: i32,
    style: crate::params::Style,
) {
    let col = params::palette(style, hue_t, intensity);
    let (r, g, b) = (col.r as f32, col.g as f32, col.b as f32);
    let steps = (radius * 2.4).clamp(180.0, 520.0) as usize;
    for i in 0..steps {
        let u = (i as f32) / (steps as f32);
        let seg_phase = (u * (segments as f32)).fract();
        if seg_phase <= duty {
            let (sa, ca) = (rot + u * TAU).sin_cos();
            let px = (cx + ca * radius) as i32;
            let py = (cy + sa * radius) as i32;
            draw_glow_dot(pixels, w, h, px, py, dot_rad, r, g, b);
        }
    }
}

fn glyph_row(ch: u8, row: usize) -> u8 {
    match ch {
        b'A' => match row { 0 => 14, 3 => 31, _ => 17 },
        b'B' => match row { 0 | 3 | 6 => 30, _ => 17 },
        b'D' => match row { 0 | 6 => 30, _ => 17 },
        b'E' => match row { 0 | 6 => 31, 3 => 30, _ => 16 },
        b'G' => match row { 0 | 6 => 14, 1 | 2 => 16, 3 => 19, 4 | 5 => 17, _ => 0 },
        b'I' => match row { 0 | 6 => 14, _ => 4 },
        b'J' => match row { 0 => 31, 5 => 18, 6 => 12, _ => 2 },
        b'L' => match row { 6 => 31, _ => 16 },
        b'M' => match row { 0 => 17, 1 => 27, 2 => 21, _ => 17 },
        b'N' => match row { 1 => 25, 2 => 21, 3 => 19, _ => 17 },
        b'O' => match row { 0 | 6 => 14, _ => 17 },
        b'R' => match row { 0 | 3 => 30, 4 => 20, 5 => 18, _ => 17 },
        b'S' => match row { 0 | 3 | 6 => 14, 1 | 2 => 16, _ => 1 },
        b'T' => match row { 0 => 31, _ => 4 },
        b'U' => match row { 6 => 14, _ => 17 },
        b'W' => match row { 4 => 21, 5 => 27, _ => 17 },
        _ => 0,
    }
}

#[allow(clippy::too_many_arguments)]
fn draw_neon_text(
    pixels: &mut [u8],
    w: i32,
    h: i32,
    text: &str,
    cy: i32,
    scale: i32,
    hue_t: f32,
    intensity: f32,
    style: crate::params::Style,
) {
    let bytes = text.as_bytes();
    let char_w = 6 * scale;
    let total_w = (bytes.len() as i32) * char_w - scale;
    let start_x = (w - total_w) / 2;
    let start_y = cy - (7 * scale) / 2;
    let col = params::palette(style, hue_t, intensity);
    let (r, g, b) = (col.r as f32, col.g as f32, col.b as f32);

    for (idx, &ch) in bytes.iter().enumerate() {
        if ch != b' ' {
            let gx = start_x + (idx as i32) * char_w;
            for row in 0..7 {
                let mask = glyph_row(ch, row);
                for bit in 0..5 {
                    if ((mask >> (4 - bit)) & 1) == 1 {
                        let px = gx + (bit as i32) * scale + scale / 2;
                        let py = start_y + (row as i32) * scale + scale / 2;
                        draw_glow_dot(pixels, w, h, px, py, scale + 2, r * 0.45, g * 0.45, b * 0.45);
                        draw_glow_dot(pixels, w, h, px, py, (scale / 2).max(1), 255.0, 255.0, 255.0);
                    }
                }
            }
        }
    }
}

pub fn render_rgba(
    samples: &[f32],
    pixels: &mut [u8],
    state: &mut [f32],
    w_u32: u32,
    h_u32: u32,
    time_s: f32,
    dt_s: f32,
) -> u32 {
    let w = w_u32 as i32;
    let h = h_u32 as i32;
    let needed = (w_u32 as usize) * (h_u32 as usize) * 4;
    if pixels.len() < needed || state.len() < STATE_LEN || w <= 0 || h <= 0 {
        return 0;
    }

    let beat_flag = step_audio(samples, state, dt_s);
    let style = params::style(state);
    let motion = state[PB + 4];
    if state[OFF_CLOCK_MODE] == 0.0 {
        state[OFF_CLOCK] = time_s;
        if motion != 1.0 { state[OFF_CLOCK_MODE] = 1.0; }
    } else {
        state[OFF_CLOCK] += dt_s.clamp(0.001, 0.1) * motion;
    }
    let time_s = state[OFF_CLOCK];
    let grid_on = state[PB + 8] > 0.5;

    let flash = state[OFF_FLASH];
    let pulse = state[OFF_PULSE];
    let bass = state[OFF_BASS];
    let mids = state[OFF_MIDS];
    let highs = state[OFF_HIGHS];

    let wf = w as f32;
    let hf = h as f32;
    let cx = wf * 0.5;
    let cy = hf * 0.44;
    let min_dim = wf.min(hf);
    let horizon_y = (hf * 0.72) as i32;
    let grid_scroll = (time_s * (1.2 + pulse * 0.6)).fract();

    let scene = state[PB + 10] as i32;
    if scene == 1 {
        crate::scenes::background(pixels, w, h, state, time_s, style);
        crate::scenes::particles(pixels, w, h, state, dt_s, beat_flag, style);
    } else {
        for y in 0..h {
            let yf = y as f32;
            let v = yf / hf;
            let dy = (yf - cy) / min_dim;
            let dy2 = dy * dy;

            let (base_r, base_g, base_b) = if y < horizon_y {
                let hv = yf / (horizon_y as f32);
                let glow = hv * hv * hv;
                (
                    4.0 + glow * (36.0 + flash * 45.0),
                    2.0 + glow * (8.0 + highs * 18.0),
                    14.0 + glow * (48.0 + mids * 32.0),
                )
            } else {
                let fv = (yf - horizon_y as f32) / (hf - horizon_y as f32).max(1.0);
                (
                    14.0 * (1.0 - fv * 0.75) + flash * 18.0,
                    3.0 + fv * 8.0,
                    28.0 * (1.0 - fv * 0.55),
                )
            };

            let mut h_line = 0.0f32;
            let mut depth_z = 1.0f32;
            if y >= horizon_y {
                let py = (yf - horizon_y as f32 + 1.0) / (hf - horizon_y as f32).max(1.0);
                depth_z = 1.0 / (py + 0.045);
                let gz = (depth_z * 0.85 - grid_scroll).rem_euclid(1.0);
                let dist_h = gz.min(1.0 - gz);
                if dist_h < 0.055 {
                    h_line = (1.0 - dist_h / 0.055) * (py * 2.2).clamp(0.0, 1.0);
                }
            }

            let row_off = (y * w) as usize;
            for x in 0..w {
                let xf = x as f32;
                let dx = (xf - cx) / min_dim;
                let d2 = dx * dx + dy2;

                let nebula = (0.045 + pulse * 0.055 + flash * 0.04) / (d2 + 0.055);
                let side = (0.5 + dx * 0.9).clamp(0.0, 1.0);
                let mut r = base_r + nebula * (1.0 - side * 0.75) * 140.0;
                let mut g = base_g + nebula * side * 120.0;
                let mut b = base_b + nebula * (70.0 + side * 110.0);
                if style.custom {
                    r = base_r * 0.5 + nebula * ((1.0 - side) * style.ar + side * style.br) * 0.55;
                    g = base_g + nebula * ((1.0 - side) * style.ag + side * style.bg) * 0.55;
                    b = base_b * 0.5 + nebula * ((1.0 - side) * style.ab + side * style.bb) * 0.55;
                }
                if style.glow != 1.0 {
                    r *= 0.45 + 0.55 * style.glow;
                    g *= 0.45 + 0.55 * style.glow;
                    b *= 0.45 + 0.55 * style.glow;
                }

                if grid_on && y >= horizon_y {
                    let gx_world = (xf - cx) / (wf * 0.12) * (depth_z * 0.14);
                    let gx = gx_world.rem_euclid(1.0);
                    let dist_v = gx.min(1.0 - gx);
                    let v_line = if dist_v < 0.045 { (1.0 - dist_v / 0.045) * 0.85 } else { 0.0 };
                    let grid_k = h_line.max(v_line) * (0.55 + pulse * 0.45 + flash * 0.35);
                    if grid_k > 0.01 {
                        if style.custom {
                            let mix = (side * 0.7 + (1.0 - flash) * 0.3).clamp(0.0, 1.0);
                            r += grid_k * (style.ar + (style.br - style.ar) * mix) * style.glow;
                            g += grid_k * (style.ag + (style.bg - style.ag) * mix) * style.glow;
                            b += grid_k * (style.ab + (style.bb - style.ab) * mix) * style.glow;
                        } else {
                            r += grid_k * (65.0 + flash * 165.0);
                            g += grid_k * (205.0 - flash * 60.0);
                            b += grid_k * 255.0;
                        }
                    }
                }

                if flash > 0.02 {
                    let edge_x = (0.14 - xf / wf).max(xf / wf - 0.86).max(0.0) / 0.14;
                    let edge_y = (0.12 - v).max(v - 0.88).max(0.0) / 0.12;
                    let edge = edge_x.max(edge_y) * flash;
                    if edge > 0.01 {
                        r += edge * (1.0 - side * 0.6) * 185.0;
                        g += edge * side * 165.0;
                        b += edge * (90.0 + side * 140.0);
                    }
                }

                let off = (row_off + x as usize) * 4;
                pixels[off] = color::clamp_u8(r);
                pixels[off + 1] = color::clamp_u8(g);
                pixels[off + 2] = color::clamp_u8(b);
                pixels[off + 3] = 255;
            }
        }

        let hz_col = params::palette(style, 0.88 - flash * 0.5, 1.1 + flash * 0.6);
        for hy in (horizon_y - 2).max(0)..=(if grid_on { (horizon_y + 2).min(h - 1) } else { -1 }) {
            let k = 1.0 - (hy - horizon_y).abs() as f32 * 0.35;
            let roff = (hy * w) as usize;
            for x in 0..(w as usize) {
                color::add_pixel(pixels, (roff + x) * 4, hz_col.r as f32 * k, hz_col.g as f32 * k, hz_col.b as f32 * k);
            }
        }

        let bar_area_w = wf * 0.86;
        let bar_left = (wf - bar_area_w) * 0.5;
        let bar_count = state[PB + 7] as usize;
        let bar_step = bar_area_w / bar_count as f32;
        let bar_w = (bar_step * 0.68).max(2.0) as i32;
        let max_bar_h = hf * 0.27;
        for b in 0..bar_count {
            let band_t = b as f32 / (bar_count - 1) as f32;
            let band_pos = band_t * 63.0;
            let band_i = band_pos.floor() as usize;
            let band_j = (band_i + 1).min(63);
            let energy = if bar_count == 64 { state[OFF_BANDS + b] } else { state[OFF_BANDS + band_i] + (state[OFF_BANDS + band_j] - state[OFF_BANDS + band_i]) * (band_pos - band_i as f32) };
            let bh = (energy * max_bar_h * (0.85 + pulse * 0.28)) as i32;
            let bx0 = (bar_left + (b as f32) * bar_step) as i32;
            let bx1 = (bx0 + bar_w).min(w - 1);
            let col = params::palette(style, band_t, 0.95 + energy * 0.65);
            let (cr, cg, cb) = (col.r as f32, col.g as f32, col.b as f32);

            let top_y = (horizon_y - bh).max(0);
            for by in top_y..horizon_y {
                let frac = 1.0 - (by - top_y) as f32 / (bh as f32).max(1.0);
                let tip = if by < top_y + 3 { 1.45 } else { 0.45 + frac * 0.75 };
                let roff = (by * w) as usize;
                for bx in bx0..=bx1 {
                    color::add_pixel(pixels, (roff + bx as usize) * 4, cr * tip, cg * tip, cb * tip);
                }
            }

            let refl_h = bh / 2;
            let bot_y = (horizon_y + refl_h).min(h - 1);
            for ry in (horizon_y + 1)..=bot_y {
                let fade = (1.0 - (ry - horizon_y) as f32 / (refl_h as f32).max(1.0)) * 0.42;
                let roff = (ry * w) as usize;
                for bx in bx0..=bx1 {
                    color::add_pixel(pixels, (roff + bx as usize) * 4, cr * fade, cg * fade, cb * fade);
                }
            }
        }

        let base_r = min_dim * (0.145 + pulse * 0.045);
        let ring_count = state[PB + 6] as usize;
        if state[PB + 11] as i32 == 0 {
            if ring_count == 4 {
                draw_neon_ring(pixels, w, h, cx, cy, base_r * 0.68, time_s * 1.4, 12, 0.72, 0.02, 1.35 + flash * 0.5, 3, style);
                draw_neon_ring(pixels, w, h, cx, cy, base_r * 1.00, -time_s * 0.85, 24, 0.65, 0.96, 1.40 + mids * 0.4, 4, style);
                draw_neon_ring(pixels, w, h, cx, cy, base_r * 1.34, time_s * 0.55, 8, 0.55, 0.45, 1.15 + highs * 0.5, 3, style);
                draw_neon_ring(pixels, w, h, cx, cy, base_r * 1.66, -time_s * 0.35, 32, 0.40, 0.90, 0.95 + bass * 0.6, 2, style);
            } else {
                for ring in 0..ring_count {
                    let f = ring as f32 / ring_count as f32;
                    let direction: f32 = if ring % 2 == 0 { 1.0 } else { -1.0 };
                    draw_neon_ring(pixels, w, h, cx, cy, base_r * (0.68 + f * 1.55), time_s * direction * (0.4 + f * 0.8), 12 + ring * 4, 0.76, f, 1.3 + flash * 0.4, 3, style);
                }
            }
        } else {
            crate::scenes::draw_shapes(pixels, w, h, state, time_s, style);
        }

        if state[PB + 11] as i32 == 0 {
            for b in 0..64 {
                let energy = state[OFF_BANDS + b];
                let ang = (b as f32 / 64.0) * TAU - FRAC_PI_2 + time_s * 0.22;
                let (sa, ca) = ang.sin_cos();
                let r0 = base_r * 1.06;
                let spike_len = min_dim * (0.03 + energy * 0.16 * (1.0 + pulse * 0.35));
                let col = params::palette(style, (b as f32) / 63.0, 1.1 + energy * 0.65);
                for s in 0..18 {
                    let frac = (s as f32) / 17.0;
                    let rr = r0 + spike_len * frac;
                    let glow = 0.55 + frac * 0.7;
                    draw_glow_dot(
                        pixels,
                        w,
                        h,
                        (cx + ca * rr) as i32,
                        (cy + sa * rr) as i32,
                        3,
                        col.r as f32 * glow,
                        col.g as f32 * glow,
                        col.b as f32 * glow,
                    );
                }
            }
        }

        let slen = samples.len();
        if slen >= 256 {
            let wave_steps = 384usize;
            let wave_amp = min_dim * (0.11 + pulse * 0.05);
            for i in 0..wave_steps {
                let u = (i as f32) / ((wave_steps - 1) as f32);
                let si = (i * (slen / wave_steps).max(1)) % slen;
                let sample = samples[si].clamp(-1.0, 1.0);
                let px = (wf * (0.08 + u * 0.84)) as i32;
                let py = (cy + sample * wave_amp) as i32;
                let col = params::palette(style, 1.0 - u * 0.85, 1.25 + flash * 0.45);
                draw_glow_dot(pixels, w, h, px, py, 3, col.r as f32 * 0.75, col.g as f32 * 0.75, col.b as f32 * 0.75);
                draw_glow_dot(pixels, w, h, px, py, 1, 255.0, 255.0, 255.0);
            }
        }

        for r in 0..RING_COUNT {
            let base = OFF_RINGS + r * 4;
            let life = state[base + 1];
            if life > 0.01 {
                let rad = state[base] * min_dim * 0.95;
                draw_neon_ring(pixels, w, h, cx, cy, rad, 0.0, 1, 1.0, state[base + 2], state[base + 3] * life * 1.45, 4, style);
            }
        }

        for p in 0..(state[PB + 5] as usize) {
            let pb = OFF_PARTICLES + p * 6;
            let life = state[pb + 4];
            if life > 0.02 {
                let px = (cx + state[pb] * min_dim * 0.72) as i32;
                let py = (cy + state[pb + 1] * min_dim * 0.72) as i32;
                let col = params::palette(style, state[pb + 5], 1.15 + flash * 0.5);
                let k = life * (0.75 + pulse * 0.4);
                draw_glow_dot(pixels, w, h, px, py, 5, col.r as f32 * k, col.g as f32 * k, col.b as f32 * k);
                draw_glow_dot(pixels, w, h, px, py, 2, 255.0 * k, 255.0 * k, 255.0 * k);
            }
        }

        if scene == 2 {
            crate::scenes::particles(pixels, w, h, state, dt_s, beat_flag, style);
        }
    }
    let title_mode = state[OFF_TITLE_MODE] as i32;
    if title_mode == 1 {
        let sc = (min_dim / 140.0).max(2.0) as i32;
        draw_neon_text(pixels, w, h, "JASON AUTOMATES", (hf * 0.14) as i32, sc, 0.95, 1.4 + flash * 0.4, style);
        draw_neon_text(pixels, w, h, "BUILT IN RUST", (hf * 0.88) as i32, sc, 0.04, 1.4 + flash * 0.4, style);
    } else if title_mode == 2 {
        let sc = (min_dim / 140.0).max(2.0) as i32;
        draw_neon_text(pixels, w, h, "LAST TANGO", (hf * 0.14) as i32, sc, 0.04, 1.4 + flash * 0.4, style);
        draw_neon_text(pixels, w, h, "RUST WASM", (hf * 0.88) as i32, sc, 0.95, 1.4 + flash * 0.4, style);
    }

    beat_flag
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn render_rgba_writes_non_black_neon_pixels() {
        let mut samples = vec![0.0f32; 1024];
        for (i, s) in samples.iter_mut().enumerate() {
            *s = (TAU * 4.0 * (i as f32) / 1024.0).sin() * 0.9;
        }
        let mut state = vec![0.0f32; STATE_LEN];
        init(&mut state);

        let (w, h) = (160u32, 90u32);
        let mut pixels = vec![0u8; (w * h * 4) as usize];
        let _ = render_rgba(&samples, &mut pixels, &mut state, w, h, 1.25, 0.016);

        let mut bright = 0usize;
        for px in pixels.chunks_exact(4) {
            assert_eq!(px[3], 255);
            if px[0] > 180 || px[1] > 180 || px[2] > 200 {
                bright += 1;
            }
        }
        assert!(bright > 50);
    }
}
