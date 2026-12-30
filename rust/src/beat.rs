pub const HISTORY_LEN: usize = 43;

#[derive(Clone, Copy)]
pub struct BeatMetrics {
    pub sub_bass: f32,
    pub bass: f32,
    pub mids: f32,
    pub highs: f32,
    pub flux: f32,
    pub beat_triggered: bool,
    pub flash: f32,
    pub pulse: f32,
}

#[allow(clippy::too_many_arguments)]
pub fn update_beat(
    bands: &[f32],
    prev_bands: &mut [f32],
    history: &mut [f32],
    history_idx: usize,
    prev_flash: f32,
    prev_pulse: f32,
    cooldown: f32,
    dt_s: f32,
) -> (BeatMetrics, usize, f32) {
    update_beat_threshold(bands, prev_bands, history, history_idx, prev_flash, prev_pulse, cooldown, dt_s, 1.0)
}

#[allow(clippy::too_many_arguments)]
pub fn update_beat_threshold(
    bands: &[f32],
    prev_bands: &mut [f32],
    history: &mut [f32],
    history_idx: usize,
    prev_flash: f32,
    prev_pulse: f32,
    cooldown: f32,
    dt_s: f32,
    threshold_scale: f32,
) -> (BeatMetrics, usize, f32) {
    let sub_bass: f32 = bands[0..6].iter().sum::<f32>() / 6.0;
    let bass: f32 = bands[0..14].iter().sum::<f32>() / 14.0;
    let mids: f32 = bands[14..38].iter().sum::<f32>() / 24.0;
    let highs: f32 = bands[38..64].iter().sum::<f32>() / 26.0;

    let mut flux_sum = 0.0f32;
    for i in 0..64 {
        let diff = bands[i] - prev_bands[i];
        if diff > 0.0 {
            let weight = if i < 16 { 1.8 } else { 0.8 };
            flux_sum += diff * weight;
        }
        prev_bands[i] = bands[i];
    }
    let flux = (flux_sum / 10.0).clamp(0.0, 1.0);

    let avg_energy: f32 = history[0..HISTORY_LEN].iter().sum::<f32>() / (HISTORY_LEN as f32);
    let idx = history_idx % HISTORY_LEN;
    let combined_bass = sub_bass * 0.55 + bass * 0.45;
    history[idx] = combined_bass;
    let next_idx = (idx + 1) % HISTORY_LEN;

    let next_cd = (cooldown - dt_s).max(0.0);
    let threshold = (avg_energy * 1.28).max(0.16) * threshold_scale;
    let triggered = next_cd <= 0.0
        && ((combined_bass > threshold && flux > 0.045)
            || (combined_bass > avg_energy * 1.48 * threshold_scale && combined_bass > 0.22 * threshold_scale));

    let final_cd = if triggered { 0.20 } else { next_cd };
    let flash_decay = (-dt_s * 6.5).exp();
    let pulse_decay = (-dt_s * 5.0).exp();
    let flash = if triggered { 1.0 } else { prev_flash * flash_decay };
    let target_pulse = (combined_bass * 1.25 + if triggered { 0.35 } else { 0.0 }).clamp(0.0, 1.2);
    let pulse = if target_pulse > prev_pulse {
        prev_pulse + (target_pulse - prev_pulse) * 0.65
    } else {
        prev_pulse * pulse_decay + target_pulse * (1.0 - pulse_decay)
    };

    (
        BeatMetrics {
            sub_bass,
            bass,
            mids,
            highs,
            flux,
            beat_triggered: triggered,
            flash,
            pulse,
        },
        next_idx,
        final_cd,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn beat_triggers_on_sudden_bass_transient() {
        let mut bands = vec![0.10f32; 64];
        let mut prev = vec![0.10f32; 64];
        let mut hist = vec![0.10f32; HISTORY_LEN];

        let (m0, idx0, cd0) = update_beat(&bands, &mut prev, &mut hist, 0, 0.0, 0.0, 0.0, 0.016);
        assert!(!m0.beat_triggered);

        for b in &mut bands[0..14] {
            *b = 0.85;
        }
        let (m1, _, cd1) = update_beat(&bands, &mut prev, &mut hist, idx0, m0.flash, m0.pulse, cd0, 0.016);
        assert!(m1.beat_triggered);
        assert_eq!(m1.flash, 1.0);
        assert!(cd1 > 0.15);
    }
}
