#![allow(unused, clippy::all)]
use crate::{color, params};

pub const PB: usize = 3344;
pub const POOL: usize = 3392;
pub const MAX_PARTICLES: usize = 20000;
pub const STRIDE: usize = 6;
pub const S_INIT: usize = 3380;
pub const S_SLOW: usize = 3381;
pub const S_DROP: usize = 3382;
pub const S_COOLDOWN: usize = 3383;
pub const S_TIME: usize = 3384;
pub const S_DROPS: usize = 3385;

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn unit(i: usize, salt: f32) -> f32 {
    return (((i as f32) + 0.5) * salt).fract()
}

/// Point on the selected curve. u travels along the curve; layer selects its depth.
#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn shape_point(shape: i32, sides: f32, u: f32, layer: f32, t: f32, energy: f32) -> (f32, f32) {
    let mut theta = u * core::f32::consts::TAU - core::f32::consts::FRAC_PI_2;
    let (mut sn, mut cs) = (theta).sin_cos();
    let mut x: f32 = cs;
    let mut y: f32 = sn;
    let mut scale = 0.48 + layer * 0.72;
    if shape == 1 {
        let mut edge = (u * sides).floor();
        let mut f = u * sides - edge;
        let mut a0 = edge / sides * core::f32::consts::TAU - core::f32::consts::FRAC_PI_2;
        let mut a1 = (edge + 1.0) / sides * core::f32::consts::TAU - core::f32::consts::FRAC_PI_2;
        let (mut s0, mut c0) = (a0).sin_cos();
        let (mut s1, mut c1) = (a1).sin_cos();
        x = ((c0) + ((c1) - (c0)) * (f));
        y = ((s0) + ((s1) - (s0)) * (f));
    } else if shape == 2 {
        let mut edge = (u * 10.0).floor();
        let mut f = u * 10.0 - edge;
        let mut a0 = edge / 10.0 * core::f32::consts::TAU - core::f32::consts::FRAC_PI_2;
        let mut a1 = (edge + 1.0) / 10.0 * core::f32::consts::TAU - core::f32::consts::FRAC_PI_2;
        let mut even = (edge).rem_euclid(2.0) < 0.5;
        let mut r0 = if even { 1.0 } else { 0.43 };
        let mut r1 = if even { 0.43 } else { 1.0 };
        let (mut s0, mut c0) = (a0).sin_cos();
        let (mut s1, mut c1) = (a1).sin_cos();
        x = ((c0 * r0) + ((c1 * r1) - (c0 * r0)) * (f));
        y = ((s0 * r0) + ((s1 * r1) - (s0 * r0)) * (f));
    } else if shape == 3 {
        let mut arm = ((u * 3.0).floor()).min(2.0);
        let mut v = (u * 3.0 - arm).clamp(0.0, 1.0);
        let mut a = arm * core::f32::consts::TAU / 3.0 + v * core::f32::consts::TAU * 0.85;
        let (mut sa, mut ca) = (a).sin_cos();
        let mut rad = 0.06 + 0.94 * v;
        x = ca * rad;
        y = sa * rad;
    } else if shape == 4 {
        let mut z = (layer * 0.95 + t * 0.16).rem_euclid(1.0);
        let mut rad = 0.05 + 1.45 * z * z;
        let mut twist = t * 0.4 + (1.0 - z) * 1.8;
        let (mut st, mut ct) = (twist).sin_cos();
        x = (cs * ct - sn * st) * rad + (t * 0.7 + z * 3.0).sin() * (1.0 - z) * 0.18;
        y = (sn * ct + cs * st) * rad + (t * 0.5 + z * 3.0).cos() * (1.0 - z) * 0.12;
        return (x, y);
    } else if shape == 5 {
        let mut envelope = (u * core::f32::consts::PI).sin();
        let mut wave = (u * core::f32::consts::TAU * 1.5 - t * 2.2 + layer * 2.4).sin();
        let mut detail = (u * core::f32::consts::TAU * 4.0 + t * 1.3).sin() * energy;
        x = (u * 2.0 - 1.0) * 1.45;
        y = envelope * (wave * (0.30 + energy * 0.38) + detail * 0.12 + (layer - 0.5) * 0.55);
        return (x, y);
    }
    let mut direction = if ((layer * 4.0).floor()).rem_euclid(2.0) < 0.5 { 1.0 } else { -1.0 };
    let mut rot = if shape == 3 { t * 0.45 } else { (t * 0.55).sin() * 0.35 * direction };
    let (mut sr, mut cr) = (rot).sin_cos();
    return ((x * cr - y * sr) * scale, (x * sr + y * cr) * scale)
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
fn dot(pixels: &mut [u8], w: i32, h: i32, cx: i32, cy: i32, rad: i32, r: f32, g: f32, b: f32) {
    if cx + rad < 0 || cy + rad < 0 || cx - rad >= w || cy - rad >= h { return }
    let mut x0 = if cx - rad < 0 { 0 } else { cx - rad };
    let mut x1 = if cx + rad >= w { w - 1 } else { cx + rad };
    let mut y0 = if cy - rad < 0 { 0 } else { cy - rad };
    let mut y1 = if cy + rad >= h { h - 1 } else { cy + rad };
    let mut inv = 1.0 / (((rad * rad + 1) as f32));
    let mut y = y0;
    loop {
        if y > y1 { break }
        let mut dy = ((y - cy) as f32);
        let mut row = ((y * w) as usize);
        let mut x = x0;
        loop {
            if x > x1 { break }
            let mut dx = ((x - cx) as f32);
            let mut falloff = 1.0 - (dx * dx + dy * dy) * inv;
            if falloff > 0.0 {
                let mut k = falloff * falloff;
                color::add_pixel(pixels, (row + (x as usize)) * 4, r * k, g * k, b * k);
            }
            x = x + 1;
        }
        y = y + 1;
    }
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn background(pixels: &mut [u8], w: i32, h: i32, state: &[f32], t: f32, style: params::Style) {
    let mut wf = (w as f32);
    let mut hf = (h as f32);
    let mut md = (wf).min(hf);
    let mut cx = wf * 0.5;
    let mut cy = hf * 0.46;
    let mut bass = (state[2737]).clamp(0.0, 1.5);
    let mut flash = state[2733];
    let mut power = (0.045 + bass * 0.035 + flash * 0.035) * (0.45 + 0.55 * style.glow);
    let mut drift = (t * 0.3).sin() * 0.08;
    for yy in (0..h as usize) {
        let mut y = (yy as i32);
        let mut dy = ((y as f32) - cy) / md;
        let mut row = yy * (w as usize);
        let mut x = 0;
        let mut dx0 = (0.0 - cx) / md;
        let mut side0 = (0.5 + dx0 + drift).clamp(0.0, 1.0);
        let mut n0 = power / (dx0 * dx0 + dy * dy + 0.07);
        let mut r0 = 3.0 + n0 * ((style.ar) + ((style.br) - (style.ar)) * (side0));
        let mut g0 = 2.0 + n0 * ((style.ag) + ((style.bg) - (style.ag)) * (side0));
        let mut b0 = 12.0 + n0 * ((style.ab) + ((style.bb) - (style.ab)) * (side0));
        loop {
            if x >= w { break }
            let mut end = if x + 8 < w { x + 8 } else { w };
            let mut dx1 = ((end as f32) - cx) / md;
            let mut side1 = (0.5 + dx1 + drift).clamp(0.0, 1.0);
            let mut n1 = power / (dx1 * dx1 + dy * dy + 0.07);
            let mut r1 = 3.0 + n1 * ((style.ar) + ((style.br) - (style.ar)) * (side1));
            let mut g1 = 2.0 + n1 * ((style.ag) + ((style.bg) - (style.ag)) * (side1));
            let mut b1 = 12.0 + n1 * ((style.ab) + ((style.bb) - (style.ab)) * (side1));
            let mut inv = 1.0 / (((end - x) as f32));
            let mut dr = (r1 - r0) * inv;
            let mut dg = (g1 - g0) * inv;
            let mut db = (b1 - b0) * inv;
            loop {
                if x >= end { break }
                let mut off = (row + (x as usize)) * 4;
                pixels[off] = color::clamp_u8(r0);
                pixels[off + 1] = color::clamp_u8(g0);
                pixels[off + 2] = color::clamp_u8(b0);
                pixels[off + 3] = 255;
                r0 = r0 + dr;
                g0 = g0 + dg;
                b0 = b0 + db;
                x = x + 1;
            }
            r0 = r1;
            g0 = g1;
            b0 = b1;
        }
    }
    if state[PB + 8] > 0.5 {
        let mut horizon = ((hf * 0.76) as i32);
        let mut depth_h = hf - (horizon as f32);
        let mut k = 0.26 + flash * 0.18;
        let mut scroll = (t * 0.35).rem_euclid(1.0);
        for j in 0..9usize {
            let mut v = ((j as f32) + scroll) / 9.0;
            let mut gy = horizon + ((depth_h * v * v) as i32);
            if gy >= 0 && gy < h {
                for gx in (0..w as usize) {
                    color::add_pixel(pixels, (((gy * w) as usize) + gx) * 4, style.br * k * v, style.bg * k * v, style.bb * k * v);
                }
            }
        }
        let mut gy = if horizon < 0 { 0 } else { horizon };
        loop {
            if gy >= h { break }
            let mut v = ((gy - horizon) as f32) / (depth_h).max(1.0);
            for j in 0..17usize {
                let mut spread = (j as f32) - 8.0;
                let mut gx = ((cx + spread * wf * 0.16 * v) as i32);
                if gx >= 0 && gx < w {
                    color::add_pixel(pixels, (((gy * w) + gx) as usize) * 4, style.ar * k, style.ag * k, style.ab * k);
                }
            }
            gy = gy + 1;
        }
    }
}

/// Draw nested outlines of the selected non-circular shape.
#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn draw_shapes(pixels: &mut [u8], w: i32, h: i32, state: &[f32], t: f32, style: params::Style) {
    let mut wf = (w as f32);
    let mut hf = (h as f32);
    let mut md = (wf).min(hf);
    let mut count = (state[PB + 6] as usize);
    let mut shape = (state[PB + 11] as i32);
    let mut sides = state[PB + 12];
    let mut cx = wf * 0.5;
    let mut cy = hf * 0.44;
    let mut radius = md * (0.245 + state[2734] * 0.045);
    let mut energy = (state[2737]).clamp(0.0, 1.2);
    let mut res = (md / 540.0).max(1.0);
    let mut steps = ((radius * 6.8) as usize);
    let mut rad = ((2.4 * res).max(1.0) as i32);
    let mut wide = if w > h && shape == 5 { (wf / hf * 0.8).min(1.5) } else { 1.0 };
    for layer_i in 0..count {
        let mut layer = if count > 1 { (layer_i as f32) / ((count - 1) as f32) } else { 0.7 };
        let mut tl = if shape == 4 { (layer_i as f32) / (count as f32) } else { layer };
        let mut hue = if count > 1 { (layer_i as f32) / ((count - 1) as f32) } else { 0.0 };
        let mut col = params::palette(style, hue, 0.85 + state[2733] * 0.35);
        let mut r = (col.r as f32) * 1.0;
        let mut g = (col.g as f32) * 1.0;
        let mut b = (col.b as f32) * 1.0;
        let (mut sx, mut sy) = shape_point(shape, sides, 0.0, tl, t, energy);
        let mut prev_x = cx + sx * radius * wide;
        let mut prev_y = cy + sy * radius;
        let mut end_u = if shape == 5 { 0.99999 } else { 1.0 };
        let mut chunks = (steps / 8) + 1;
        for i in 1..(chunks + 1) {
            let mut u = (i as f32) / (chunks as f32) * end_u;
            // Spiral arms are separate; finish each arm at its outer tip before jumping.
            let (mut px, mut py) = shape_point(shape, sides, (u).min(0.999999), tl, t, energy);
            let mut nx = cx + px * radius * wide;
            let mut ny = cy + py * radius;
            let mut ddx = nx - prev_x;
            let mut ddy = ny - prev_y;
            let mut dist = (ddx * ddx + ddy * ddy).sqrt();
            if dist < md * 0.12 {
                let mut n = ((dist / (1.35 * res)).clamp(1.0, 64.0) as usize);
                for j in 0..n {
                    let mut f = (j as f32) / (n as f32);
                    dot(pixels, w, h, ((prev_x + ddx * f) as i32), ((prev_y + ddy * f) as i32), rad, r, g, b);
                }
            }
            prev_x = nx;
            prev_y = ny;
        }
    }
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
fn target(state: &[f32], i: usize, t: f32, aspect: f32) -> (f32, f32) {
    let mut shape = (state[PB + 11] as i32);
    let mut sides = state[PB + 12];
    let mut energy = (state[2737]).clamp(0.0, 1.2);
    let mut u = unit(i, 0.6180339887);
    let mut layers = if shape == 4 { 8.0 } else { 3.0 };
    let mut layer_i = (unit(i, 0.754877666) * layers).floor();
    let mut layer = if shape == 4 { (layer_i + unit(i, 0.317) * 0.12) / layers } else { 0.15 + layer_i * 0.35 };
    let (mut x, mut y) = shape_point(shape, sides, u, layer, t, energy);
    let mut radius = 0.285 + state[2734] * 0.045;
    let mut jitter = (unit(i, 0.438579) - 0.5) * 0.018;
    let mut wide = if aspect > 1.0 && shape == 5 { (aspect * 0.8).min(1.5) } else { 1.0 };
    return (x * (radius + jitter) * wide, y * (radius + jitter))
}

/// Advance the fixed 20000-particle pool. No memory is allocated during a frame.
#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn update_particles(state: &mut [f32], dt_s: f32, beat: u32, aspect: f32) {
    let mut dt = (dt_s).clamp(0.001, 0.1);
    let mut count = (state[PB + 16] as usize);
    let mut bass = (state[2737]).clamp(0.0, 1.5);
    let mut speed = state[PB + 19];
    let mut attraction = state[PB + 20];
    let mut motion = state[3348];

    if state[S_INIT] < 0.5 {
        for i in 0..MAX_PARTICLES {
            let mut p = POOL + i * STRIDE;
            let (mut tx, mut ty) = target(state, i, 0.0, aspect);
            state[p] = tx;
            state[p + 1] = ty;
            state[p + 2] = 0.0;
            state[p + 3] = 0.0;
            state[p + 4] = 0.25;
            state[p + 5] = 0.0;
        }
        state[S_INIT] = 1.0;
        state[S_SLOW] = bass;
    }

    let mut slow = state[S_SLOW];
    state[S_COOLDOWN] = (state[S_COOLDOWN] - dt).max(0.0);
    let mut drop = beat == 1 && state[S_COOLDOWN] <= 0.0 && bass > 0.42 && bass > slow * 2.0 + 0.10;
    if drop {
        state[S_DROP] = 1.0;
        state[S_COOLDOWN] = 3.0;
        state[S_DROPS] = state[S_DROPS] + 1.0;
    } else {
        state[S_DROP] = state[S_DROP] * (-dt * 1.8).exp();
    }
    state[S_SLOW] = slow + (bass - slow) * (dt * 0.65).min(1.0);

    if motion <= 0.0 { return }
    let mut total = dt * motion * speed;
    state[S_TIME] = state[S_TIME] + total;
    let mut t = state[S_TIME];
    let mut substeps: usize = if total > 0.05 { 3 } else { 1 };
    let mut h = (total / (substeps as f32)).min(0.05);
    let mut beat_group = (state[2735] as usize) % 3;
    let mut limit_x = (aspect * 0.65).max(0.65);
    let mut limit_y = (0.65 / aspect).max(0.65);
    let mut drag = (-h * 5.2).exp();
    let mut heat_decay = (-total * 1.6).exp();
    let mut free_decay = (-total * 3.4).exp();

    for i in 0..count {
        let mut p = POOL + i * STRIDE;
        let mut x = state[p];
        let mut y = state[p + 1];
        let mut vx = state[p + 2];
        let mut vy = state[p + 3];
        let mut heat = state[p + 4] * heat_decay;
        let mut free = state[p + 5] * free_decay;
        let mut phase = unit(i, 0.569840291);
        let (mut tx, mut ty) = target(state, i, t, aspect);
        let mut nx: f32 = 0.0;
        let mut ny: f32 = 0.0;
        if beat == 1 || attraction <= 0.0 {
            let mut length = (x * x + y * y).sqrt();
            if length > 0.001 {
                nx = x / length;
                ny = y / length;
            } else {
                nx = (phase * core::f32::consts::TAU).cos();
                ny = (phase * core::f32::consts::TAU).sin();
            }
        }

        if drop {
            let mut force = 0.65 + phase * 1.05 + bass * 0.35;
            vx = vx + nx * force - ny * 0.20;
            vy = vy + ny * force + nx * 0.20;
            heat = 1.0;
            free = 1.0;
        } else if beat == 1 && i % 3 == beat_group {
            let (mut sa, mut ca) = (phase * core::f32::consts::TAU).sin_cos();
            let mut force = 0.16 + bass * 0.30 + phase * 0.20;
            vx = vx + (nx * 0.65 + ca * 0.35) * force;
            vy = vy + (ny * 0.65 + sa * 0.35) * force;
            heat = 1.0;
            free = (free).max(0.55);
        }

        // Curl of psi = sin(5x + 0.4t) * cos(5y - 0.3t): a divergence-free flow.
        let (mut sx, mut cx) = (x * 5.0 + t * 0.4).sin_cos();
        let (mut sy, mut cy) = (y * 5.0 - t * 0.3).sin_cos();
        let mut swirl = 0.20 + bass * 1.0;
        let mut fx = -sx * sy * swirl;
        let mut fy = -cx * cy * swirl;
        let mut orbit = 0.12 + bass * 0.25;

        for _ in 0..substeps {
            let mut pull = (attraction).max(0.0) * (1.0 - free * 0.72);
            let mut ax = (tx - x) * pull * 28.0 + fx;
            let mut ay = (ty - y) * pull * 28.0 + fy;
            if attraction > 0.0 {
                ax = ax - (y * orbit) * free;
                ay = ay + (x * orbit) * free;
            } else {
                // Negative attraction repels particles from the center and adds downward gravity.
                let mut repel = -attraction;
                ax = ax + nx * repel * 1.1;
                ay = ay + repel * 0.45;
            }
            vx = (vx + ax * h) * drag;
            vy = (vy + ay * h) * drag;
            vx = (vx).clamp(-3.0, 3.0);
            vy = (vy).clamp(-3.0, 3.0);
            x = x + vx * h;
            y = y + vy * h;
            if x < -limit_x { x = -limit_x; vx = -vx * 0.6 }
            else if x > limit_x { x = limit_x; vx = -vx * 0.6 }
            if y < -limit_y { y = -limit_y; vy = -vy * 0.6 }
            else if y > limit_y { y = limit_y; vy = -vy * 0.6 }
        }
        state[p] = x;
        state[p + 1] = y;
        state[p + 2] = vx;
        state[p + 3] = vy;
        state[p + 4] = heat;
        state[p + 5] = free;
    }
}

