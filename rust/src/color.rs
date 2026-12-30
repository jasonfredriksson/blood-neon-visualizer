#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Rgba {
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub a: u8,
}

#[inline]
pub fn clamp_u8(v: f32) -> u8 {
    v.clamp(0.0, 255.0) as u8
}

#[inline]
fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

pub fn neon_palette(t: f32, intensity: f32) -> Rgba {
    let u = t.clamp(0.0, 1.0);
    let k = intensity.clamp(0.0, 2.0);

    let (r, g, b) = if u < 0.45 {
        let s = u / 0.45;
        (255.0, lerp(4.0, 24.0, s), lerp(62.0, 180.0, s))
    } else if u < 0.72 {
        let s = (u - 0.45) / 0.27;
        (lerp(255.0, 20.0, s), lerp(24.0, 180.0, s), lerp(180.0, 255.0, s))
    } else {
        let s = (u - 0.72) / 0.28;
        (lerp(20.0, 0.0, s), lerp(180.0, 248.0, s), 255.0)
    };

    let hot = (k - 1.0).max(0.0) * 185.0;
    let m = k.min(1.25);
    Rgba {
        r: clamp_u8(r * m + hot),
        g: clamp_u8(g * m + hot),
        b: clamp_u8(b * m + hot),
        a: 255,
    }
}

#[inline]
pub fn add_pixel(pixels: &mut [u8], off: usize, r: f32, g: f32, b: f32) {
    pixels[off] = clamp_u8(pixels[off] as f32 + r);
    pixels[off + 1] = clamp_u8(pixels[off + 1] as f32 + g);
    pixels[off + 2] = clamp_u8(pixels[off + 2] as f32 + b);
    pixels[off + 3] = 255;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn neon_palette_stays_bold_crimson_to_cyan() {
        let crimson = neon_palette(0.0, 1.0);
        assert_eq!(crimson.r, 255);
        assert!(crimson.g < 20);
        assert!(crimson.b > 50);

        let cyan = neon_palette(1.0, 1.0);
        assert!(cyan.r < 10);
        assert!(cyan.g > 240);
        assert_eq!(cyan.b, 255);

        let hot = neon_palette(0.5, 1.8);
        assert_eq!(hot.r, 255);
        assert!(hot.g > 150);
        assert_eq!(hot.b, 255);
    }

    #[test]
    fn add_pixel_saturates_cleanly_at_255() {
        let mut buf = [200u8, 10, 250, 255];
        add_pixel(&mut buf, 0, 120.0, 40.0, 50.0);
        assert_eq!(buf, [255, 50, 255, 255]);
    }
}
