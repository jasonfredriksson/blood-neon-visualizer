use core::f32::consts::TAU;

pub const FFT_SIZE: usize = 1024;
pub const SPECTRUM_BINS: usize = 512;
pub const BAND_COUNT: usize = 64;

pub fn bit_reverse_10(x: usize) -> usize {
    let mut r = 0usize;
    let mut v = x;
    for _ in 0..10 {
        r = (r << 1) | (v & 1);
        v >>= 1;
    }
    r
}

pub fn hann(i: usize, n: usize) -> f32 {
    let phase = TAU * (i as f32) / ((n - 1) as f32);
    0.5 * (1.0 - phase.cos())
}

pub fn compute_fft_1024(samples: &[f32], re: &mut [f32], im: &mut [f32], mags: &mut [f32]) {
    let n = FFT_SIZE;
    let slen = samples.len();

    for i in 0..n {
        let rev = bit_reverse_10(i);
        let s = if i < slen { samples[i] } else { 0.0 };
        re[rev] = s * hann(i, n);
        im[rev] = 0.0;
    }

    let mut size = 2usize;
    while size <= n {
        let half = size / 2;
        let angle_step = -TAU / (size as f32);
        let mut start = 0usize;
        while start < n {
            for k in 0..half {
                let (wr_sin, wr_cos) = (angle_step * (k as f32)).sin_cos();
                let i1 = start + k;
                let i2 = i1 + half;
                let tr = wr_cos * re[i2] - wr_sin * im[i2];
                let ti = wr_sin * re[i2] + wr_cos * im[i2];
                let ur = re[i1];
                let ui = im[i1];
                re[i1] = ur + tr;
                im[i1] = ui + ti;
                re[i2] = ur - tr;
                im[i2] = ui - ti;
            }
            start += size;
        }
        size *= 2;
    }

    let scale = 4.0 / (n as f32);
    for k in 0..SPECTRUM_BINS {
        mags[k] = re[k].hypot(im[k]) * scale;
    }
}

pub fn map_log_bands(mags: &[f32], bands: &mut [f32], smoothing: f32) {
    let min_bin: f32 = 1.0;
    let max_bin: f32 = 420.0;
    let ratio = max_bin / min_bin;
    for b in 0..BAND_COUNT {
        let t0 = (b as f32) / (BAND_COUNT as f32);
        let t1 = ((b + 1) as f32) / (BAND_COUNT as f32);
        let f0 = min_bin * ratio.powf(t0);
        let f1 = min_bin * ratio.powf(t1);
        let i0 = f0.floor().clamp(1.0, 510.0) as usize;
        let mut i1 = f1.ceil().clamp(2.0, 511.0) as usize;
        if i1 <= i0 {
            i1 = i0 + 1;
        }

        let mut peak = 0.0f32;
        let mut sum = 0.0f32;
        let count = (i1 - i0) as f32;
        for &v in &mags[i0..i1] {
            sum += v;
            if v > peak {
                peak = v;
            }
        }
        let raw = peak * 0.65 + (sum / count) * 0.35;
        let treble_boost = 1.0 + t0 * 5.2;
        let val = ((1.0 + raw * 18.0 * treble_boost).ln() / 2.65).clamp(0.0, 1.0);

        let prev = bands[b];
        let next = if val > prev {
            prev + (val - prev) * (1.0 - smoothing * 0.35)
        } else {
            prev * smoothing + val * (1.0 - smoothing)
        };
        bands[b] = next.clamp(0.0, 1.0);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bit_reverse_10_is_involution() {
        assert_eq!(bit_reverse_10(0), 0);
        assert_eq!(bit_reverse_10(1), 512);
        assert_eq!(bit_reverse_10(512), 1);
        assert_eq!(bit_reverse_10(bit_reverse_10(347)), 347);
    }

    #[test]
    fn fft_detects_pure_sine_bin() {
        let mut samples = vec![0.0f32; FFT_SIZE];
        for (i, s) in samples.iter_mut().enumerate() {
            *s = (TAU * 16.0 * (i as f32) / (FFT_SIZE as f32)).sin();
        }
        let mut re = vec![0.0f32; FFT_SIZE];
        let mut im = vec![0.0f32; FFT_SIZE];
        let mut mags = vec![0.0f32; SPECTRUM_BINS];
        compute_fft_1024(&samples, &mut re, &mut im, &mut mags);

        let (max_bin, max_val) = mags
            .iter()
            .enumerate()
            .fold((0usize, 0.0f32), |best, (k, &v)| {
                if v > best.1 { (k, v) } else { best }
            });
        assert_eq!(max_bin, 16);
        assert!(max_val > 0.90);
        assert!(mags[100] < 0.02);
    }

    #[test]
    fn log_band_mapping_activates_low_band_for_bass_sine() {
        let mut samples = vec![0.0f32; FFT_SIZE];
        for (i, s) in samples.iter_mut().enumerate() {
            *s = (TAU * 3.0 * (i as f32) / (FFT_SIZE as f32)).sin();
        }
        let mut re = vec![0.0f32; FFT_SIZE];
        let mut im = vec![0.0f32; FFT_SIZE];
        let mut mags = vec![0.0f32; SPECTRUM_BINS];
        let mut bands = vec![0.0f32; BAND_COUNT];
        compute_fft_1024(&samples, &mut re, &mut im, &mut mags);
        map_log_bands(&mags, &mut bands, 0.0);

        let low_peak = bands[8].max(bands[10].max(bands[11]));
        assert!(low_peak > 0.5);
        assert!(bands[60] < 0.05);
    }
}