#[allow(clippy::too_many_arguments, unused_assignments, unused_mut, unused_variables)]
pub fn particles(pixels: &mut [u8], w: i32, h: i32, state: &mut [f32], dt_s: f32, beat: u32, style: params::Style) {
    let mut wf = (w as f32);
    let mut hf = (h as f32);
    let mut md = (wf).min(hf);
    update_particles(state, dt_s, beat, wf / hf);
    let mut count = (state[PB + 16] as usize);
    let mut size = state[PB + 17];
    let mut trail = state[PB + 18];
    let mut cx = wf * 0.5;
    let mut cy = if state[PB + 10] > 1.5 { hf * 0.44 } else { hf * 0.46 };
    let mut res = (md / 540.0).max(0.6);
    let mut rad = ((3.0 * size * res).clamp(1.0, 9.0) as i32);
    let mut trail_rad = if rad > 3 { rad / 2 } else { 1 };
    let mut glow = (style.glow).clamp(0.2, 2.0);
    let mut dense = count > 2000;
    let mut density_k = if dense { (1.15 - ((count as f32) - 2000.0) / 18000.0 * 0.25).clamp(0.9, 1.15) } else { 1.0 };
    let mut colors: [f32; 9] = [style.ar, style.ag, style.ab, style.br, style.bg, style.bb, style.cr, style.cg, style.cb];

    for i in 0..count {
        let mut p = POOL + i * STRIDE;
        let mut x = cx + state[p] * md;
        let mut y = cy + state[p + 1] * md;
        let mut vx = state[p + 2];
        let mut vy = state[p + 3];
        let mut heat = state[p + 4];
        let mut c = (i % 3) * 3;
        let mut r = colors[c];
        let mut g = colors[c + 1];
        let mut b = colors[c + 2];
        let mut k = (0.82 + heat * 0.38) * glow;
        if dense {
            // Dense clouds use additive points; every fourth particle adds a small glow.
            let mut dk = density_k * k;
            let mut px = (x as i32);
            let mut py = (y as i32);
            if trail > 0.01 && (i % 2) == 0 {
                let mut back = trail * 0.12;
                let mut tx = ((x - vx * md * back) as i32);
                let mut ty = ((y - vy * md * back) as i32);
                if tx >= 0 && ty >= 0 && tx < w && ty < h {
                    let mut fade = 0.45 * glow;
                    color::add_pixel(pixels, (((ty * w) + tx) as usize) * 4, r * fade, g * fade, b * fade);
                }
                let mut tx2 = ((x - vx * md * back * 2.0) as i32);
                let mut ty2 = ((y - vy * md * back * 2.0) as i32);
                if tx2 >= 0 && ty2 >= 0 && tx2 < w && ty2 < h {
                    let mut fade = 0.22 * glow;
                    color::add_pixel(pixels, (((ty2 * w) + tx2) as usize) * 4, r * fade, g * fade, b * fade);
                }
            }
            if px >= 0 && py >= 0 && px < w && py < h {
                let mut off = (((py * w) + px) as usize) * 4;
                let mut hot = heat * 75.0;
                color::add_pixel(pixels, off, (r + hot) * dk, (g + hot) * dk, (b + hot) * dk);
                if (i % 4) == 0 || size > 1.5 {
                    if px > 0 && py > 0 && px + 1 < w && py + 1 < h {
                        let mut gr = r * 0.28 * density_k * glow;
                        let mut gg = g * 0.28 * density_k * glow;
                        let mut gb = b * 0.28 * density_k * glow;
                        let mut row = (w as usize) * 4;
                        color::add_pixel(pixels, off - 4, gr, gg, gb);
                        color::add_pixel(pixels, off + 4, gr, gg, gb);
                        color::add_pixel(pixels, off - row, gr, gg, gb);
                        color::add_pixel(pixels, off + row, gr, gg, gb);
                    }
                }
            }
            continue;
        }
        if trail > 0.01 {
            for j in 1..4usize {
                let mut back = (j as f32) * trail * 0.075;
                let mut tx = ((x - vx * md * back) as i32);
                let mut ty = ((y - vy * md * back) as i32);
                let mut fade = (1.0 - (j as f32) / 4.0) * 0.42 * glow;
                if tx >= 0 && ty >= 0 && tx < w && ty < h {
                    if trail_rad == 1 {
                        color::add_pixel(pixels, (((ty * w) + tx) as usize) * 4, r * fade, g * fade, b * fade);
                        if ty + 1 < h {
                            color::add_pixel(pixels, ((((ty + 1) * w) + tx) as usize) * 4, r * fade * 0.5, g * fade * 0.5, b * fade * 0.5);
                        }
                    } else {
                        dot(pixels, w, h, tx, ty, trail_rad, r * fade, g * fade, b * fade);
                    }
                }
            }
        }
        let mut hot = heat * 75.0;
        dot(pixels, w, h, (x as i32), (y as i32), rad, (r + hot) * k, (g + hot) * k, (b + hot) * k);
    }

    // Expanding drop shockwave, visible only in the full particle scene.
    let mut drop = state[S_DROP];
    if state[PB + 10] < 1.5 && drop > 0.08 {
        let mut radius = md * (0.12 + (1.0 - drop) * 0.80);
        let mut steps: usize = 240;
        let mut rr = ((res * 1.5).clamp(1.0, 4.0) as i32);
        for i in 0..steps {
            let (mut sa, mut ca) = ((i as f32) / (steps as f32) * core::f32::consts::TAU).sin_cos();
            dot(pixels, w, h, ((cx + ca * radius) as i32), ((cy + sa * radius) as i32), rr, style.cr * drop * 0.5 * glow, style.cg * drop * 0.5 * glow, style.cb * drop * 0.5 * glow);
        }
    }
}


#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shapes_and_polygon_sides_change_geometry() {
        let a = shape_point(0, 3.0, 0.125, 0.7, 0.0, 0.5);
        let b = shape_point(1, 3.0, 0.125, 0.7, 0.0, 0.5);
        let c = shape_point(1, 12.0, 0.125, 0.7, 0.0, 0.5);
        assert!((a.0-b.0).abs()+(a.1-b.1).abs() > 0.01);
        assert!((c.0-b.0).abs()+(c.1-b.1).abs() > 0.01);
        for shape in 0..6 {
            let p = shape_point(shape, 5.0, 0.37, 0.5, 1.0, 0.5);
            assert!(p.0.is_finite() && p.1.is_finite());
            assert!(p.0.abs() < 3.0 && p.1.abs() < 3.0);
        }
    }
    #[test]
    fn particle_pool_bursts_on_beats_and_scatters_on_drops() {
        let mut state = vec![0.0f32; crate::render::STATE_LEN];
        crate::render::init(&mut state);
        params::set(&mut state, 10, 1.0);
        update_particles(&mut state, 0.016, 0, 1.777);
        assert_eq!(state[S_INIT], 1.0);
        state[2737] = 0.9;
        state[2735] = 1.0;
        update_particles(&mut state, 0.016, 1, 1.777);
        assert_eq!(state[S_DROPS], 1.0);
        assert!(state[POOL+5] > 0.8);
        assert!(state[POOL+2].powi(2)+state[POOL+3].powi(2) > 0.1);
        update_particles(&mut state, 0.016, 1, 1.777);
        assert_eq!(state[S_DROPS], 1.0);
        assert!(state[POOL+6+4] > 0.9);
        params::set(&mut state, 20, -1.0);
        for _ in 0..20 { update_particles(&mut state, 0.033, 0, 1.777); }
        assert!(state.iter().all(|v| v.is_finite()));
    }
    #[test]
    fn every_scene_renders_opaque_frames() {
        let samples: Vec<f32> = (0..1024).map(|i| (i as f32 * 0.03).sin() * 0.8).collect();
        for scene in 0..3 {
            for shape in 0..6 {
                let mut state = vec![0.0f32; crate::render::STATE_LEN];
                crate::render::init(&mut state);
                params::set(&mut state, 10, scene as f32);
                params::set(&mut state, 11, shape as f32);
                let mut pixels = vec![0u8; 96*64*4];
                crate::render::render_rgba(&samples, &mut pixels, &mut state, 96, 64, 1.0, 0.016);
                assert!(pixels.chunks_exact(4).all(|p| p[3] == 255));
            }
        }
    }
    #[test]
    fn maximum_particle_pool_clamps_and_simulates_twenty_thousand_particles() {
        let mut state = vec![0.0f32; crate::render::STATE_LEN];
        crate::render::init(&mut state);
        assert_eq!(params::set(&mut state, 16, 99999.0), 20000.0);
        assert_eq!(params::set(&mut state, 16, 1600.0), 1600.0);
        params::set(&mut state, 16, 20000.0);
        params::set(&mut state, 10, 1.0);
        update_particles(&mut state, 0.016, 0, 1.777);
        state[2737] = 0.9;
        update_particles(&mut state, 0.016, 1, 1.777);
        let last = POOL + (MAX_PARTICLES - 1) * STRIDE;
        assert!(state[last + 5] > 0.8);
        assert!(state[last].is_finite() && state[last + 1].is_finite());
        assert_eq!(last + STRIDE, crate::render::STATE_LEN);
    }
}
